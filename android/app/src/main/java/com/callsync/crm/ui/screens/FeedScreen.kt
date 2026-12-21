package com.callsync.crm.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.CallMade
import androidx.compose.material.icons.automirrored.rounded.CallMissed
import androidx.compose.material.icons.automirrored.rounded.CallReceived
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.callsync.crm.data.local.CallEntity
import com.callsync.crm.data.remote.LineItemDto
import com.callsync.crm.ui.components.HeroStatusCard
import com.callsync.crm.ui.components.KpiTile
import com.callsync.crm.ui.components.PillTone
import com.callsync.crm.ui.components.StatusPill
import com.callsync.crm.ui.theme.CallSyncColors
import com.callsync.crm.ui.viewmodel.MainUiState
import com.callsync.crm.util.Formatters
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken

private val FEED_FILTERS = listOf("All", "Needs Review", "Quotes", "Orders", "Missed")

@Composable
fun FeedScreen(
    state: MainUiState,
    calls: List<CallEntity>,
    onToggleSync: (Boolean) -> Unit,
    onRefresh: () -> Unit,
    onOpenCall: (CallEntity) -> Unit
) {
    var selectedFilter by remember { mutableStateOf("All") }
    val gson = remember { Gson() }
    val isDark = MaterialTheme.colorScheme.background == CallSyncColors.DarkBg

    val filtered = remember(calls, selectedFilter) {
        calls.filter { call ->
            when (selectedFilter) {
                "Needs Review" -> call.status == "NEEDS_REVIEW" || call.status == "FAILED"
                "Quotes" -> call.intent == "QUOTATION_REQUEST"
                "Orders" -> call.intent == "NEW_ORDER"
                "Missed" -> call.direction == "MISSED" || call.intent == "MISSED_CALL"
                else -> true
            }
        }
    }

    val pendingCount = calls.count { it.status == "NEEDS_REVIEW" || it.status == "FAILED" }
    val missedCount = calls.count { it.direction == "MISSED" }
    val draftedValue = remember(calls) {
        calls.sumOf { c ->
            val items: List<LineItemDto> = runCatching {
                gson.fromJson<List<LineItemDto>>(c.lineItemsJson, object : TypeToken<List<LineItemDto>>() {}.type)
            }.getOrDefault(emptyList())
            items.sumOf { it.quantity * it.unitPrice }
        }
    }

    val simLabel = when (state.activeSimFilter) {
        1 -> "SIM 1"
        2 -> "SIM 2"
        else -> "SIM 1 & 2"
    }

    val amberInk = if (isDark) Color(0xFFFBBF24) else CallSyncColors.AmberInkLight
    val crimsonInk = if (isDark) Color(0xFFFF6B57) else CallSyncColors.Crimson

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Live Feed", style = MaterialTheme.typography.headlineLarge)
                    Text(
                        "${state.userName.ifBlank { "Rep" }} • ${state.userRole}",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                IconButton(onClick = onRefresh) {
                    Icon(Icons.Rounded.Refresh, contentDescription = "Refresh")
                }
            }
        }

        item {
            HeroStatusCard(
                active = state.syncActive,
                simLabel = simLabel,
                heartbeatLabel = Formatters.formatRelativeAge(state.lastHeartbeatMs),
                demoMode = state.demoMode,
                onToggle = onToggleSync
            )
        }

        // Responsive 2x2 KPI grid so ₹ values never clip on 360dp phones
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    KpiTile("TODAY'S CALLS", "${calls.size}", modifier = Modifier.weight(1f))
                    KpiTile("PENDING REVIEW", "$pendingCount", accent = amberInk, modifier = Modifier.weight(1f))
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    KpiTile("DRAFTED VALUE", Formatters.formatInrCompact(draftedValue), modifier = Modifier.weight(1f))
                    KpiTile("MISSED LEADS", "$missedCount", accent = if (missedCount > 0) crimsonInk else null, modifier = Modifier.weight(1f))
                }
            }
        }

        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FEED_FILTERS.forEach { label ->
                    val active = selectedFilter == label
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface,
                        border = if (active) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                        modifier = Modifier.clickable { selectedFilter = label }
                    ) {
                        Text(
                            text = label,
                            color = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.labelSmall,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
                        )
                    }
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface
                ) {
                    Column(
                        modifier = Modifier.padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text("No calls in this filter", fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "New calls captured by the background listener will appear here automatically.",
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
        } else {
            items(filtered, key = { it.id }) { call ->
                CallFeedRow(call = call, gson = gson, isDark = isDark, onClick = { onOpenCall(call) })
            }
        }
    }
}

@Composable
private fun CallFeedRow(call: CallEntity, gson: Gson, isDark: Boolean, onClick: () -> Unit) {
    val items: List<LineItemDto> = remember(call.lineItemsJson) {
        runCatching {
            gson.fromJson<List<LineItemDto>>(call.lineItemsJson, object : TypeToken<List<LineItemDto>>() {}.type)
        }.getOrDefault(emptyList())
    }
    val first = items.firstOrNull()
    val (badgeLabel, badgeTone) = when {
        call.direction == "MISSED" && call.status != "SYNCED" -> "MISSED" to PillTone.CRIMSON
        call.status == "SYNCED" -> "SYNCED" to PillTone.EMERALD
        call.status == "FAILED" -> "FAILED" to PillTone.CRIMSON
        call.status == "IGNORED" -> "IGNORED" to PillTone.NEUTRAL
        else -> "VERIFY PRICE" to PillTone.AMBER
    }
    val missedBg = if (isDark) CallSyncColors.CrimsonBgDark else CallSyncColors.CrimsonBgLight
    val missedInk = if (isDark) Color(0xFFFF6B57) else CallSyncColors.Crimson

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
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
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(if (call.direction == "MISSED") missedBg else MaterialTheme.colorScheme.background),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = when (call.direction) {
                        "MISSED" -> Icons.AutoMirrored.Rounded.CallMissed
                        "OUTBOUND" -> Icons.AutoMirrored.Rounded.CallMade
                        else -> Icons.AutoMirrored.Rounded.CallReceived
                    },
                    contentDescription = call.direction,
                    tint = if (call.direction == "MISSED") missedInk else MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.size(18.dp)
                )
            }
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = call.firmName.ifBlank { Formatters.formatPhoneDisplay(call.phoneNumber) },
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (call.isRepeatCustomer) {
                        Spacer(Modifier.width(6.dp))
                        Text(
                            "REPEAT",
                            color = CallSyncColors.Emerald,
                            style = MaterialTheme.typography.labelSmall
                        )
                    }
                }
                Spacer(Modifier.height(2.dp))
                Text(
                    text = "${Formatters.formatPhoneDisplay(call.phoneNumber)} • ${Formatters.formatDuration(call.durationSec)}",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall
                )
                if (first != null) {
                    Spacer(Modifier.height(6.dp))
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(MaterialTheme.colorScheme.background)
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                    ) {
                        Text(
                            text = "${first.quantity.toInt()}× ${first.productName} • ${Formatters.formatInr(first.unitPrice, 2)}",
                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium)
                        )
                    }
                }
            }
            Spacer(Modifier.width(8.dp))
            StatusPill(badgeLabel, badgeTone)
        }
    }
}
