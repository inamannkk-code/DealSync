package com.callsync.crm.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackParameters
import androidx.media3.exoplayer.ExoPlayer
import com.callsync.crm.ui.theme.CallSyncColors
import com.callsync.crm.util.Formatters
import kotlinx.coroutines.delay

enum class PillTone { EMERALD, AMBER, CRIMSON, NEUTRAL }

@Composable
fun StatusPill(label: String, tone: PillTone, modifier: Modifier = Modifier) {
    val isDark = MaterialTheme.colorScheme.background == CallSyncColors.DarkBg
    val (bg, ink) = when (tone) {
        PillTone.EMERALD -> (if (isDark) CallSyncColors.EmeraldBgDark else CallSyncColors.EmeraldBgLight) to (if (isDark) Color(0xFF34D389) else CallSyncColors.Emerald)
        PillTone.AMBER -> (if (isDark) CallSyncColors.AmberBgDark else CallSyncColors.AmberBgLight) to (if (isDark) Color(0xFFFBBF24) else CallSyncColors.AmberInkLight)
        PillTone.CRIMSON -> (if (isDark) CallSyncColors.CrimsonBgDark else CallSyncColors.CrimsonBgLight) to (if (isDark) Color(0xFFFF6B57) else CallSyncColors.Crimson)
        PillTone.NEUTRAL -> MaterialTheme.colorScheme.surface to MaterialTheme.colorScheme.onSurfaceVariant
    }
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .padding(horizontal = 9.dp, vertical = 3.dp)
    ) {
        Text(
            text = label.uppercase(),
            color = ink,
            style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp)
        )
    }
}

@Composable
fun HeroStatusCard(
    active: Boolean,
    simLabel: String,
    heartbeatLabel: String,
    demoMode: Boolean,
    onToggle: (Boolean) -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Color(0xFF0E0E0E)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(9.dp)
                            .clip(CircleShape)
                            .background(if (active) CallSyncColors.Emerald else CallSyncColors.Amber)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (active) "Active • Listening for Calls" else "Paused • Sync Off",
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp
                    )
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "$simLabel • Heartbeat $heartbeatLabel${if (demoMode) " • DEMO" else ""}",
                    color = Color.White.copy(alpha = 0.7f),
                    style = MaterialTheme.typography.bodySmall
                )
            }
            Switch(
                checked = active,
                onCheckedChange = onToggle,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = Color.Black,
                    checkedTrackColor = Color.White,
                    uncheckedThumbColor = Color.White,
                    uncheckedTrackColor = Color.White.copy(alpha = 0.25f)
                )
            )
        }
    }
}

@Composable
fun KpiTile(
    label: String,
    value: String,
    accent: Color? = null,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(
                text = label,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp)
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = value,
                color = accent ?: MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                style = MaterialTheme.typography.titleLarge.copy(fontFeatureSettings = "tnum")
            )
        }
    }
}

/**
 * Compact dark #141414 Media3 (ExoPlayer) audio player supporting timestamp jumps and 1x/1.5x/2x speed.
 */
@Composable
fun Media3AudioPlayer(
    audioUrl: String?,
    totalDurationSec: Int,
    seekTargetSec: Int?,
    onSeekConsumed: () -> Unit
) {
    val context = LocalContext.current
    var isPlaying by remember { mutableStateOf(false) }
    var positionMs by remember { mutableLongStateOf(0L) }
    var speed by remember { mutableFloatStateOf(1f) }
    val durationMs = (totalDurationSec.coerceAtLeast(1)) * 1000L

    val exoPlayer = remember(audioUrl) {
        if (!audioUrl.isNullOrBlank()) {
            ExoPlayer.Builder(context).build().apply {
                setMediaItem(MediaItem.fromUri(audioUrl))
                prepare()
            }
        } else null
    }

    DisposableEffect(exoPlayer) {
        onDispose { exoPlayer?.release() }
    }

    LaunchedEffect(seekTargetSec) {
        if (seekTargetSec != null) {
            val ms = seekTargetSec * 1000L
            positionMs = ms.coerceIn(0L, durationMs)
            exoPlayer?.seekTo(positionMs)
            exoPlayer?.play()
            isPlaying = true
            onSeekConsumed()
        }
    }

    LaunchedEffect(isPlaying, speed, exoPlayer) {
        while (isPlaying) {
            if (exoPlayer != null) {
                positionMs = exoPlayer.currentPosition.coerceIn(0L, durationMs)
            } else {
                // Smooth preview playback for isolated DEMO_MODE when no server audio URL is present
                delay(250L)
                positionMs = (positionMs + (250f * speed).toLong()).coerceAtMost(durationMs)
                if (positionMs >= durationMs) isPlaying = false
                continue
            }
            delay(250L)
        }
    }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = Color(0xFF141414)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(
                onClick = {
                    isPlaying = !isPlaying
                    exoPlayer?.let {
                        it.playbackParameters = PlaybackParameters(speed)
                        if (isPlaying) it.play() else it.pause()
                    }
                },
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(Color.White)
            ) {
                Icon(
                    imageVector = if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                    contentDescription = if (isPlaying) "Pause" else "Play",
                    tint = Color.Black
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Slider(
                    value = (positionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f),
                    onValueChange = { frac ->
                        positionMs = (frac * durationMs).toLong()
                        exoPlayer?.seekTo(positionMs)
                    },
                    colors = SliderDefaults.colors(
                        thumbColor = Color.White,
                        activeTrackColor = Color.White,
                        inactiveTrackColor = Color.White.copy(alpha = 0.25f)
                    )
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = Formatters.formatDurationMs(positionMs),
                        color = Color.White.copy(alpha = 0.7f),
                        style = MaterialTheme.typography.bodySmall
                    )
                    Text(
                        text = if (audioUrl.isNullOrBlank()) "DEMO • ${Formatters.formatDuration(totalDurationSec)}" else Formatters.formatDuration(totalDurationSec),
                        color = Color.White.copy(alpha = 0.7f),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
            TextButton(
                onClick = {
                    speed = when (speed) {
                        1f -> 1.5f
                        1.5f -> 2f
                        else -> 1f
                    }
                    exoPlayer?.playbackParameters = PlaybackParameters(speed)
                }
            ) {
                Text(
                    text = if (speed == 1f) "1x" else if (speed == 1.5f) "1.5x" else "2x",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp
                )
            }
        }
    }
}
