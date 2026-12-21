package com.callsync.crm.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.work.WorkManager
import com.callsync.crm.data.local.SecurePreferences

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            val prefs = SecurePreferences(context)
            if (prefs.isLoggedIn() && prefs.isSyncActive()) {
                runCatching { CallSyncForegroundService.start(context) }
                SyncScheduler.scheduleHeartbeat(WorkManager.getInstance(context))
                SyncScheduler.enqueueUploads(WorkManager.getInstance(context))
            }
        }
    }
}
