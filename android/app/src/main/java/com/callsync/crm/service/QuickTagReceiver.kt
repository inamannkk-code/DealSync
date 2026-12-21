package com.callsync.crm.service

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.work.WorkManager
import com.callsync.crm.data.local.QueuedUploadDao
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class QuickTagReceiver : BroadcastReceiver() {

    @Inject lateinit var queueDao: QueuedUploadDao
    @Inject lateinit var workManager: WorkManager

    override fun onReceive(context: Context, intent: Intent) {
        val queueId = intent.getStringExtra(EXTRA_QUEUE_ID) ?: return
        val tag = intent.getStringExtra(EXTRA_TAG) ?: return
        val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                queueDao.updateTag(queueId, tag)
                if (tag == "SALES") {
                    SyncScheduler.enqueueUploads(workManager)
                }
                context.getSystemService(NotificationManager::class.java)?.cancel(notifId)
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val EXTRA_QUEUE_ID = "queue_id"
        const val EXTRA_TAG = "tag"
        const val EXTRA_NOTIF_ID = "notif_id"
    }
}
