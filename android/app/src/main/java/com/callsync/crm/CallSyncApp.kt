package com.callsync.crm

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import androidx.hilt.work.HiltWorkerFactory
import androidx.work.Configuration
import dagger.hilt.android.HiltAndroidApp
import javax.inject.Inject

@HiltAndroidApp
class CallSyncApp : Application(), Configuration.Provider {

    @Inject
    lateinit var workerFactory: HiltWorkerFactory

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder()
            .setWorkerFactory(workerFactory)
            .build()

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            val syncChannel = NotificationChannel(
                CHANNEL_SYNC,
                getString(R.string.channel_sync_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.channel_sync_desc)
                setShowBadge(false)
            }
            val tagChannel = NotificationChannel(
                CHANNEL_QUICK_TAG,
                getString(R.string.channel_tag_name),
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = getString(R.string.channel_tag_desc)
            }
            manager.createNotificationChannel(syncChannel)
            manager.createNotificationChannel(tagChannel)
        }
    }

    companion object {
        const val CHANNEL_SYNC = "callsync_listener"
        const val CHANNEL_QUICK_TAG = "callsync_quick_tag"
    }
}
