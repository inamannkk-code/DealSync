package com.callsync.crm.util

import java.text.NumberFormat
import java.util.Locale

object Formatters {
    private val inrFormat = NumberFormat.getCurrencyInstance(Locale("en", "IN"))

    fun normalizePhone(raw: String): String {
        val digits = raw.filter { it.isDigit() }
        return when {
            digits.length == 12 && digits.startsWith("91") -> digits.drop(2)
            digits.length == 11 && digits.startsWith("0") -> digits.drop(1)
            digits.length > 10 -> digits.takeLast(10)
            else -> digits
        }
    }

    fun formatPhoneDisplay(raw: String): String {
        val d = normalizePhone(raw)
        return if (d.length == 10) "+91 ${d.substring(0, 5)} ${d.substring(5)}" else raw
    }

    fun formatInr(amount: Double, decimals: Int = 0): String {
        synchronized(inrFormat) {
            inrFormat.minimumFractionDigits = decimals
            inrFormat.maximumFractionDigits = decimals
            return inrFormat.format(amount)
        }
    }

    fun formatInrCompact(amount: Double): String = when {
        amount >= 10_000_000 -> String.format(Locale("en", "IN"), "₹%.2f Cr", amount / 10_000_000)
        amount >= 100_000 -> String.format(Locale("en", "IN"), "₹%.2f L", amount / 100_000)
        else -> formatInr(amount, 0)
    }

    fun formatDuration(seconds: Int): String {
        val safe = seconds.coerceAtLeast(0)
        return String.format(Locale.US, "%02d:%02d", safe / 60, safe % 60)
    }

    fun formatDurationMs(ms: Long): String = formatDuration((ms / 1000L).toInt())

    fun formatRelativeAge(timestampMs: Long): String {
        if (timestampMs <= 0L) return "Never"
        val diffMin = ((System.currentTimeMillis() - timestampMs) / 60_000L).coerceAtLeast(0)
        return when {
            diffMin < 1 -> "Just now"
            diffMin < 60 -> "${diffMin}m ago"
            diffMin < 1440 -> "${diffMin / 60}h ago"
            else -> "${diffMin / 1440}d ago"
        }
    }

    fun buildWhatsAppQuote(
        referenceCode: String?,
        firmName: String,
        contactName: String,
        items: List<Triple<String, Double, Double>>, // (label, qty, unitPrice)
        taxRate: Double = 18.0
    ): String {
        val sb = StringBuilder()
        sb.appendLine("*Quotation${if (!referenceCode.isNullOrBlank()) " ($referenceCode)" else ""}*")
        sb.appendLine("Dear ${contactName.ifBlank { firmName }},")
        sb.appendLine("Firm: $firmName")
        sb.appendLine()
        var subtotal = 0.0
        items.forEachIndexed { idx, (label, qty, rate) ->
            val total = qty * rate
            subtotal += total
            sb.appendLine("${idx + 1}. $label")
            sb.appendLine("   ${qty.toInt()} × ${formatInr(rate, 2)} = ${formatInr(total, 2)}")
        }
        val gst = subtotal * (taxRate / 100.0)
        sb.appendLine()
        sb.appendLine("Subtotal: ${formatInr(subtotal, 2)}")
        sb.appendLine("GST (${taxRate.toInt()}%): ${formatInr(gst, 2)}")
        sb.appendLine("*Total: ${formatInr(subtotal + gst, 2)}*")
        sb.appendLine("\nRegards,\nCallSync Sales Team")
        return sb.toString()
    }
}
