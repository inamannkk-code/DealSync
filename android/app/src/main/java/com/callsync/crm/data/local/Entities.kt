package com.callsync.crm.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "queued_uploads",
    indices = [
        Index(value = ["audioHashSha256"]),
        Index(value = ["status"])
    ]
)
data class QueuedUploadEntity(
    @PrimaryKey val id: String, // UUID also used as Idempotency-Key
    val phoneNumber: String,
    val direction: String, // INBOUND | OUTBOUND | MISSED
    val durationSec: Int,
    val simSlot: Int,
    val callTimestampIso: String,
    val audioUriString: String? = null,
    val audioFileName: String? = null,
    val audioHashSha256: String? = null,
    val recordingConsent: Boolean = true,
    val personalTag: String = "UNSPECIFIED", // SALES | PERSONAL | IGNORE | UNSPECIFIED
    val status: String = "PENDING", // PENDING | UPLOADING | SYNCED | FAILED
    val progressPct: Int = 0,
    val attemptCount: Int = 0,
    val lastError: String? = null,
    val serverCallId: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "cached_calls")
data class CallEntity(
    @PrimaryKey val id: String,
    val phoneNumber: String,
    val firmName: String,
    val contactName: String,
    val billingName: String,
    val deliveryAddress: String,
    val direction: String,
    val durationSec: Int,
    val simSlot: Int,
    val status: String, // NEEDS_REVIEW | SYNCED | IGNORED | FAILED | QUEUED
    val intent: String,
    val language: String,
    val summary: String,
    val audioUrl: String?,
    val followUpPromise: String,
    val confidenceScore: Double,
    val isRepeatCustomer: Boolean,
    val lineItemsJson: String,
    val transcriptJson: String,
    val aiEngineUsed: String,
    val assignedUserName: String,
    val quoteRef: String?,
    val timestampIso: String
)

@Entity(tableName = "cached_leads")
data class LeadEntity(
    @PrimaryKey val id: String,
    val phone: String,
    val firmName: String,
    val contactName: String,
    val billingName: String,
    val deliveryAddress: String,
    val city: String,
    val pipelineStage: String,
    val lifetimeRevenue: Double,
    val orderCount: Int,
    val callCount: Int,
    val isRepeatBuyer: Boolean,
    val overdueTasks: Int,
    val notes: String,
    val lastOrderSummary: String
)

@Entity(tableName = "cached_quotes")
data class QuoteEntity(
    @PrimaryKey val id: String,
    val referenceCode: String,
    val type: String, // QUOTATION | ORDER
    val status: String, // DRAFT | SENT | APPROVED | COMPLETED | LOST
    val firmName: String,
    val contactName: String,
    val phone: String,
    val itemsSummary: String,
    val itemsJson: String,
    val taxRate: Double,
    val subtotalAmount: Double,
    val totalAmount: Double,
    val createdAtIso: String
)

@Entity(tableName = "cached_tasks")
data class TaskEntity(
    @PrimaryKey val id: String,
    val leadId: String,
    val firmName: String,
    val title: String,
    val priority: String,
    val dueAtIso: String?,
    val isOverdue: Boolean,
    val completed: Boolean
)
