package com.callsync.crm.ui.screens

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
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.callsync.crm.data.local.QueuedUploadEntity
import com.callsync.crm.ui.components.KpiTile
import com.callsync.crm.ui.components.PillTone
import com.callsync.crm.ui.components.StatusPill
import com.callsync.crm.ui.theme.CallSyncColors
import com.callsync.crm.ui.viewmodel.MainUiState
import com.callsync.crm.util.Formatters
import java.util.Locale

@Composable
fun TeamQueueScreen(
    state: MainUiState,
    queue: List<QueuedUploadEntity>,
    onRetryFailed: () -> Unit,
    onRevokeDevice: (String) -> Unit
) {
    val isManagerOrOwner = state.userRole == "ADMIN" || state.userRole == "MANAGER"
    var showQueueForManager by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(horizontal = 16.dp, vertical = 14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                if (isManagerOrOwner && !showQueueForManager) "Team & Analytics" else "Upload Queue",
                style = MaterialTheme.typography.headlineLarge
            )
            if (isManagerOrOwner) {
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier.clickable { showQueueForManager = !showQueueForManager }
                ) {
                    Text(
                        if (showQueueForManager) "Team View" else "My Queue (${queue.count { it.status != "SYNCED" }})",
                        style = MaterialTheme.typography.labelSmall,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }
            }
        }
        Spacer(Modifier.height(14.dp))

        if (!isManagerOrOwner || showQueueForManager) {
            UploadQueueContent(queue = queue, onRetryFailed = onRetryFailed)
        } else {
            TeamAnalyticsContent(state = state, onRevokeDevice = onRevokeDevice)
        }
    }
}

@Composable
private fun UploadQueueContent(
    queue: List<QueuedUploadEntity>,
    onRetryFailed: () -> Unit
) {
    val failedCount = queue.count { it.status == "FAILED" }
    LazyColumn(
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (failedCount > 0) {
            item {
                Button(
                    onClick = onRetryFailed,
                    shape = RoundedCornerShape(8.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Retry $failedCount Failed Upload(s)", fontWeight = FontWeight.Bold)
                }
            }
        }
        if (queue.isEmpty()) {
            item {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface
                ) {
                    Text(
                        "All recordings are synced. Offline calls will queue here automatically.",
                        modifier = Modifier.padding(24.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        } else {
            items(queue, key = { it.id }) { item ->
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(Formatters.formatPhoneDisplay(item.phoneNumber), fontWeight = FontWeight.SemiBold)
                            StatusPill(
                                item.status,
                                when (item.status) {
                                    "SYNCED" -> PillTone.EMERALD
                                    "FAILED" -> PillTone.CRIMSON
                                    else -> PillTone.AMBER
                                }
                            )
                        }
                        Text(
                            "${item.direction} • SIM ${item.simSlot} • ${Formatters.formatDuration(item.durationSec)} • ${item.audioFileName ?: "Metadata only"}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        if (item.status != "SYNCED") {
                            LinearProgressIndicator(
                                progress = { (item.progressPct / 100f).coerceIn(0f, 1f) },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        item.lastError?.let {
                            Text(it, color = CallSyncColors.Crimson, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TeamAnalyticsContent(
    state: MainUiState,
    onRevokeDevice: (String) -> Unit
) {
    val summary = state.analytics.summary
    val isOwner = state.userRole == "ADMIN"

    LazyColumn(
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                KpiTile("REVENUE", Formatters.formatInrCompact(summary?.revenue ?: 0.0), modifier = Modifier.weight(1f))
                KpiTile("CONV %", String.format(Locale.US, "%.1f%%", summary?.conversionRate ?: 0.0), modifier = Modifier.weight(1f))
            }
        }
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                KpiTile("PENDING ₹", Formatters.formatInrCompact(summary?.pendingValue ?: 0.0), modifier = Modifier.weight(1f))
                KpiTile("MISSED/LOST", "${summary?.lostOpportunities ?: 0}", accent = CallSyncColors.Crimson, modifier = Modifier.weight(1f))
            }
        }

        item {
            Text("EMPLOYEE LEADERBOARD", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        items(state.analytics.employeePerformance, key = { it.userId }) { emp ->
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
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(emp.name, fontWeight = FontWeight.SemiBold)
                        Text(
                            "${emp.role} • ${emp.callsHandled} calls • ${emp.ordersWon} won",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Text(Formatters.formatInr(emp.revenue, 0), fontWeight = FontWeight.Bold)
                }
            }
        }

        item {
            Spacer(Modifier.height(6.dp))
            Text("DEVICE SYNC HEARTBEATS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        items(state.devices, key = { it.id }) { dev ->
            val stale = dev.lastSyncAt.isNullOrBlank() || dev.pendingQueueCount > 1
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
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(dev.name, fontWeight = FontWeight.SemiBold)
                            StatusPill(
                                if (dev.status != "ACTIVE") "REVOKED" else if (stale) "CHECK SYNC" else "ONLINE",
                                if (dev.status != "ACTIVE") PillTone.CRIMSON else if (stale) PillTone.AMBER else PillTone.EMERALD
                            )
                        }
                        Text(
                            "${dev.assignedUser?.name ?: "Unassigned"} • ${dev.callCount} synced • ${dev.pendingQueueCount} pending",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    if (isOwner && dev.status == "ACTIVE") {
                        OutlinedButton(
                            onClick = { onRevokeDevice(dev.id) },
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Text("Revoke", color = CallSyncColors.Crimson, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
    }
}
