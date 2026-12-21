package com.callsync.crm.ui.navigation

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Analytics
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.FolderShared
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.callsync.crm.data.local.CallEntity
import com.callsync.crm.ui.screens.CallDetailScreen
import com.callsync.crm.ui.screens.CrmScreen
import com.callsync.crm.ui.screens.FeedScreen
import com.callsync.crm.ui.screens.HealthShieldScreen
import com.callsync.crm.ui.screens.LoginScreen
import com.callsync.crm.ui.screens.SettingsScreen
import com.callsync.crm.ui.screens.TeamQueueScreen
import com.callsync.crm.ui.viewmodel.MainViewModel

private enum class MainTab { FEED, CRM, TEAM_QUEUE, SETTINGS }

@Composable
fun CallSyncNavHost(viewModel: MainViewModel) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val calls by viewModel.calls.collectAsStateWithLifecycle()
    val leads by viewModel.leads.collectAsStateWithLifecycle()
    val quotes by viewModel.quotes.collectAsStateWithLifecycle()
    val tasks by viewModel.tasks.collectAsStateWithLifecycle()
    val queue by viewModel.uploadQueue.collectAsStateWithLifecycle()

    val snackbarHostState = remember { SnackbarHostState() }
    var activeTab by remember { mutableStateOf(MainTab.FEED) }
    var selectedCall by remember { mutableStateOf<CallEntity?>(null) }
    var showShield by remember { mutableStateOf(false) }

    LaunchedEffect(state.message) {
        state.message?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearMessage()
        }
    }

    if (!state.isLoggedIn) {
        LoginScreen(
            state = state,
            onToggleDemo = viewModel::setDemoMode,
            onLogin = { email, pass ->
                viewModel.login(email, pass) {
                    if (!state.onboardingDone) showShield = true
                }
            }
        )
        return
    }

    if (showShield || !state.onboardingDone) {
        BackHandler(enabled = state.onboardingDone && showShield) {
            showShield = false
        }
        HealthShieldScreen(
            state = state,
            onFolderPicked = viewModel::setRecordingFolderUri,
            onComplete = {
                showShield = false
                viewModel.completeOnboarding()
            }
        )
        return
    }

    selectedCall?.let { call ->
        BackHandler {
            selectedCall = null
        }
        CallDetailScreen(
            call = call,
            onBack = { selectedCall = null },
            onApprove = { firm, contact, billing, address, intent, promise, items ->
                viewModel.approveCall(call, firm, contact, billing, address, intent, promise, items) {
                    selectedCall = null
                }
            },
            onIgnore = {
                viewModel.ignoreCall(call) { selectedCall = null }
            }
        )
        return
    }

    val isManagerOrOwner = state.userRole == "ADMIN" || state.userRole == "MANAGER"

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.background) {
                NavigationBarItem(
                    selected = activeTab == MainTab.FEED,
                    onClick = { activeTab = MainTab.FEED },
                    icon = { Icon(Icons.Rounded.Home, contentDescription = "Feed") },
                    label = { Text("Feed") }
                )
                NavigationBarItem(
                    selected = activeTab == MainTab.CRM,
                    onClick = { activeTab = MainTab.CRM },
                    icon = { Icon(Icons.Rounded.FolderShared, contentDescription = "CRM") },
                    label = { Text("CRM") }
                )
                NavigationBarItem(
                    selected = activeTab == MainTab.TEAM_QUEUE,
                    onClick = { activeTab = MainTab.TEAM_QUEUE },
                    icon = {
                        Icon(
                            if (isManagerOrOwner) Icons.Rounded.Analytics else Icons.Rounded.CloudUpload,
                            contentDescription = "Team or Queue"
                        )
                    },
                    label = { Text(if (isManagerOrOwner) "Team" else "Queue") }
                )
                NavigationBarItem(
                    selected = activeTab == MainTab.SETTINGS,
                    onClick = { activeTab = MainTab.SETTINGS },
                    icon = { Icon(Icons.Rounded.Settings, contentDescription = "Settings") },
                    label = { Text("Settings") }
                )
            }
        }
    ) { padding ->
        androidx.compose.foundation.layout.Box(modifier = Modifier.padding(padding)) {
            when (activeTab) {
                MainTab.FEED -> FeedScreen(
                    state = state,
                    calls = calls,
                    onToggleSync = viewModel::toggleSyncActive,
                    onRefresh = viewModel::refreshAll,
                    onOpenCall = { selectedCall = it }
                )
                MainTab.CRM -> CrmScreen(
                    leads = leads,
                    quotes = quotes,
                    tasks = tasks,
                    onToggleTask = viewModel::toggleTask
                )
                MainTab.TEAM_QUEUE -> TeamQueueScreen(
                    state = state,
                    queue = queue,
                    onRetryFailed = viewModel::retryFailedUploads,
                    onRevokeDevice = viewModel::revokeDevice
                )
                MainTab.SETTINGS -> SettingsScreen(
                    state = state,
                    onSaveServer = viewModel::updateServerConfig,
                    onSetSim = viewModel::setSimFilter,
                    onSetMinDuration = viewModel::setMinDuration,
                    onAddExclusion = viewModel::addExcludedNumber,
                    onRemoveExclusion = viewModel::removeExcludedNumber,
                    onToggleQuickTag = viewModel::setPostCallQuickTag,
                    onFolderPicked = viewModel::setRecordingFolderUri,
                    onOpenHealthShield = { showShield = true },
                    onToggleDark = viewModel::toggleDarkTheme,
                    onSwitchDemoRole = viewModel::switchDemoRole,
                    onLogout = viewModel::logout
                )
            }
        }
    }
}
