package com.callsync.crm.data.remote

data class LoginRequest(val email: String, val password: String)
data class LoginResponse(val ok: Boolean, val user: UserDto?, val error: String? = null)

data class UserDto(
    val id: String,
    val email: String,
    val name: String,
    val role: String
)

data class RegisterDeviceRequest(
    val name: String,
    val deviceIdentifier: String,
    val appVersion: String
)

data class RegisterDeviceResponse(
    val ok: Boolean,
    val deviceToken: String?,
    val device: DeviceDto?
)

data class HeartbeatRequest(
    val pendingQueueCount: Int,
    val appVersion: String
)

data class HeartbeatResponse(val ok: Boolean, val serverTime: String?)

data class UploadCallResponse(
    val duplicate: Boolean? = false,
    val reason: String? = null,
    val call: UploadCallInfo? = null
)

data class UploadCallInfo(val id: String, val status: String, val audioUrl: String?)

data class CallsFeedResponse(
    val calls: List<CallDto> = emptyList(),
    val kpis: FeedKpisDto? = null,
    val aiMode: String? = null
)

data class FeedKpisDto(
    val todaysCalls: Int = 0,
    val pendingReview: Int = 0,
    val draftedValue: Double = 0.0,
    val overdueTasks: Int = 0
)

data class CallDto(
    val id: String,
    val phoneNumber: String = "",
    val direction: String = "INBOUND",
    val durationSec: Int = 0,
    val simSlot: Int = 1,
    val audioUrl: String? = null,
    val status: String = "NEEDS_REVIEW",
    val intent: String = "UNKNOWN",
    val language: String = "unknown",
    val summary: String? = null,
    val followUpPromise: String? = null,
    val confidenceScore: Double? = null,
    val aiEngineUsed: String? = null,
    val callTimestamp: String = "",
    val lead: CallLeadRefDto? = null,
    val assignedUser: AssignedUserDto? = null,
    val quote: CallQuoteRefDto? = null,
    val lineItems: List<LineItemDto> = emptyList(),
    val transcript: List<TranscriptSegDto> = emptyList(),
    val intelligence: IntelligenceDto? = null
)

data class CallLeadRefDto(
    val id: String = "",
    val firmName: String = "",
    val contactName: String = "",
    val billingName: String = "",
    val deliveryAddress: String? = ""
)

data class AssignedUserDto(val id: String = "", val name: String = "", val role: String = "")
data class CallQuoteRefDto(val id: String = "", val referenceCode: String = "", val totalAmount: Double = 0.0)
data class IntelligenceDto(val isRepeatCustomer: Boolean = false)

data class LineItemDto(
    val id: String? = null,
    val productName: String = "",
    val sizeOrSpec: String = "",
    val quantity: Double = 1.0,
    val unit: String = "pcs",
    val unitPrice: Double = 0.0,
    val priceType: String = "QUOTED_BY_US",
    val confidence: Double = 0.8,
    val needsVerification: Boolean = false,
    val audioTimestampSec: Int? = null,
    val historicalUnitPrice: Double? = null
)

data class TranscriptSegDto(
    val speaker: String = "CUSTOMER",
    val text: String = "",
    val startSec: Double = 0.0,
    val endSec: Double = 0.0
)

data class ApproveCallRequest(
    val firmName: String,
    val contactName: String,
    val billingName: String,
    val deliveryAddress: String,
    val intent: String,
    val followUpPromise: String?,
    val documentType: String,
    val taxRate: Double = 18.0,
    val lineItems: List<LineItemDto>
)

data class GenericOkResponse(val ok: Boolean = false, val error: String? = null)

data class LeadsResponse(val leads: List<LeadDto> = emptyList())

data class LeadDto(
    val id: String,
    val phone: String,
    val firmName: String = "",
    val contactName: String = "",
    val billingName: String = "",
    val deliveryAddress: String = "",
    val city: String = "",
    val pipelineStage: String = "NEW_LEAD",
    val lifetimeRevenue: Double = 0.0,
    val wonOrderCount: Int = 0,
    val isRepeatBuyer: Boolean = false,
    val overdueTasks: Int = 0,
    val notes: String = "",
    val counts: LeadCountsDto? = null
)

data class LeadCountsDto(val calls: Int = 0, val quotes: Int = 0, val tasks: Int = 0)

data class QuotesResponse(val quotes: List<QuoteDto> = emptyList())

data class QuoteDto(
    val id: String,
    val referenceCode: String,
    val type: String,
    val status: String,
    val taxRate: Double = 18.0,
    val subtotalAmount: Double = 0.0,
    val totalAmount: Double = 0.0,
    val createdAt: String = "",
    val lead: CallLeadRefDto? = null,
    val items: List<LineItemDto> = emptyList()
)

data class UpdateQuoteStatusRequest(val status: String)

data class TasksResponse(val tasks: List<TaskDto> = emptyList())
data class TaskDto(
    val id: String,
    val title: String,
    val priority: String = "MEDIUM",
    val dueAt: String? = null,
    val completed: Boolean = false,
    val lead: CallLeadRefDto? = null
)

data class ToggleTaskRequest(val completed: Boolean)

data class DevicesResponse(val devices: List<DeviceDto> = emptyList())
data class DeviceDto(
    val id: String,
    val name: String,
    val deviceIdentifier: String,
    val keyPrefix: String = "",
    val status: String = "ACTIVE",
    val callCount: Int = 0,
    val pendingQueueCount: Int = 0,
    val lastSyncAt: String? = null,
    val assignedUser: AssignedUserDto? = null
)

data class AnalyticsResponse(
    val summary: AnalyticsSummaryDto? = null,
    val employeePerformance: List<EmployeePerfDto> = emptyList()
)

data class AnalyticsSummaryDto(
    val totalBusinessCalls: Int = 0,
    val missedCalls: Int = 0,
    val wonOrders: Int = 0,
    val revenue: Double = 0.0,
    val conversionRate: Double = 0.0,
    val pendingValue: Double = 0.0,
    val pendingQuotations: Int = 0,
    val lostOpportunities: Int = 0,
    val repeatRate: Double = 0.0
)

data class EmployeePerfDto(
    val userId: String,
    val name: String,
    val role: String,
    val callsHandled: Int,
    val missedCalls: Int,
    val ordersWon: Int,
    val revenue: Double,
    val pendingQuotations: Int
)
