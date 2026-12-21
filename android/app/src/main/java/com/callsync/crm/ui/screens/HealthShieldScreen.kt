package com.callsync.crm.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.callsync.crm.ui.components.PillTone
import com.callsync.crm.ui.components.StatusPill
import com.callsync.crm.ui.viewmodel.MainUiState
import com.callsync.crm.util.OemHelper

@Composable
fun HealthShieldScreen(
    state: MainUiState,
    onFolderPicked: (String) -> Unit,
    onComplete: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val oem = remember { OemHelper.detectOemGuidance() }

    fun checkPhoneGranted(): Boolean {
        val phoneOk =
            ContextCompat.checkSelfPermission(context, Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CALL_LOG) == PackageManager.PERMISSION_GRANTED
        val audioPerm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }
        val audioOk = ContextCompat.checkSelfPermission(context, audioPerm) == PackageManager.PERMISSION_GRANTED
        return phoneOk && audioOk
    }

    var phoneGranted by remember { mutableStateOf(checkPhoneGranted()) }
    var batteryIgnored by remember { mutableStateOf(OemHelper.isBatteryOptimizationIgnored(context)) }

    // Re-check live permission & battery status when returning from system Settings
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                phoneGranted = checkPhoneGranted()
                batteryIgnored = OemHelper.isBatteryOptimizationIgnored(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        phoneGranted = checkPhoneGranted()
    }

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
            .systemBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("Background Health Shield", style = MaterialTheme.typography.headlineLarge)
        Text(
            "Zero AccessibilityService APIs. Complete these 4 quick steps so CallSync never misses a call recording on ${oem.brand}.",
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium
        )
        Spacer(Modifier.height(4.dp))

        ShieldStepCard(
            step = "1. Phone & Call Log Access",
            description = "Captures caller number, direction, duration, and SIM slot after hang-up.",
            granted = phoneGranted,
            actionLabel = if (phoneGranted) "Granted" else "Allow Access",
            onAction = {
                val perms = mutableListOf(
                    Manifest.permission.READ_PHONE_STATE,
                    Manifest.permission.READ_CALL_LOG
                )
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    perms += Manifest.permission.READ_MEDIA_AUDIO
                    perms += Manifest.permission.POST_NOTIFICATIONS
                } else {
                    perms += Manifest.permission.READ_EXTERNAL_STORAGE
                }
                permLauncher.launch(perms.toTypedArray())
            }
        )

        ShieldStepCard(
            step = "2. Call Recording Folder (SAF)",
            description = state.recordingFolderUri.ifBlank { "Typical ${oem.brand} path: ${oem.typicalFolder}" },
            granted = state.recordingFolderUri.isNotBlank(),
            actionLabel = if (state.recordingFolderUri.isNotBlank()) "Change Folder" else "Pick Folder",
            onAction = { folderLauncher.launch(null) }
        )

        ShieldStepCard(
            step = "3. Unrestricted Battery Mode",
            description = "Prevents Android Doze from killing the background sync listener.",
            granted = batteryIgnored,
            actionLabel = if (batteryIgnored) "Unrestricted" else "Disable Limits",
            onAction = {
                runCatching { context.startActivity(OemHelper.requestIgnoreBatteryIntent(context)) }
                batteryIgnored = OemHelper.isBatteryOptimizationIgnored(context)
            }
        )

        ShieldStepCard(
            step = "4. ${oem.brand} Auto-Start & Lock",
            description = oem.autoStartTip,
            granted = true,
            badgeText = "GUIDE",
            actionLabel = "Open OEM Settings",
            onAction = { OemHelper.openAutoStartOrAppSettings(context) }
        )

        Spacer(Modifier.height(10.dp))
        Button(
            onClick = onComplete,
            shape = RoundedCornerShape(8.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary
            ),
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp)
        ) {
            Text("Continue to CallSync", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun ShieldStepCard(
    step: String,
    description: String,
    granted: Boolean,
    actionLabel: String,
    badgeText: String? = null,
    onAction: () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(step, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                StatusPill(
                    label = badgeText ?: if (granted) "READY" else "PENDING",
                    tone = if (badgeText != null) PillTone.NEUTRAL else if (granted) PillTone.EMERALD else PillTone.AMBER
                )
            }
            Spacer(Modifier.height(6.dp))
            Text(
                description,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(10.dp))
            OutlinedButton(
                onClick = onAction,
                shape = RoundedCornerShape(8.dp)
            ) {
                Text(actionLabel, style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}
