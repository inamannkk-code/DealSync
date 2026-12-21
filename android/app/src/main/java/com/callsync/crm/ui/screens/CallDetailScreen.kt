package com.callsync.crm.ui.screens

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.callsync.crm.data.local.CallEntity
import com.callsync.crm.data.remote.LineItemDto
import com.callsync.crm.data.remote.TranscriptSegDto
import com.callsync.crm.ui.components.Media3AudioPlayer
import com.callsync.crm.ui.components.PillTone
import com.callsync.crm.ui.components.StatusPill
import com.callsync.crm.ui.theme.CallSyncColors
import com.callsync.crm.util.Formatters
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken

@Composable
fun CallDetailScreen(
    call: CallEntity,
    onBack: () -> Unit,
    onApprove: (String, String, String, String, String, String, List<LineItemDto>) -> Unit,
    onIgnore: () -> Unit
) {
    val context = LocalContext.current
    val gson = remember { Gson() }
    val isDark = MaterialTheme.colorScheme.background == CallSyncColors.DarkBg
    val amberChipBg = if (isDark) CallSyncColors.AmberBgDark else CallSyncColors.AmberBgLight
    val amberChipInk = if (isDark) Color(0xFFFBBF24) else CallSyncColors.AmberInkLight

    var firmName by remember(call.id) { mutableStateOf(call.firmName) }
    var contactName by remember(call.id) { mutableStateOf(call.contactName) }
    var billingName by remember(call.id) { mutableStateOf(call.billingName) }
    var address by remember(call.id) { mutableStateOf(call.deliveryAddress) }
    var intent by remember(call.id) { mutableStateOf(call.intent) }
    var followUp by remember(call.id) { mutableStateOf(call.followUpPromise) }
    var transcriptOpen by remember { mutableStateOf(false) }
    var seekTargetSec by remember { mutableStateOf<Int?>(null) }

    val initialItems: List<LineItemDto> = remember(call.lineItemsJson) {
        runCatching {
            gson.fromJson<List<LineItemDto>>(call.lineItemsJson, object : TypeToken<List<LineItemDto>>() {}.type)
        }.getOrDefault(emptyList())
    }
    val lineItems = remember(call.id) { mutableStateListOf(*initialItems.toTypedArray()) }

    val transcript: List<TranscriptSegDto> = remember(call.transcriptJson) {
        runCatching {
            gson.fromJson<List<TranscriptSegDto>>(call.transcriptJson, object : TypeToken<List<TranscriptSegDto>>() {}.type)
        }.getOrDefault(emptyList())
    }

    val shareWhatsApp = {
        val text = Formatters.buildWhatsAppQuote(
            referenceCode = call.quoteRef,
            firmName = firmName.ifBlank { Formatters.formatPhoneDisplay(call.phoneNumber) },
            contactName = contactName,
            items = lineItems.map { Triple(it.productName, it.quantity, it.unitPrice) }
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Share WhatsApp Quote"))
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .systemBarsPadding()
            .imePadding()
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    firmName.ifBlank { Formatters.formatPhoneDisplay(call.phoneNumber) },
                    style = MaterialTheme.typography.titleLarge
                )
                Text(
                    "${Formatters.formatPhoneDisplay(call.phoneNumber)} • SIM ${call.simSlot} • ${call.aiEngineUsed}",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            StatusPill(
                label = call.status,
                tone = when (call.status) {
                    "SYNCED" -> PillTone.EMERALD
                    "FAILED" -> PillTone.CRIMSON
                    "IGNORED" -> PillTone.NEUTRAL
                    else -> PillTone.AMBER
                }
            )
            Spacer(Modifier.width(8.dp))
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Compact Dark Media3 Audio Player
            if (call.direction != "MISSED") {
                Media3AudioPlayer(
                    audioUrl = call.audioUrl,
                    totalDurationSec = call.durationSec.coerceAtLeast(30),
                    seekTargetSec = seekTargetSec,
                    onSeekConsumed = { seekTargetSec = null }
                )
            }

            if (call.summary.isNotBlank()) {
                Text(call.summary, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            }

            // Editable CRM Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("EXTRACTED CRM DETAILS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(value = firmName, onValueChange = { firmName = it }, label = { Text("Firm Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = contactName, onValueChange = { contactName = it }, label = { Text("Contact Person") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = billingName, onValueChange = { billingName = it }, label = { Text("Billing Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    OutlinedTextField(value = address, onValueChange = { address = it }, label = { Text("Delivery Address") }, modifier = Modifier.fillMaxWidth(), maxLines = 2)
                    OutlinedTextField(value = followUp, onValueChange = { followUp = it }, label = { Text("Follow-Up Promise") }, modifier = Modifier.fillMaxWidth(), maxLines = 2)
                }
            }

            // Line Items with Tap-to-Jump Audio Timestamps
            if (lineItems.isNotEmpty()) {
                Text("LINE ITEMS (${lineItems.size})", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                lineItems.forEachIndexed { idx, item ->
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            1.dp,
                            if (item.needsVerification) CallSyncColors.Amber else MaterialTheme.colorScheme.outline
                        )
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(item.productName, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                item.audioTimestampSec?.let { sec ->
                                    Row(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(999.dp))
                                            .background(amberChipBg)
                                            .clickable { seekTargetSec = sec }
                                            .padding(horizontal = 9.dp, vertical = 4.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = amberChipInk)
                                        Text(
                                            Formatters.formatDuration(sec),
                                            color = amberChipInk,
                                            style = MaterialTheme.typography.labelSmall
                                        )
                                    }
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedTextField(
                                    value = item.quantity.toInt().toString(),
                                    onValueChange = { v ->
                                        lineItems[idx] = item.copy(quantity = v.toDoubleOrNull() ?: item.quantity)
                                    },
                                    label = { Text("Qty") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    modifier = Modifier.weight(1f),
                                    singleLine = true
                                )
                                OutlinedTextField(
                                    value = item.unitPrice.toString(),
                                    onValueChange = { v ->
                                        lineItems[idx] = item.copy(
                                            unitPrice = v.toDoubleOrNull() ?: item.unitPrice,
                                            needsVerification = false
                                        )
                                    },
                                    label = { Text("Rate (₹)") },
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                    modifier = Modifier.weight(1f),
                                    singleLine = true
                                )
                            }
                            Text(
                                "${item.sizeOrSpec} • ${item.priceType.replace('_', ' ')} • Total ${Formatters.formatInr(item.quantity * item.unitPrice, 2)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // Collapsible Speaker Transcript
            if (transcript.isNotEmpty()) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                ) {
                    Column {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { transcriptOpen = !transcriptOpen }
                                .padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("SPEAKER TRANSCRIPT (${transcript.size})", style = MaterialTheme.typography.labelSmall)
                            Icon(if (transcriptOpen) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, contentDescription = null)
                        }
                        if (transcriptOpen) {
                            transcript.forEach { seg ->
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { seekTargetSec = seg.startSec.toInt() }
                                        .padding(horizontal = 14.dp, vertical = 8.dp)
                                ) {
                                    Text(
                                        "${if (seg.speaker == "REP") "Sales Rep" else "Customer"} • ${Formatters.formatDuration(seg.startSec.toInt())}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    Text(seg.text, style = MaterialTheme.typography.bodyMedium)
                                }
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(12.dp))
        }

        // Sticky Bottom Action Bar
        Surface(
            modifier = Modifier.fillMaxWidth(),
            color = MaterialTheme.colorScheme.background,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onIgnore,
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Text("Ignore")
                }
                OutlinedButton(
                    onClick = shareWhatsApp,
                    shape = RoundedCornerShape(8.dp)
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = "WhatsApp Share")
                }
                Button(
                    onClick = {
                        onApprove(firmName, contactName, billingName, address, intent, followUp, lineItems.toList())
                    },
                    shape = RoundedCornerShape(8.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Approve & Sync CRM", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
