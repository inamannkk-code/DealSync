package com.callsync.crm.service

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.telephony.PhoneStateListener
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.WorkManager
import com.callsync.crm.CallSyncApp
import com.callsync.crm.MainActivity
import com.callsync.crm.R
import com.callsync.crm.data.local.QueuedUploadDao
import com.callsync.crm.data.local.QueuedUploadEntity
import com.callsync.crm.data.local.SecurePreferences
import com.callsync.crm.util.Formatters
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID
import javax.inject.Inject

@AndroidEntryPoint
class CallSyncForegroundService : Service() {

    @Inject lateinit var prefs: SecurePreferences
    @Inject lateinit var queueDao: QueuedUploadDao
    @Inject lateinit var workManager: WorkManager

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var telephonyManager: TelephonyManager? = null
    private var lastCallState = TelephonyManager.CALL_STATE_IDLE
    private var telephonyCallback: Any? = null

    @Suppress("DEPRECATION")
    private var legacyListener: PhoneStateListener? = null

    override fun onCreate() {
        super.onCreate()
        startForegroundSafe()
        registerCallStateWatcher()
        SyncScheduler.scheduleHeartbeat(workManager)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        startForegroundSafe()
        return START_STICKY
    }

    private fun startForegroundSafe() {
        val openApp = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )
        val notification: Notification = NotificationCompat.Builder(this, CallSyncApp.CHANNEL_SYNC)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("CallSync Active")
            .setContentText("Listening for business calls & syncing recordings")
            .setOngoing(true)
            .setContentIntent(openApp)
            .build()

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
            } else {
                startForeground(NOTIF_ID, notification)
            }
        } catch (_: Exception) {
            // Prevents crash on Android 14/15 if OS blocks FGS start (e.g., restricted background/reboot)
            stopSelf()
        }
    }

    private fun registerCallStateWatcher() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_PHONE_STATE)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val tm = getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
        telephonyManager = tm

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val cb = object : TelephonyCallback(), TelephonyCallback.CallStateListener {
                override fun onCallStateChanged(state: Int) {
                    handleCallState(state)
                }
            }
            telephonyCallback = cb
            tm.registerTelephonyCallback(mainExecutor, cb)
        } else {
            @Suppress("DEPRECATION")
            val listener = object : PhoneStateListener() {
                @Deprecated("Deprecated in Java")
                override fun onCallStateChanged(state: Int, phoneNumber: String?) {
                    handleCallState(state)
                }
            }
            legacyListener = listener
            @Suppress("DEPRECATION")
            tm.listen(listener, PhoneStateListener.LISTEN_CALL_STATE)
        }
    }

    private fun handleCallState(state: Int) {
        val wasActive = lastCallState != TelephonyManager.CALL_STATE_IDLE
        lastCallState = state
        if (wasActive && state == TelephonyManager.CALL_STATE_IDLE && prefs.isSyncActive()) {
            scope.launch { processEndedCall() }
        }
    }

    private suspend fun processEndedCall() {
        val entry = CallLogReader.getLatestCall(this) ?: return

        // 1. SIM slot filter (0 = Both)
        val activeSim = prefs.getActiveSimFilter()
        if (activeSim != 0 && entry.simSlot != activeSim) {
            return
        }

        // 2. Excluded personal numbers filter
        val normalized = Formatters.normalizePhone(entry.phoneNumber)
        if (prefs.getExcludedNumbers().any { Formatters.normalizePhone(it) == normalized }) {
            return
        }

        // 3. Minimum call duration filter (MISSED calls always synced!)
        if (entry.direction != "MISSED" && entry.durationSec < prefs.getMinDurationSec()) {
            return
        }

        // 4. Pair SAF recording if not a missed call
        val matched = if (entry.direction != "MISSED") {
            RecordingMatcher.findMatchingRecording(
                context = this,
                folderUriString = prefs.getRecordingFolderUri(),
                callEndMs = entry.timestampMs + (entry.durationSec * 1000L)
            )
        } else null

        if (matched != null && queueDao.existsByHash(matched.sha256) > 0) {
            return // Duplicate recording prevented locally
        }

        val queueId = UUID.randomUUID().toString()
        val item = QueuedUploadEntity(
            id = queueId,
            phoneNumber = normalized.ifBlank { entry.phoneNumber },
            direction = entry.direction,
            durationSec = entry.durationSec,
            simSlot = entry.simSlot,
            callTimestampIso = Instant.ofEpochMilli(entry.timestampMs).toString(),
            audioUriString = matched?.uri?.toString(),
            audioFileName = matched?.fileName,
            audioHashSha256 = matched?.sha256,
            recordingConsent = true,
            status = "PENDING"
        )
        queueDao.insert(item)

        if (prefs.isPostCallQuickTagEnabled()) {
            showQuickTagNotification(queueId, item.phoneNumber)
        }
        SyncScheduler.enqueueUploads(workManager)
    }

    private fun showQuickTagNotification(queueId: String, phone: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }
        val notifId = queueId.hashCode()
        fun action(tag: String): PendingIntent {
            val i = Intent(this, QuickTagReceiver::class.java).apply {
                putExtra(QuickTagReceiver.EXTRA_QUEUE_ID, queueId)
                putExtra(QuickTagReceiver.EXTRA_TAG, tag)
                putExtra(QuickTagReceiver.EXTRA_NOTIF_ID, notifId)
            }
            return PendingIntent.getBroadcast(
                this,
                (queueId + tag).hashCode(),
                i,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val n = NotificationCompat.Builder(this, CallSyncApp.CHANNEL_QUICK_TAG)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("Tag call: ${Formatters.formatPhoneDisplay(phone)}")
            .setContentText("Sync to CRM as a sales call or skip personal?")
            .setAutoCancel(true)
            .addAction(0, "Sales Call", action("SALES"))
            .addAction(0, "Personal", action("PERSONAL"))
            .addAction(0, "Ignore", action("IGNORE"))
            .build()

        getSystemService(NotificationManager::class.java)?.notify(notifId, n)
    }

    override fun onDestroy() {
        val tm = telephonyManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (telephonyCallback as? TelephonyCallback)?.let { tm?.unregisterTelephonyCallback(it) }
        } else {
            @Suppress("DEPRECATION")
            legacyListener?.let { tm?.listen(it, PhoneStateListener.LISTEN_NONE) }
        }
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_START = "com.callsync.crm.START"
        const val ACTION_STOP = "com.callsync.crm.STOP"
        private const val NOTIF_ID = 1001

        fun start(context: Context) {
            val intent = Intent(context, CallSyncForegroundService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, CallSyncForegroundService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }
}
