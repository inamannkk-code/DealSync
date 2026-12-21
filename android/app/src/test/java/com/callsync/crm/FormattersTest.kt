package com.callsync.crm

import com.callsync.crm.util.Formatters
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FormattersTest {

    @Test
    fun normalizePhone_stripsIndianPrefixes() {
        assertEquals("9811245678", Formatters.normalizePhone("+91 98112 45678"))
        assertEquals("9811245678", Formatters.normalizePhone("09811245678"))
        assertEquals("9811245678", Formatters.normalizePhone("919811245678"))
    }

    @Test
    fun formatDuration_formatsTabularMinutesAndSeconds() {
        assertEquals("00:00", Formatters.formatDuration(0))
        assertEquals("01:24", Formatters.formatDuration(84))
        assertEquals("02:05", Formatters.formatDuration(125))
    }

    @Test
    fun formatInrCompact_formatsLakhsAndCrores() {
        assertTrue(Formatters.formatInrCompact(342500.0).contains("3.43 L") || Formatters.formatInrCompact(342500.0).contains("3.42 L"))
        assertTrue(Formatters.formatInrCompact(12500000.0).contains("1.25 Cr"))
    }

    @Test
    fun buildWhatsAppQuote_includesGstAndTotals() {
        val text = Formatters.buildWhatsAppQuote(
            referenceCode = "QT-2026-0001",
            firmName = "Sharma Enterprises",
            contactName = "Rajesh Sharma",
            items = listOf(Triple("Corrugated Box", 500.0, 42.5)),
            taxRate = 18.0
        )
        assertTrue(text.contains("QT-2026-0001"))
        assertTrue(text.contains("Sharma Enterprises"))
        assertTrue(text.contains("GST (18%)"))
    }
}
