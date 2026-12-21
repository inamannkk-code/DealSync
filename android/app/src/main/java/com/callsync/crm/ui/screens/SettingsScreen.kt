package com.callsync.crm.ui.screens

import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.callsync.crm.ui.components.PillTone
import com.callsync.crm.ui.components.StatusPill
import com.callsync.crm.ui.theme.CallSyncColors
import com.callsync.crm.ui.viewmodel.MainUiState

@Composable
fun SettingsScreen(
    state: MainUiState,
    onSaveServer: (String, String) -> Unit,
    onSetSim: (Int) -> Unit,
    onSetMinDuration: (Int) -> Unit,
    onAddExclusion: (String) -> Unit,
    onRemoveExclusion: (String) -> Unit,
    onToggleQuickTag: (Boolean) -> Unit,
    onFolderPicked: (String) -> Unit,
    onOpenHealthShield: () -> Unit,
    onToggleDark: (Boolean) -> Unit,
    onSwitchDemoRole: (String) -> Unit,
    onLogout: () -> Unit
) {
    val context = LocalContext.current
    var serverUrl by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }
    var deviceToken by remember { mutableStateOf("") }
    var minDurText by remember(state.minDurationSec) { mutableStateOf(state.minDurationSec.toString()) }
    var exclInput by remember { mutableStateOf("") }

    val folderLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }
            onFolderPicked(uri.toString())
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Settings", style = MaterialTheme.typography.headlineLarge)

        // Profile & Role Card
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(state.userName.ifBlank { "User" }, fontWeight = FontWeight.Bold)
                        Text(state.userEmail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    StatusPill(state.userRole, PillTone.EMERALD)
                }
                if (state.demoMode) {
                    Text("Switch Demo Role:", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("ADMIN", "MANAGER", "SALESPERSON").forEach { role ->
                            OutlinedButton(
                                onClick = { onSwitchDemoRole(role) },
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(
                                    if (role == "ADMIN") "Owner" else if (role == "MANAGER") "Mgr" else "Rep",
                                    style = MaterialTheme.typography.labelSmall
                                )
                            }
                        }
                    }
                }
            }
        }

        // Server & Device Auth
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("SERVER & DEVICE AUTH", style = MaterialTheme.typography.labelSmall)
                    StatusPill(state.deviceTokenPrefix, if (state.deviceTokenPrefix == "Not Paired") PillTone.AMBER else PillTone.EMERALD)
                }
                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = { serverUrl = it },
                    label = { Text("Server Endpoint URL") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(value = deviceToken, onValueChange = { deviceToken = it }, label = { Text("Device API Key (cs_dev_...)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = { onSaveServer(serverUrl, deviceToken) },
                    shape = RoundedCornerShape(8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Save Server Settings", fontWeight = FontWeight.Bold)
                }
            }
        }

        // Sync Rules
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("SYNC RULES", style = MaterialTheme.typography.labelSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(0 to "Both SIMs", 1 to "SIM 1", 2 to "SIM 2").forEach { (slot, label) ->
                        val active = state.activeSimFilter == slot
                        Button(
                            onClick = { onSetSim(slot) },
                            shape = RoundedCornerShape(8.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.background,
                                contentColor = if (active) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                            ),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(label, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = minDurText,
                        onValueChange = {
                            minDurText = it
                            it.toIntOrNull()?.let(onSetMinDuration)
                        },
                        label = { Text("Min Duration (sec)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text("Post-Call Quick Tag", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = state.postCallQuickTag, onCheckedChange = onToggleQuickTag)
                }
                OutlinedButton(
                    onClick = { folderLauncher.launch(null) },
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (state.recordingFolderUri.isBlank()) "Pick Call Recording Folder (SAF)" else "Change Recording Folder")
                }
                OutlinedButton(
                    onClick = onOpenHealthShield,
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Open 4-Step Background Health Shield")
                }
            }
        }

        // Excluded Personal Numbers
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("EXCLUDED PERSONAL NUMBERS", style = MaterialTheme.typography.labelSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(value = exclInput, onValueChange = { exclInput = it }, label = { Text("+91 phone") }, singleLine = true, modifier = Modifier.weight(1f))
                    Button(
                        onClick = {
                            onAddExclusion(exclInput)
                            exclInput = ""
                        },
                        shape = RoundedCornerShape(8.dp)
                    ) { Text("Add") }
                }
                state.excludedNumbers.forEach { num ->
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(num, style = MaterialTheme.typography.bodySmall)
                        OutlinedButton(onClick = { onRemoveExclusion(num) }) { Text("Remove", style = MaterialTheme.typography.labelSmall) }
                    }
                }
            }
        }

        // Appearance & Logout
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Dark Theme", fontWeight = FontWeight.Medium)
                Switch(checked = state.darkTheme, onCheckedChange = onToggleDark)
            }
        }

        OutlinedButton(
            onClick = onLogout,
            shape = RoundedCornerShape(8.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Sign Out", color = CallSyncColors.Crimson, fontWeight = FontWeight.SemiBold)
        }
        Spacer(Modifier.height(16.dp))
    }
}
