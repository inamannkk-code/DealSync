package com.callsync.crm.data.local

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [
        QueuedUploadEntity::class,
        CallEntity::class,
        LeadEntity::class,
        QuoteEntity::class,
        TaskEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class CallSyncDatabase : RoomDatabase() {
    abstract fun queuedUploadDao(): QueuedUploadDao
    abstract fun callDao(): CallDao
    abstract fun leadDao(): LeadDao
    abstract fun quoteDao(): QuoteDao
    abstract fun taskDao(): TaskDao
}
