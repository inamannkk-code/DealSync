package com.callsync.crm.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface QueuedUploadDao {
    @Query("SELECT * FROM queued_uploads ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<QueuedUploadEntity>>

    @Query("SELECT * FROM queued_uploads WHERE status IN ('PENDING', 'FAILED') ORDER BY createdAt ASC")
    suspend fun getPending(): List<QueuedUploadEntity>

    @Query("SELECT * FROM queued_uploads WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): QueuedUploadEntity?

    @Query("SELECT COUNT(*) FROM queued_uploads WHERE status IN ('PENDING', 'UPLOADING', 'FAILED')")
    suspend fun countUnsynced(): Int

    @Query("SELECT COUNT(*) FROM queued_uploads WHERE audioHashSha256 = :hash LIMIT 1")
    suspend fun existsByHash(hash: String): Int

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insert(entity: QueuedUploadEntity): Long

    @Query("UPDATE queued_uploads SET status = :status, progressPct = :progress, lastError = :error, serverCallId = COALESCE(:serverCallId, serverCallId), attemptCount = attemptCount + :incAttempt, updatedAt = :updatedAt WHERE id = :id")
    suspend fun updateState(
        id: String,
        status: String,
        progress: Int,
        error: String?,
        serverCallId: String? = null,
        incAttempt: Int = 0,
        updatedAt: Long = System.currentTimeMillis()
    )

    @Query("UPDATE queued_uploads SET personalTag = :tag, updatedAt = :updatedAt WHERE id = :id")
    suspend fun updateTag(id: String, tag: String, updatedAt: Long = System.currentTimeMillis())

    @Query("UPDATE queued_uploads SET status = 'PENDING', progressPct = 0, lastError = NULL WHERE status = 'FAILED'")
    suspend fun retryAllFailed()
}

@Dao
interface CallDao {
    @Query("SELECT * FROM cached_calls ORDER BY timestampIso DESC")
    fun observeAll(): Flow<List<CallEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(calls: List<CallEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(call: CallEntity)

    @Query("DELETE FROM cached_calls")
    suspend fun clearAll()
}

@Dao
interface LeadDao {
    @Query("SELECT * FROM cached_leads ORDER BY firmName ASC")
    fun observeAll(): Flow<List<LeadEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(leads: List<LeadEntity>)

    @Query("DELETE FROM cached_leads")
    suspend fun clearAll()
}

@Dao
interface QuoteDao {
    @Query("SELECT * FROM cached_quotes ORDER BY createdAtIso DESC")
    fun observeAll(): Flow<List<QuoteEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(quotes: List<QuoteEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(quote: QuoteEntity)

    @Query("DELETE FROM cached_quotes")
    suspend fun clearAll()
}

@Dao
interface TaskDao {
    @Query("SELECT * FROM cached_tasks ORDER BY completed ASC, isOverdue DESC")
    fun observeAll(): Flow<List<TaskEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(tasks: List<TaskEntity>)

    @Query("UPDATE cached_tasks SET completed = :completed WHERE id = :id")
    suspend fun setCompleted(id: String, completed: Boolean)

    @Query("DELETE FROM cached_tasks")
    suspend fun clearAll()
}
