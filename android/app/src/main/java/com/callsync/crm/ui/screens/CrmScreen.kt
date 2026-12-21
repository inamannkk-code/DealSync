package com.callsync.crm.ui.screens

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.callsync.crm.data.local.LeadEntity
import com.callsync.crm.data.local.QuoteEntity
import com.callsync.crm.data.local.TaskEntity
import com.callsync.crm.data.remote.LineItemDto
import com.callsync.crm.ui.components.PillTone
import com.callsync.crm.ui.components.StatusPill
import com.callsync.crm.ui.theme.CallSyncColors
import com.callsync.crm.util.Formatters
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken

@Composable
fun CrmScreen(
    leads: List<LeadEntity>,
    quotes: List<QuoteEntity>,
    tasks: List<TaskEntity>,
    onToggleTask: (String, Boolean) -> Unit
) {
    val context = LocalContext.current
    val gson = remember { Gson() }
    var tab by remember { mutableIntStateOf(0) }
    var selectedLead by remember { mutableStateOf<LeadEntity?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Text("CRM", style = MaterialTheme.typography.headlineLarge)
        Spacer(Modifier.height(12.dp))

        // Segmented Tabs: Leads | Quotes & Orders | Tasks
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(10.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Row(modifier = Modifier.padding(4.dp)) {
                listOf("Leads", "Quotes", "Tasks").forEachIndexed { idx, label ->
                    val active = tab == idx
                    Surface(
                        modifier = Modifier
                            .weight(1f)
                            .clickable { tab = idx },
                        shape = RoundedCornerShape(7.dp),
                        color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface
                    ) {
                        Text(
                            text = label,
                            color = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.labelSmall,
                            modifier = Modifier.padding(vertical = 9.dp, horizontal = 8.dp),
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            when (tab) {
                0 -> items(leads, key = { it.id }) { lead ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { selectedLead = lead },
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text(lead.firmName.ifBlank { lead.phone }, fontWeight = FontWeight.SemiBold)
                                    if (lead.isRepeatBuyer) StatusPill("REPEAT", PillTone.EMERALD)
                                    if (lead.overdueTasks > 0) StatusPill("OVERDUE", PillTone.CRIMSON)
                                }
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    "${lead.contactName.ifBlank { "Unnamed" }} • ${lead.city.ifBlank { Formatters.formatPhoneDisplay(lead.phone) }}",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(
                                    Formatters.formatInr(lead.lifetimeRevenue, 0),
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.bodyMedium.copy(fontFeatureSettings = "tnum")
                                )
                                Text(
                                    lead.pipelineStage.replace('_', ' '),
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.labelSmall
                                )
                            }
                        }
                    }
                }

                1 -> items(quotes, key = { it.id }) { quote ->
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text(quote.referenceCode, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium.copy(fontFeatureSettings = "tnum"))
                                    StatusPill(
                                        quote.status,
                                        when (quote.status) {
                                            "APPROVED", "COMPLETED" -> PillTone.EMERALD
                                            "LOST" -> PillTone.CRIMSON
                                            else -> PillTone.AMBER
                                        }
                                    )
                                }
                                Text(quote.firmName, fontWeight = FontWeight.Medium)
                                Text(
                                    "${quote.itemsSummary} • ${Formatters.formatInr(quote.totalAmount, 2)}",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            IconButton(onClick = {
                                val parsedItems: List<LineItemDto> = runCatching {
                                    gson.fromJson<List<LineItemDto>>(quote.itemsJson, object : TypeToken<List<LineItemDto>>() {}.type)
                                }.getOrDefault(emptyList())
                                val text = Formatters.buildWhatsAppQuote(
                                    referenceCode = quote.referenceCode,
                                    firmName = quote.firmName,
                                    contactName = quote.contactName,
                                    items = parsedItems.map { Triple(it.productName, it.quantity, it.unitPrice) },
                                    taxRate = quote.taxRate
                                )
                                val send = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, text)
                                }
                                context.startActivity(Intent.createChooser(send, "Share WhatsApp Quote"))
                            }) {
                                Icon(Icons.Rounded.Share, contentDescription = "Share WhatsApp")
                            }
                        }
                    }
                }

                else -> items(tasks, key = { it.id }) { task ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onToggleTask(task.id, !task.completed) },
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = if (task.completed) Icons.Rounded.CheckCircle else Icons.Rounded.RadioButtonUnchecked,
                                contentDescription = null,
                                tint = if (task.completed) CallSyncColors.Emerald else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Column(modifier = Modifier.weight(1f)) {
                                Text(task.title, fontWeight = FontWeight.Medium)
                                Text(
                                    "${task.firmName} • ${task.priority}",
                                    color = if (task.isOverdue && !task.completed) CallSyncColors.Crimson else MaterialTheme.colorScheme.onSurfaceVariant,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            if (task.isOverdue && !task.completed) {
                                StatusPill("OVERDUE", PillTone.CRIMSON)
                            }
                        }
                    }
                }
            }
        }
    }

    selectedLead?.let { lead ->
        AlertDialog(
            onDismissRequest = { selectedLead = null },
            title = { Text(lead.firmName.ifBlank { lead.phone }, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Contact: ${lead.contactName.ifBlank { "—" }}")
                    Text("Phone: ${Formatters.formatPhoneDisplay(lead.phone)}")
                    Text("Address: ${lead.deliveryAddress.ifBlank { "—" }}")
                    Text("Past Orders: ${lead.orderCount} (${Formatters.formatInr(lead.lifetimeRevenue, 0)})")
                    Text("Last Order: ${lead.lastOrderSummary}")
                    if (lead.notes.isNotBlank()) Text("Notes: ${lead.notes}")
                }
            },
            confirmButton = {
                TextButton(onClick = { selectedLead = null }) { Text("Close") }
            }
        )
    }
}
