package com.callsync.crm.util

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

data class OemGuidance(
    val brand: String,
    val typicalFolder: String,
    val autoStartTip: String,
    val autoStartIntents: List<Intent>
)

object OemHelper {

    fun isBatteryOptimizationIgnored(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    fun requestIgnoreBatteryIntent(context: Context): Intent =
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
            data = Uri.parse("package:${context.packageName}")
        }

    fun detectOemGuidance(): OemGuidance {
        val m = Build.MANUFACTURER.lowercase()
        return when {
            m.contains("xiaomi") || m.contains("redmi") || m.contains("poco") -> OemGuidance(
                brand = "Xiaomi / Redmi / POCO",
                typicalFolder = "/MIUI/sound_recorder/call_rec",
                autoStartTip = "Enable Autostart & set Battery Saver to 'No restrictions', then lock CallSync in Recents.",
                autoStartIntents = listOf(
                    Intent().setComponent(
                        ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
                    )
                )
            )
            m.contains("samsung") -> OemGuidance(
                brand = "Samsung",
                typicalFolder = "/Recordings/Call",
                autoStartTip = "Add CallSync to 'Never sleeping apps' under Device Care > Battery > Background usage limits.",
                autoStartIntents = listOf(
                    Intent().setComponent(
                        ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity")
                    )
                )
            )
            m.contains("oppo") || m.contains("realme") || m.contains("oneplus") -> OemGuidance(
                brand = Build.MANUFACTURER.replaceFirstChar { it.uppercase() },
                typicalFolder = "/Music/Recordings/Call Recordings (or ODialer)",
                autoStartTip = "Enable 'Allow auto-launch' & 'Allow background activity' in App Info > Battery usage.",
                autoStartIntents = listOf(
                    Intent().setComponent(
                        ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")
                    ),
                    Intent().setComponent(
                        ComponentName("com.oplus.battery", "com.oplus.powermanager.fuelgaue.PowerUsageModelActivity")
                    )
                )
            )
            m.contains("vivo") || m.contains("iqoo") -> OemGuidance(
                brand = "Vivo / iQOO",
                typicalFolder = "/Recordings/Record/Call",
                autoStartTip = "Enable Autostart & 'High background power consumption' in iManager > App Manager.",
                autoStartIntents = listOf(
                    Intent().setComponent(
                        ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")
                    )
                )
            )
            else -> OemGuidance(
                brand = Build.MANUFACTURER.replaceFirstChar { it.uppercase() },
                typicalFolder = "/Recordings/Call",
                autoStartTip = "Disable battery optimization and keep CallSync unrestricted in App Info > Battery.",
                autoStartIntents = emptyList()
            )
        }
    }

    fun openAutoStartOrAppSettings(context: Context) {
        val guidance = detectOemGuidance()
        for (intent in guidance.autoStartIntents) {
            try {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                return
            } catch (_: Exception) {
                // Fall through to next intent
            }
        }
        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(fallback)
    }
}
