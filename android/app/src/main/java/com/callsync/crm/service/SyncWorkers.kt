package com.callsync.crm.service

import android.content.Context
import android.net.Uri
import androidx.hilt.work.HiltWorker
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.callsync.crm.BuildConfig
import com.callsync.crm.data.local.QueuedUploadDao
import com.callsync.crm.data.local.SecurePreferences
import com.callsync.crm.data.remote.CallSyncApi
import com.callsync.crm.data.remote.ProgressRequestBody
import com.callsync.crm.data.repository.CallSyncRepository
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import kotlinx.coroutines.runBlocking
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

@HiltWorker
class CallUploadWorker @AssistedInject constructor(
    @Assisted private val context: Context,
    @Assisted params: WorkerParameters,
    private val queueDao: QueuedUploadDao,
    private val api: CallSyncApi,
    private val prefs: SecurePreferences
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        if (prefs.isDemoMode()) return Result.success()

        val pending = queueDao.getPending()
        if (pending.isEmpty()) return Result.success()

        var needsRetry = false
        for (item in pending) {
            if (item.personalTag == "IGNORE") {
                queueDao.updateState(item.id, "SYNCED", 100, null)
                continue
            }

            queueDao.updateState(item.id, "UPLOADING", 5, null, incAttempt = 1)

            try {
                val audioPart: MultipartBody.Part? = item.audioUriString?.let { uriStr ->
                    val uri = Uri.parse(uriStr)
                    val totalSize = context.contentResolver.openAssetFileDescriptor(uri, "r")?.use {
                        it.length
                    } ?: -1L

                    val progressBody = ProgressRequestBody(
                        contentType = (context.contentResolver.getType(uri) ?: "audio/mp4").toMediaTypeOrNull(),
                        totalBytes = totalSize,
                        streamProvider = {
                            context.contentResolver.openInputStream(uri)
                                ?: throw IllegalStateException("Audio file unreadable")
                        },
                        onProgress = { pct ->
                            runBlocking {
                                queueDao.updateState(item.id, "UPLOADING", pct.coerceIn(5, 99), null)
                            }
                        }
                    )
                    MultipartBody.Part.createFormData(
                        "file",
                        item.audioFileName ?: "call.m4a",
                        progressBody
                    )
                }

                val textType = "text/plain".toMediaTypeOrNull()
                val res = api.uploadCall(
                    idempotencyKey = item.id,
                    file = audioPart,
                    phoneNumber = item.phoneNumber.toRequestBody(textType),
                    direction = item.direction.toRequestBody(textType),
                    durationSec = item.durationSec.toString().toRequestBody(textType),
                    simSlot = item.simSlot.toString().toRequestBody(textType),
                    timestamp = item.callTimestampIso.toRequestBody(textType),
                    recordingConsent = item.recordingConsent.toString().toRequestBody(textType)
                )

                when {
                    res.isSuccessful || res.code() == 409 -> {
                        val serverId = res.body()?.call?.id
                        queueDao.updateState(item.id, "SYNCED", 100, null, serverCallId = serverId)
                        if (serverId != null && item.direction != "MISSED" && item.personalTag != "PERSONAL") {
                            runCatching { api.processCall(serverId) }
                        }
                    }
                    res.code() in 500..599 -> {
                        queueDao.updateState(item.id, "FAILED", 0, "Server error HTTP ${res.code()}")
                        needsRetry = true
                    }
                    else -> {
                        queueDao.updateState(item.id, "FAILED", 0, "Upload rejected HTTP ${res.code()}")
                    }
                }
            } catch (e: Exception) {
                queueDao.updateState(item.id, "FAILED", 0, e.message ?: "Network error")
                needsRetry = true
            }
        }

        return if (needsRetry) Result.retry() else Result.success()
    }
}

@HiltWorker
class HeartbeatWorker @AssistedInject constructor(
    @Assisted context: Context,
    @Assisted params: WorkerParameters,
    private val repository: CallSyncRepository
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val ok = repository.sendHeartbeat(BuildConfig.VERSION_NAME)
        return if (ok) Result.success() else Result.retry()
    }
}

object SyncScheduler {
    private const val UPLOAD_WORK = "callsync_upload_queue"
    private const val HEARTBEAT_WORK = "callsync_heartbeat"

    fun enqueueUploads(workManager: WorkManager) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val req = OneTimeWorkRequestBuilder<CallUploadWorker>()
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        workManager.enqueueUniqueWork(UPLOAD_WORK, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    fun scheduleHeartbeat(workManager: WorkManager) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val req = PeriodicWorkRequestBuilder<HeartbeatWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()
        workManager.enqueueUniquePeriodicWork(
            HEARTBEAT_WORK,
            ExistingPeriodicWorkPolicy.KEEP,
            req
        )
    }
}
