package com.callsync.crm.ui.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.work.WorkManager
import com.callsync.crm.BuildConfig
import com.callsync.crm.data.local.CallEntity
import com.callsync.crm.data.local.LeadEntity
import com.callsync.crm.data.local.QueuedUploadEntity
import com.callsync.crm.data.local.QuoteEntity
import com.callsync.crm.data.local.SecurePreferences
import com.callsync.crm.data.local.TaskEntity
import com.callsync.crm.data.remote.AnalyticsResponse
import com.callsync.crm.data.remote.ApproveCallRequest
import com.callsync.crm.data.remote.DeviceDto
import com.callsync.crm.data.remote.LineItemDto
import com.callsync.crm.data.repository.CallSyncRepository
import com.callsync.crm.service.CallSyncForegroundService
import com.callsync.crm.service.SyncScheduler
import com.callsync.crm.util.Formatters
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class MainUiState(
    val isLoggedIn: Boolean = false,
    val demoMode: Boolean = true,
    val onboardingDone: Boolean = false,
    val darkTheme: Boolean = false,
    val syncActive: Boolean = true,
    val userName: String = "",
    val userEmail: String = "",
    val userRole: String = "SALESPERSON", // ADMIN | MANAGER | SALESPERSON
    val serverUrl: String = BuildConfig.DEFAULT_SERVER_URL,
    val deviceTokenPrefix: String = "",
    val activeSimFilter: Int = 0, // 0=Both, 1=SIM 1, 2=SIM 2
    val minDurationSec: Int = 15,
    val recordingFolderUri: String = "",
    val excludedNumbers: Set<String> = emptySet(),
    val postCallQuickTag: Boolean = true,
    val lastHeartbeatMs: Long = 0L,
    val isRefreshing: Boolean = false,
    val loginError: String? = null,
    val message: String? = null,
    val analytics: AnalyticsResponse = AnalyticsResponse(),
    val devices: List<DeviceDto> = emptyList()
)

@HiltViewModel
class MainViewModel @Inject constructor(
    application: Application,
    private val repository: CallSyncRepository,
    private val prefs: SecurePreferences,
    private val workManager: WorkManager
) : AndroidViewModel(application) {

    private val _uiState = MutableStateFlow(readPrefsSnapshot())
    val uiState: StateFlow<MainUiState> = _uiState.asStateFlow()

    val calls: StateFlow<List<CallEntity>> = repository.callsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val leads: StateFlow<List<LeadEntity>> = repository.leadsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val quotes: StateFlow<List<QuoteEntity>> = repository.quotesFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val tasks: StateFlow<List<TaskEntity>> = repository.tasksFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val uploadQueue: StateFlow<List<QueuedUploadEntity>> = repository.queueFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        viewModelScope.launch {
            if (prefs.isDemoMode()) {
                repository.seedDemoIfEmpty()
            }
            if (prefs.isLoggedIn()) {
                refreshAll()
            }
        }
    }

    private fun readPrefsSnapshot(): MainUiState {
        val token = prefs.getDeviceToken()
        return MainUiState(
            isLoggedIn = prefs.isLoggedIn(),
            demoMode = prefs.isDemoMode(),
            onboardingDone = prefs.isOnboardingComplete(),
            darkTheme = prefs.isDarkTheme(),
            syncActive = prefs.isSyncActive(),
            userName = prefs.getUserName(),
            userEmail = prefs.getUserEmail(),
            userRole = prefs.getUserRole(),
            serverUrl = prefs.getServerUrl(),
            deviceTokenPrefix = if (token.length >= 12) "${token.take(12)}..." else if (token.isNotBlank()) "Configured" else "Not Paired",
            activeSimFilter = prefs.getActiveSimFilter(),
            minDurationSec = prefs.getMinDurationSec(),
            recordingFolderUri = prefs.getRecordingFolderUri(),
            excludedNumbers = prefs.getExcludedNumbers(),
            postCallQuickTag = prefs.isPostCallQuickTagEnabled(),
            lastHeartbeatMs = prefs.getLastHeartbeatMs()
        )
    }

    fun clearMessage() = _uiState.update { it.copy(message = null, loginError = null) }

    fun setDemoMode(enabled: Boolean) {
        prefs.setDemoMode(enabled)
        _uiState.update { it.copy(demoMode = enabled) }
        if (enabled) viewModelScope.launch { repository.seedDemoIfEmpty(); loadTeamData() }
    }

    fun login(email: String, password: String, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _uiState.update { it.copy(isRefreshing = true, loginError = null) }
            val result = repository.login(email, password)
            result.onSuccess {
                _uiState.value = readPrefsSnapshot().copy(isRefreshing = false)
                refreshAll()
                onSuccess()
            }.onFailure { err ->
                _uiState.update { it.copy(isRefreshing = false, loginError = err.message ?: "Login failed") }
            }
        }
    }

    fun switchDemoRole(role: String) {
        prefs.setUserRole(role)
        val name = when (role) {
            "ADMIN" -> "Arjun Malhotra"
            "MANAGER" -> "Priya Nair"
            else -> "Rohan Deshmukh"
        }
        prefs.saveUser("demo-$role", name, "${role.lowercase()}@callsync.in", role)
        _uiState.update {
            it.copy(userRole = role, userName = name, userEmail = "${role.lowercase()}@callsync.in", message = "Switched role to $role")
        }
        loadTeamData()
    }

    fun logout() {
        prefs.clearSession()
        runCatching { CallSyncForegroundService.stop(getApplication()) }
        _uiState.value = readPrefsSnapshot()
    }

    fun completeOnboarding() {
        prefs.setOnboardingComplete(true)
        _uiState.update { it.copy(onboardingDone = true) }
        if (prefs.isSyncActive()) {
            runCatching { CallSyncForegroundService.start(getApplication()) }
            SyncScheduler.scheduleHeartbeat(workManager)
        }
    }

    fun toggleSyncActive(active: Boolean) {
        prefs.setSyncActive(active)
        _uiState.update { it.copy(syncActive = active, message = if (active) "Call sync activated" else "Call sync paused") }
        runCatching {
            if (active) CallSyncForegroundService.start(getApplication())
            else CallSyncForegroundService.stop(getApplication())
        }
    }

    fun toggleDarkTheme(dark: Boolean) {
        prefs.setDarkTheme(dark)
        _uiState.update { it.copy(darkTheme = dark) }
    }

    fun updateServerConfig(url: String, token: String) {
        prefs.setServerUrl(url)
        if (token.isNotBlank()) prefs.setDeviceToken(token)
        _uiState.value = readPrefsSnapshot().copy(message = "Server configuration saved")
    }

    fun setSimFilter(slot: Int) {
        prefs.setActiveSimFilter(slot)
        _uiState.update { it.copy(activeSimFilter = slot) }
    }

    fun setMinDuration(sec: Int) {
        prefs.setMinDurationSec(sec)
        _uiState.update { it.copy(minDurationSec = sec.coerceAtLeast(0)) }
    }

    fun setRecordingFolderUri(uri: String) {
        prefs.setRecordingFolderUri(uri)
        _uiState.update { it.copy(recordingFolderUri = uri, message = "Recording folder saved") }
    }

    fun addExcludedNumber(number: String) {
        val norm = Formatters.normalizePhone(number)
        if (norm.isBlank()) return
        val next = prefs.getExcludedNumbers() + norm
        prefs.setExcludedNumbers(next)
        _uiState.update { it.copy(excludedNumbers = next) }
    }

    fun removeExcludedNumber(number: String) {
        val next = prefs.getExcludedNumbers() - number
        prefs.setExcludedNumbers(next)
        _uiState.update { it.copy(excludedNumbers = next) }
    }

    fun setPostCallQuickTag(enabled: Boolean) {
        prefs.setPostCallQuickTagEnabled(enabled)
        _uiState.update { it.copy(postCallQuickTag = enabled) }
    }

    fun refreshAll() {
        viewModelScope.launch {
            _uiState.update { it.copy(isRefreshing = true) }
            repository.refreshAll()
            loadTeamData()
            repository.sendHeartbeat(BuildConfig.VERSION_NAME)
            _uiState.update {
                it.copy(isRefreshing = false, lastHeartbeatMs = prefs.getLastHeartbeatMs())
            }
        }
    }

    fun loadTeamData() {
        viewModelScope.launch {
            val analytics = repository.fetchAnalytics("all")
            val devices = repository.fetchDevices()
            _uiState.update { it.copy(analytics = analytics, devices = devices) }
        }
    }

    fun approveCall(
        call: CallEntity,
        firmName: String,
        contactName: String,
        billingName: String,
        deliveryAddress: String,
        intent: String,
        followUpPromise: String,
        items: List<LineItemDto>,
        onDone: () -> Unit
    ) {
        viewModelScope.launch {
            val req = ApproveCallRequest(
                firmName = firmName,
                contactName = contactName,
                billingName = billingName,
                deliveryAddress = deliveryAddress,
                intent = intent,
                followUpPromise = followUpPromise.ifBlank { null },
                documentType = if (intent == "NEW_ORDER") "ORDER" else "QUOTATION",
                taxRate = 18.0,
                lineItems = items
            )
            repository.approveCall(call, req)
                .onSuccess {
                    _uiState.update { it.copy(message = "Synced to CRM") }
                    onDone()
                }
                .onFailure { err ->
                    _uiState.update { it.copy(message = "Sync failed: ${err.message}") }
                }
        }
    }

    fun ignoreCall(call: CallEntity, onDone: () -> Unit) {
        viewModelScope.launch {
            repository.ignoreCall(call).onSuccess {
                _uiState.update { it.copy(message = "Call ignored") }
                onDone()
            }
        }
    }

    fun toggleTask(taskId: String, completed: Boolean) {
        viewModelScope.launch { repository.toggleTask(taskId, completed) }
    }

    fun retryFailedUploads() {
        viewModelScope.launch {
            repository.retryFailedUploads()
            SyncScheduler.enqueueUploads(workManager)
            _uiState.update { it.copy(message = "Retrying failed uploads") }
        }
    }

    fun revokeDevice(deviceId: String) {
        viewModelScope.launch {
            val ok = repository.revokeDevice(deviceId)
            _uiState.update { it.copy(message = if (ok) "Device revoked" else "Revoke failed") }
            loadTeamData()
        }
    }
}
