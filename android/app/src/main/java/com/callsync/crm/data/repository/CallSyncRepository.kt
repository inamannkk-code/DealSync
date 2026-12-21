package com.callsync.crm.data.repository

import com.callsync.crm.data.demo.DemoData
import com.callsync.crm.data.local.CallDao
import com.callsync.crm.data.local.CallEntity
import com.callsync.crm.data.local.LeadDao
import com.callsync.crm.data.local.LeadEntity
import com.callsync.crm.data.local.QueuedUploadDao
import com.callsync.crm.data.local.QueuedUploadEntity
import com.callsync.crm.data.local.QuoteDao
import com.callsync.crm.data.local.QuoteEntity
import com.callsync.crm.data.local.SecurePreferences
import com.callsync.crm.data.local.TaskDao
import com.callsync.crm.data.local.TaskEntity
import com.callsync.crm.data.remote.AnalyticsResponse
import com.callsync.crm.data.remote.ApproveCallRequest
import com.callsync.crm.data.remote.CallSyncApi
import com.callsync.crm.data.remote.DeviceDto
import com.callsync.crm.data.remote.HeartbeatRequest
import com.callsync.crm.data.remote.LoginRequest
import com.callsync.crm.data.remote.ToggleTaskRequest
import com.callsync.crm.data.remote.UpdateQuoteStatusRequest
import com.google.gson.Gson
import kotlinx.coroutines.flow.Flow
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CallSyncRepository @Inject constructor(
    private val api: CallSyncApi,
    private val prefs: SecurePreferences,
    private val callDao: CallDao,
    private val leadDao: LeadDao,
    private val quoteDao: QuoteDao,
    private val taskDao: TaskDao,
    private val queueDao: QueuedUploadDao,
    private val gson: Gson
) {
    val callsFlow: Flow<List<CallEntity>> = callDao.observeAll()
    val leadsFlow: Flow<List<LeadEntity>> = leadDao.observeAll()
    val quotesFlow: Flow<List<QuoteEntity>> = quoteDao.observeAll()
    val tasksFlow: Flow<List<TaskEntity>> = taskDao.observeAll()
    val queueFlow: Flow<List<QueuedUploadEntity>> = queueDao.observeAll()

    suspend fun seedDemoIfEmpty() {
        if (!prefs.isDemoMode()) return
        callDao.upsertAll(DemoData.sampleCalls())
        leadDao.upsertAll(DemoData.sampleLeads())
        quoteDao.upsertAll(DemoData.sampleQuotes())
        taskDao.upsertAll(DemoData.sampleTasks())
        DemoData.sampleQueue().forEach { queueDao.insert(it) }
        if (prefs.getLastHeartbeatMs() == 0L) {
            prefs.setLastHeartbeatMs(System.currentTimeMillis() - 120_000L)
        }
    }

    suspend fun login(email: String, password: String): Result<String> {
        if (prefs.isDemoMode()) {
            val role = when {
                email.contains("admin", true) -> "ADMIN"
                email.contains("manager", true) -> "MANAGER"
                else -> "SALESPERSON"
            }
            val name = when (role) {
                "ADMIN" -> "Arjun Malhotra"
                "MANAGER" -> "Priya Nair"
                else -> "Rohan Deshmukh"
            }
            prefs.saveUser("demo-$role", name, email.ifBlank { "$role@callsync.in" }, role)
            prefs.setLoggedIn(true)
            seedDemoIfEmpty()
            return Result.success(role)
        }

        return try {
            val res = api.login(LoginRequest(email.trim(), password))
            val body = res.body()
            if (res.isSuccessful && body?.user != null) {
                prefs.saveUser(body.user.id, body.user.name, body.user.email, body.user.role)
                prefs.setLoggedIn(true)
                Result.success(body.user.role)
            } else {
                Result.failure(Exception(body?.error ?: "Invalid credentials (HTTP ${res.code()})"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun refreshAll(): Result<Unit> {
        if (prefs.isDemoMode()) {
            seedDemoIfEmpty()
            return Result.success(Unit)
        }
        return try {
            val callsRes = api.getCalls("all")
            if (callsRes.isSuccessful) {
                val mapped = callsRes.body()?.calls.orEmpty().map { c ->
                    CallEntity(
                        id = c.id,
                        phoneNumber = c.phoneNumber,
                        firmName = c.lead?.firmName ?: "",
                        contactName = c.lead?.contactName ?: "",
                        billingName = c.lead?.billingName ?: "",
                        deliveryAddress = c.lead?.deliveryAddress ?: "",
                        direction = c.direction,
                        durationSec = c.durationSec,
                        simSlot = c.simSlot,
                        status = c.status,
                        intent = c.intent,
                        language = c.language,
                        summary = c.summary ?: "",
                        audioUrl = c.audioUrl,
                        followUpPromise = c.followUpPromise ?: "",
                        confidenceScore = c.confidenceScore ?: 0.0,
                        isRepeatCustomer = c.intelligence?.isRepeatCustomer ?: false,
                        lineItemsJson = gson.toJson(c.lineItems),
                        transcriptJson = gson.toJson(c.transcript),
                        aiEngineUsed = c.aiEngineUsed ?: "NONE",
                        assignedUserName = c.assignedUser?.name ?: "",
                        quoteRef = c.quote?.referenceCode,
                        timestampIso = c.callTimestamp
                    )
                }
                callDao.clearAll()
                callDao.upsertAll(mapped)
            }

            val leadsRes = api.getLeads()
            if (leadsRes.isSuccessful) {
                val mapped = leadsRes.body()?.leads.orEmpty().map { l ->
                    LeadEntity(
                        id = l.id,
                        phone = l.phone,
                        firmName = l.firmName,
                        contactName = l.contactName,
                        billingName = l.billingName,
                        deliveryAddress = l.deliveryAddress,
                        city = l.city,
                        pipelineStage = l.pipelineStage,
                        lifetimeRevenue = l.lifetimeRevenue,
                        orderCount = l.wonOrderCount,
                        callCount = l.counts?.calls ?: 0,
                        isRepeatBuyer = l.isRepeatBuyer,
                        overdueTasks = l.overdueTasks,
                        notes = l.notes,
                        lastOrderSummary = if (l.wonOrderCount > 0) "${l.wonOrderCount} confirmed orders" else "No orders yet"
                    )
                }
                leadDao.clearAll()
                leadDao.upsertAll(mapped)
            }

            val quotesRes = api.getQuotes("ALL")
            if (quotesRes.isSuccessful) {
                val mapped = quotesRes.body()?.quotes.orEmpty().map { q ->
                    val first = q.items.firstOrNull()
                    val summary = if (first != null) {
                        "${first.quantity.toInt()}× ${first.productName}${if (q.items.size > 1) " +${q.items.size - 1}" else ""}"
                    } else "—"
                    QuoteEntity(
                        id = q.id,
                        referenceCode = q.referenceCode,
                        type = q.type,
                        status = q.status,
                        firmName = q.lead?.firmName ?: "",
                        contactName = q.lead?.contactName ?: "",
                        phone = "",
                        itemsSummary = summary,
                        itemsJson = gson.toJson(q.items),
                        taxRate = q.taxRate,
                        subtotalAmount = q.subtotalAmount,
                        totalAmount = q.totalAmount,
                        createdAtIso = q.createdAt
                    )
                }
                quoteDao.clearAll()
                quoteDao.upsertAll(mapped)
            }

            val tasksRes = api.getTasks("all")
            if (tasksRes.isSuccessful) {
                val mapped = tasksRes.body()?.tasks.orEmpty().map { t ->
                    TaskEntity(
                        id = t.id,
                        leadId = t.lead?.id ?: "",
                        firmName = t.lead?.firmName ?: "",
                        title = t.title,
                        priority = t.priority,
                        dueAtIso = t.dueAt,
                        isOverdue = !t.completed && !t.dueAt.isNullOrBlank(),
                        completed = t.completed
                    )
                }
                taskDao.clearAll()
                taskDao.upsertAll(mapped)
            }
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun approveCall(call: CallEntity, req: ApproveCallRequest): Result<Unit> {
        if (prefs.isDemoMode()) {
            callDao.upsert(
                call.copy(
                    firmName = req.firmName,
                    contactName = req.contactName,
                    billingName = req.billingName,
                    deliveryAddress = req.deliveryAddress,
                    intent = req.intent,
                    followUpPromise = req.followUpPromise ?: "",
                    lineItemsJson = gson.toJson(req.lineItems),
                    status = "SYNCED",
                    quoteRef = call.quoteRef ?: "QT-2026-DEMO"
                )
            )
            val subtotal = req.lineItems.sumOf { it.quantity * it.unitPrice }
            val total = subtotal * (1 + req.taxRate / 100.0)
            quoteDao.upsert(
                QuoteEntity(
                    id = "demo-q-${call.id}",
                    referenceCode = call.quoteRef ?: "QT-2026-DEMO",
                    type = req.documentType,
                    status = if (req.documentType == "ORDER") "APPROVED" else "DRAFT",
                    firmName = req.firmName,
                    contactName = req.contactName,
                    phone = call.phoneNumber,
                    itemsSummary = req.lineItems.firstOrNull()?.let { "${it.quantity.toInt()}× ${it.productName}" } ?: "—",
                    itemsJson = gson.toJson(req.lineItems),
                    taxRate = req.taxRate,
                    subtotalAmount = subtotal,
                    totalAmount = total,
                    createdAtIso = call.timestampIso
                )
            )
            return Result.success(Unit)
        }
        return try {
            val res = api.approveCall(call.id, req)
            if (res.isSuccessful) {
                refreshAll()
                Result.success(Unit)
            } else Result.failure(Exception("HTTP ${res.code()}"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun ignoreCall(call: CallEntity): Result<Unit> {
        if (prefs.isDemoMode()) {
            callDao.upsert(call.copy(status = "IGNORED"))
            return Result.success(Unit)
        }
        return try {
            val res = api.ignoreCall(call.id)
            if (res.isSuccessful) {
                refreshAll()
                Result.success(Unit)
            } else Result.failure(Exception("HTTP ${res.code()}"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun toggleTask(taskId: String, completed: Boolean) {
        taskDao.setCompleted(taskId, completed)
        if (!prefs.isDemoMode()) {
            runCatching { api.toggleTask(taskId, ToggleTaskRequest(completed)) }
        }
    }

    suspend fun updateQuoteStatus(quoteId: String, status: String) {
        if (prefs.isDemoMode()) {
            return
        }
        runCatching {
            api.updateQuoteStatus(quoteId, UpdateQuoteStatusRequest(status))
            refreshAll()
        }
    }

    suspend fun fetchAnalytics(range: String = "all"): AnalyticsResponse {
        if (prefs.isDemoMode()) return DemoData.sampleAnalytics()
        return runCatching { api.getAnalytics(range).body() ?: DemoData.sampleAnalytics() }
            .getOrDefault(AnalyticsResponse())
    }

    suspend fun fetchDevices(): List<DeviceDto> {
        if (prefs.isDemoMode()) return DemoData.sampleDevices()
        return runCatching { api.getDevices().body()?.devices ?: emptyList() }
            .getOrDefault(emptyList())
    }

    suspend fun revokeDevice(deviceId: String): Boolean {
        if (prefs.isDemoMode()) return true
        return runCatching { api.revokeDevice(deviceId).isSuccessful }.getOrDefault(false)
    }

    suspend fun sendHeartbeat(appVersion: String): Boolean {
        if (prefs.isDemoMode()) {
            prefs.setLastHeartbeatMs(System.currentTimeMillis())
            return true
        }
        return try {
            val pending = queueDao.countUnsynced()
            val res = api.sendHeartbeat(HeartbeatRequest(pending, appVersion))
            if (res.isSuccessful) {
                prefs.setLastHeartbeatMs(System.currentTimeMillis())
                true
            } else false
        } catch (_: Exception) {
            false
        }
    }

    suspend fun retryFailedUploads() {
        queueDao.retryAllFailed()
    }
}
