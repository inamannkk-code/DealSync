package com.callsync.crm.data.demo

import com.callsync.crm.data.local.CallEntity
import com.callsync.crm.data.local.LeadEntity
import com.callsync.crm.data.local.QueuedUploadEntity
import com.callsync.crm.data.local.QuoteEntity
import com.callsync.crm.data.local.TaskEntity
import com.callsync.crm.data.remote.AnalyticsResponse
import com.callsync.crm.data.remote.AnalyticsSummaryDto
import com.callsync.crm.data.remote.AssignedUserDto
import com.callsync.crm.data.remote.DeviceDto
import com.callsync.crm.data.remote.EmployeePerfDto
import com.callsync.crm.data.remote.LineItemDto
import com.callsync.crm.data.remote.TranscriptSegDto
import com.google.gson.Gson

/**
 * STRICTLY ISOLATED DEMO DATA.
 * Used exclusively when DEMO_MODE toggle is enabled by the user.
 */
object DemoData {
    private val gson = Gson()

    fun sampleCalls(): List<CallEntity> = listOf(
        CallEntity(
            id = "demo-sharma",
            phoneNumber = "9811245678",
            firmName = "Sharma Enterprises",
            contactName = "Rajesh Sharma",
            billingName = "Sharma Enterprises Pvt. Ltd.",
            deliveryAddress = "B-14, Naraina Industrial Area Phase I, New Delhi 110028",
            direction = "INBOUND",
            durationSec = 112,
            simSlot = 1,
            status = "NEEDS_REVIEW",
            intent = "QUOTATION_REQUEST",
            language = "hinglish",
            summary = "[DEMO] Requested GST quote for 500 5-Ply Corrugated Boxes & 200 BOPP Tapes. Verify ₹42.50 rate at 01:24.",
            audioUrl = null,
            followUpPromise = "Send GST quotation PDF on WhatsApp by evening",
            confidenceScore = 0.81,
            isRepeatCustomer = false,
            lineItemsJson = gson.toJson(
                listOf(
                    LineItemDto("li-1", "Corrugated Box", "5-Ply Kraft, 18×12×10\"", 500.0, "pcs", 42.5, "NEGOTIATED", 0.62, true, 84, 44.0),
                    LineItemDto("li-2", "BOPP Packaging Tape", "48mm × 65m", 200.0, "rolls", 38.0, "QUOTED_BY_US", 0.91, false, 32)
                )
            ),
            transcriptJson = gson.toJson(
                listOf(
                    TranscriptSegDto("CUSTOMER", "Hello Rohan ji, Sharma Enterprises se Rajesh bol raha hoon. 500 pieces 5-ply corrugated box chahiye.", 4.0, 18.0),
                    TranscriptSegDto("REP", "Ji bilkul ready stock hai. 48mm BOPP tape ₹38 mein de denge.", 21.0, 36.0),
                    TranscriptSegDto("REP", "Box ka rate 500 qty ke liye ₹42.50 confirm karke quote WhatsApp karta hoon.", 84.0, 98.0)
                )
            ),
            aiEngineUsed = "DEMO_MOCK",
            assignedUserName = "Rohan Deshmukh",
            quoteRef = null,
            timestampIso = "2026-12-21T06:00:00Z"
        ),
        CallEntity(
            id = "demo-kulkarni",
            phoneNumber = "9765422980",
            firmName = "Kulkarni Industrial Supplies",
            contactName = "Vikram Kulkarni",
            billingName = "Kulkarni Industrial Supplies",
            deliveryAddress = "Unit 5, Bhosari MIDC, Pune 411026",
            direction = "INBOUND",
            durationSec = 96,
            simSlot = 1,
            status = "NEEDS_REVIEW",
            intent = "FOLLOW_UP",
            language = "hinglish",
            summary = "[DEMO] Repeat buyer asked for 'same order as last time' — 300 HDPE Drums. Counter-offer ₹865 vs ₹890 at 00:52.",
            audioUrl = null,
            followUpPromise = "Confirm 300-drum rate approval by 2 PM",
            confidenceScore = 0.84,
            isRepeatCustomer = true,
            lineItemsJson = gson.toJson(
                listOf(
                    LineItemDto("li-3", "HDPE Drum", "200L Closed Top", 300.0, "drums", 890.0, "CUSTOMER_REQUESTED", 0.58, true, 52, 890.0)
                )
            ),
            transcriptJson = gson.toJson(
                listOf(
                    TranscriptSegDto("CUSTOMER", "Humein same order as last time chahiye — qty 250 se 300 drums kar do.", 4.0, 21.0),
                    TranscriptSegDto("CUSTOMER", "300 drums pe ₹865 lagao toh aaj hi PO release kar deta hoon.", 52.0, 69.0)
                )
            ),
            aiEngineUsed = "DEMO_MOCK",
            assignedUserName = "Arjun Malhotra",
            quoteRef = null,
            timestampIso = "2026-12-21T05:10:00Z"
        ),
        CallEntity(
            id = "demo-verma",
            phoneNumber = "9820133419",
            firmName = "Verma Traders",
            contactName = "Sandeep Verma",
            billingName = "Verma Traders",
            deliveryAddress = "Bhiwandi Logistics Park, Thane 421302",
            direction = "MISSED",
            durationSec = 0,
            simSlot = 1,
            status = "NEEDS_REVIEW",
            intent = "MISSED_CALL",
            language = "unknown",
            summary = "[DEMO] Missed inbound call — callback required immediately.",
            audioUrl = null,
            followUpPromise = "Return missed call and qualify requirement",
            confidenceScore = 1.0,
            isRepeatCustomer = false,
            lineItemsJson = "[]",
            transcriptJson = "[]",
            aiEngineUsed = "MANUAL",
            assignedUserName = "Rohan Deshmukh",
            quoteRef = null,
            timestampIso = "2026-12-21T04:15:00Z"
        ),
        CallEntity(
            id = "demo-patel",
            phoneNumber = "9924088210",
            firmName = "Patel Hardware & Sanitary",
            contactName = "Kiran Patel",
            billingName = "Patel Hardware & Sanitary LLP",
            deliveryAddress = "GIDC Vatva, Ahmedabad 382445",
            direction = "OUTBOUND",
            durationSec = 88,
            simSlot = 1,
            status = "SYNCED",
            intent = "NEW_ORDER",
            language = "en",
            summary = "[DEMO] Confirmed order OR-2026-0001: 120 Brass Ball Valves & 80 CPVC Elbows.",
            audioUrl = null,
            followUpPromise = "Share dispatch LR after 50% advance",
            confidenceScore = 0.96,
            isRepeatCustomer = false,
            lineItemsJson = gson.toJson(
                listOf(
                    LineItemDto("li-4", "Brass Ball Valve", "1 inch BSP", 120.0, "pcs", 340.0, "CONFIRMED", 0.97, false, 11),
                    LineItemDto("li-5", "CPVC Elbow", "1 inch SDR 11", 80.0, "pcs", 28.0, "CONFIRMED", 0.94, false, 25)
                )
            ),
            transcriptJson = gson.toJson(
                listOf(
                    TranscriptSegDto("REP", "Confirming 120 Brass Ball Valves at ₹340.", 4.0, 16.0),
                    TranscriptSegDto("CUSTOMER", "Confirmed. Add 80 CPVC Elbows at ₹28 each.", 19.0, 36.0)
                )
            ),
            aiEngineUsed = "DEMO_MOCK",
            assignedUserName = "Priya Nair",
            quoteRef = "OR-2026-0001",
            timestampIso = "2026-12-21T02:20:00Z"
        )
    )

    fun sampleLeads(): List<LeadEntity> = listOf(
        LeadEntity("lead-sharma", "9811245678", "Sharma Enterprises", "Rajesh Sharma", "Sharma Enterprises Pvt. Ltd.", "Naraina Phase I, New Delhi", "New Delhi", "NEGOTIATION", 28850.0, 0, 1, false, 0, "Prefers GST PDF quotes on WhatsApp.", "Draft quote pending verification"),
        LeadEntity("lead-kulkarni", "9765422980", "Kulkarni Industrial Supplies", "Vikram Kulkarni", "Kulkarni Industrial Supplies", "Bhosari MIDC, Pune", "Pune", "NEGOTIATION", 262550.0, 1, 2, true, 0, "Repeat buyer every 6 weeks.", "OR-2026-0094 · 250× HDPE Drum @ ₹890"),
        LeadEntity("lead-verma", "9820133419", "Verma Traders", "Sandeep Verma", "Verma Traders", "Bhiwandi Logistics Park, Thane", "Thane", "NEW_LEAD", 0.0, 0, 1, false, 1, "Missed call — urgent callback.", "None yet"),
        LeadEntity("lead-patel", "9924088210", "Patel Hardware & Sanitary", "Kiran Patel", "Patel Hardware & Sanitary LLP", "GIDC Vatva, Ahmedabad", "Ahmedabad", "WON", 50787.2, 1, 1, false, 0, "50% advance payment terms.", "OR-2026-0001 · ₹50,787.20")
    )

    fun sampleQuotes(): List<QuoteEntity> = listOf(
        QuoteEntity("q-1", "OR-2026-0001", "ORDER", "APPROVED", "Patel Hardware & Sanitary", "Kiran Patel", "9924088210", "120× Brass Ball Valve +1", gson.toJson(listOf(LineItemDto("li-4", "Brass Ball Valve", "1 inch", 120.0, "pcs", 340.0, "CONFIRMED"), LineItemDto("li-5", "CPVC Elbow", "1 inch", 80.0, "pcs", 28.0, "CONFIRMED"))), 18.0, 43040.0, 50787.2, "2026-12-21T02:25:00Z"),
        QuoteEntity("q-2", "QT-2026-0001", "QUOTATION", "SENT", "Mehta Agro Foods", "Neha Mehta", "9876511204", "1000× Stand-Up Kraft Pouch", gson.toJson(listOf(LineItemDto("li-6", "Stand-Up Kraft Pouch", "500g", 1000.0, "pcs", 14.5, "QUOTED_BY_US"))), 18.0, 14500.0, 17110.0, "2026-12-20T06:00:00Z"),
        QuoteEntity("q-3", "QT-2026-0002", "QUOTATION", "DRAFT", "Sharma Enterprises", "Rajesh Sharma", "9811245678", "500× Corrugated Box +1", gson.toJson(listOf(LineItemDto("li-1", "Corrugated Box", "5-Ply", 500.0, "pcs", 42.5, "NEGOTIATED"), LineItemDto("li-2", "BOPP Tape", "48mm", 200.0, "rolls", 38.0, "QUOTED_BY_US"))), 18.0, 28850.0, 34043.0, "2026-12-21T06:05:00Z")
    )

    fun sampleTasks(): List<TaskEntity> = listOf(
        TaskEntity("t-1", "lead-verma", "Verma Traders", "Return missed call — Verma Traders (Bhiwandi)", "HIGH", "2026-12-21T04:45:00Z", true, false),
        TaskEntity("t-2", "lead-kulkarni", "Kulkarni Industrial Supplies", "Approve 300-drum rate (₹865 vs ₹890)", "HIGH", "2026-12-21T08:30:00Z", false, false),
        TaskEntity("t-3", "lead-sharma", "Sharma Enterprises", "Send GST quote PDF on WhatsApp", "MEDIUM", "2026-12-21T11:00:00Z", false, false)
    )

    fun sampleQueue(): List<QueuedUploadEntity> = listOf(
        QueuedUploadEntity("q-up-1", "9811245678", "INBOUND", 112, 1, "2026-12-21T06:00:00Z", null, "call_sharma_112s.m4a", "demo-hash-1", true, "SALES", "SYNCED", 100, 1, null, "demo-sharma"),
        QueuedUploadEntity("q-up-2", "9820133419", "MISSED", 0, 1, "2026-12-21T04:15:00Z", null, null, null, false, "SALES", "SYNCED", 100, 1, null, "demo-verma"),
        QueuedUploadEntity("q-up-3", "9899100234", "OUTBOUND", 68, 2, "2026-12-21T06:18:00Z", null, "call_gupta_68s.m4a", "demo-hash-3", true, "UNSPECIFIED", "FAILED", 42, 2, "Network timeout — retry when connected", null)
    )

    fun sampleDevices(): List<DeviceDto> = listOf(
        DeviceDto("dev-1", "Sales Floor Pixel 8", "android-pixel8-sales01", "cs_dev_demo_pi", "ACTIVE", 24, 0, "2026-12-21T06:20:00Z", AssignedUserDto("u-3", "Rohan Deshmukh", "SALESPERSON")),
        DeviceDto("dev-2", "Field Redmi Note 13", "android-redmi-sales02", "cs_dev_redmi_8", "ACTIVE", 9, 2, "2026-12-19T14:00:00Z", AssignedUserDto("u-2", "Priya Nair", "MANAGER"))
    )

    fun sampleAnalytics(): AnalyticsResponse = AnalyticsResponse(
        summary = AnalyticsSummaryDto(
            totalBusinessCalls = 28,
            missedCalls = 3,
            wonOrders = 6,
            revenue = 342500.0,
            conversionRate = 21.4,
            pendingValue = 51153.0,
            pendingQuotations = 2,
            lostOpportunities = 3,
            repeatRate = 33.3
        ),
        employeePerformance = listOf(
            EmployeePerfDto("u-1", "Arjun Malhotra", "ADMIN", 8, 0, 2, 262550.0, 1),
            EmployeePerfDto("u-2", "Priya Nair", "MANAGER", 9, 1, 2, 50787.2, 0),
            EmployeePerfDto("u-3", "Rohan Deshmukh", "SALESPERSON", 11, 2, 2, 29162.8, 1)
        )
    )
}
