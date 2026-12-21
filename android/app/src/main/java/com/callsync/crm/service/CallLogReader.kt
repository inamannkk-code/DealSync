package com.callsync.crm.service

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CallLog
import androidx.core.content.ContextCompat
import com.callsync.crm.util.Formatters

data class CallLogEntry(
    val phoneNumber: String,
    val direction: String, // INBOUND | OUTBOUND | MISSED
    val durationSec: Int,
    val timestampMs: Long,
    val simSlot: Int
)

object CallLogReader {

    fun getLatestCall(context: Context): CallLogEntry? {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CALL_LOG)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return null
        }

        val projection = arrayOf(
            CallLog.Calls.NUMBER,
            CallLog.Calls.TYPE,
            CallLog.Calls.DURATION,
            CallLog.Calls.DATE,
            CallLog.Calls.PHONE_ACCOUNT_ID
        )

        context.contentResolver.query(
            CallLog.Calls.CONTENT_URI,
            projection,
            null,
            null,
            "${CallLog.Calls.DATE} DESC"
        )?.use { cursor ->
            if (!cursor.moveToFirst()) return null
            val rawNumber = cursor.getString(0) ?: ""
            val type = cursor.getInt(1)
            val duration = cursor.getInt(2).coerceAtLeast(0)
            val dateMs = cursor.getLong(3)
            val accountId = cursor.getString(4) ?: ""

            val direction = when (type) {
                CallLog.Calls.OUTGOING_TYPE -> "OUTBOUND"
                CallLog.Calls.MISSED_TYPE, CallLog.Calls.REJECTED_TYPE -> "MISSED"
                else -> "INBOUND"
            }

            // Best-effort SIM slot derivation from PHONE_ACCOUNT_ID (slot 1 or 2)
            val simSlot = when {
                accountId.contains("2") || accountId.endsWith("1") -> 2
                else -> 1
            }

            return CallLogEntry(
                phoneNumber = Formatters.normalizePhone(rawNumber).ifBlank { rawNumber },
                direction = direction,
                durationSec = duration,
                timestampMs = dateMs,
                simSlot = simSlot
            )
        }
        return null
    }
}
