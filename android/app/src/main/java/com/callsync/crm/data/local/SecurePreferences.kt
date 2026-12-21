package com.callsync.crm.data.local

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.callsync.crm.BuildConfig

class SecurePreferences(context: Context) {

    private val prefs: SharedPreferences = try {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "callsync_secure_prefs",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    } catch (_: Exception) {
        context.getSharedPreferences("callsync_prefs_fallback", Context.MODE_PRIVATE)
    }

    fun getServerUrl(): String =
        prefs.getString(KEY_SERVER_URL, BuildConfig.DEFAULT_SERVER_URL) ?: BuildConfig.DEFAULT_SERVER_URL

    fun setServerUrl(url: String) {
        val cleaned = url.trim().let { if (it.endsWith("/")) it else "$it/" }
        prefs.edit().putString(KEY_SERVER_URL, cleaned).apply()
    }

    fun getDeviceToken(): String = prefs.getString(KEY_DEVICE_TOKEN, "") ?: ""
    fun setDeviceToken(token: String) = prefs.edit().putString(KEY_DEVICE_TOKEN, token.trim()).apply()

    fun getAuthToken(): String = prefs.getString(KEY_AUTH_TOKEN, "") ?: ""
    fun setAuthToken(token: String) = prefs.edit().putString(KEY_AUTH_TOKEN, token).apply()

    fun getUserId(): String = prefs.getString(KEY_USER_ID, "") ?: ""
    fun getUserName(): String = prefs.getString(KEY_USER_NAME, "") ?: ""
    fun getUserEmail(): String = prefs.getString(KEY_USER_EMAIL, "") ?: ""
    fun getUserRole(): String = prefs.getString(KEY_USER_ROLE, "SALESPERSON") ?: "SALESPERSON"

    fun saveUser(id: String, name: String, email: String, role: String) {
        prefs.edit()
            .putString(KEY_USER_ID, id)
            .putString(KEY_USER_NAME, name)
            .putString(KEY_USER_EMAIL, email)
            .putString(KEY_USER_ROLE, role.uppercase())
            .apply()
    }

    fun setUserRole(role: String) =
        prefs.edit().putString(KEY_USER_ROLE, role.uppercase()).apply()

    fun isDemoMode(): Boolean = prefs.getBoolean(KEY_DEMO_MODE, BuildConfig.DEMO_MODE_DEFAULT)
    fun setDemoMode(enabled: Boolean) = prefs.edit().putBoolean(KEY_DEMO_MODE, enabled).apply()

    fun isLoggedIn(): Boolean = prefs.getBoolean(KEY_LOGGED_IN, false)
    fun setLoggedIn(loggedIn: Boolean) = prefs.edit().putBoolean(KEY_LOGGED_IN, loggedIn).apply()

    fun isDarkTheme(): Boolean = prefs.getBoolean(KEY_DARK_THEME, false)
    fun setDarkTheme(dark: Boolean) = prefs.edit().putBoolean(KEY_DARK_THEME, dark).apply()

    fun isSyncActive(): Boolean = prefs.getBoolean(KEY_SYNC_ACTIVE, true)
    fun setSyncActive(active: Boolean) = prefs.edit().putBoolean(KEY_SYNC_ACTIVE, active).apply()

    // 0 = Both, 1 = SIM 1, 2 = SIM 2
    fun getActiveSimFilter(): Int = prefs.getInt(KEY_SIM_FILTER, 0)
    fun setActiveSimFilter(slot: Int) = prefs.edit().putInt(KEY_SIM_FILTER, slot).apply()

    fun getMinDurationSec(): Int = prefs.getInt(KEY_MIN_DURATION, 15)
    fun setMinDurationSec(sec: Int) = prefs.edit().putInt(KEY_MIN_DURATION, sec.coerceAtLeast(0)).apply()

    fun getRecordingFolderUri(): String = prefs.getString(KEY_FOLDER_URI, "") ?: ""
    fun setRecordingFolderUri(uri: String) = prefs.edit().putString(KEY_FOLDER_URI, uri).apply()

    fun getExcludedNumbers(): Set<String> =
        prefs.getStringSet(KEY_EXCLUDED_NUMBERS, emptySet())?.toSet() ?: emptySet()

    fun setExcludedNumbers(numbers: Set<String>) =
        prefs.edit().putStringSet(KEY_EXCLUDED_NUMBERS, numbers).apply()

    fun isPostCallQuickTagEnabled(): Boolean = prefs.getBoolean(KEY_QUICK_TAG, true)
    fun setPostCallQuickTagEnabled(enabled: Boolean) = prefs.edit().putBoolean(KEY_QUICK_TAG, enabled).apply()

    fun getLastHeartbeatMs(): Long = prefs.getLong(KEY_LAST_HEARTBEAT, 0L)
    fun setLastHeartbeatMs(ts: Long) = prefs.edit().putLong(KEY_LAST_HEARTBEAT, ts).apply()

    fun isOnboardingComplete(): Boolean = prefs.getBoolean(KEY_ONBOARDING_DONE, false)
    fun setOnboardingComplete(done: Boolean) = prefs.edit().putBoolean(KEY_ONBOARDING_DONE, done).apply()

    fun clearSession() {
        prefs.edit()
            .remove(KEY_AUTH_TOKEN)
            .remove(KEY_USER_ID)
            .remove(KEY_USER_NAME)
            .remove(KEY_USER_EMAIL)
            .putBoolean(KEY_LOGGED_IN, false)
            .apply()
    }

    companion object {
        private const val KEY_SERVER_URL = "server_url"
        private const val KEY_DEVICE_TOKEN = "device_token"
        private const val KEY_AUTH_TOKEN = "auth_token"
        private const val KEY_USER_ID = "user_id"
        private const val KEY_USER_NAME = "user_name"
        private const val KEY_USER_EMAIL = "user_email"
        private const val KEY_USER_ROLE = "user_role"
        private const val KEY_DEMO_MODE = "demo_mode"
        private const val KEY_LOGGED_IN = "logged_in"
        private const val KEY_DARK_THEME = "dark_theme"
        private const val KEY_SYNC_ACTIVE = "sync_active"
        private const val KEY_SIM_FILTER = "sim_filter"
        private const val KEY_MIN_DURATION = "min_duration_sec"
        private const val KEY_FOLDER_URI = "recording_folder_uri"
        private const val KEY_EXCLUDED_NUMBERS = "excluded_numbers"
        private const val KEY_QUICK_TAG = "post_call_quick_tag"
        private const val KEY_LAST_HEARTBEAT = "last_heartbeat_ms"
        private const val KEY_ONBOARDING_DONE = "onboarding_done"
    }
}
