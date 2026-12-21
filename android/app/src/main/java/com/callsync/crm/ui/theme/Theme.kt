package com.callsync.crm.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object CallSyncColors {
    val White = Color(0xFFFFFFFF)
    val Black = Color(0xFF000000)
    val SoftGray = Color(0xFFF6F6F6)
    val HairlineLight = Color(0xFFEBEBEB)
    val MutedLight = Color(0xFF5E5E5E)

    val DarkBg = Color(0xFF0A0A0A)
    val DarkSurface = Color(0xFF141414)
    val HairlineDark = Color(0xFF262626)
    val MutedDark = Color(0xFF9E9E9E)

    val Emerald = Color(0xFF05944F)
    val EmeraldBgLight = Color(0xFFEAF6F0)
    val EmeraldBgDark = Color(0xFF0C261A)

    val Amber = Color(0xFFF59E0B)
    val AmberInkLight = Color(0xFFB46906)
    val AmberBgLight = Color(0xFFFEF5E7)
    val AmberBgDark = Color(0xFF2A1D06)

    val Crimson = Color(0xFFE11900)
    val CrimsonBgLight = Color(0xFFFDECEB)
    val CrimsonBgDark = Color(0xFF2C0D09)
}

private val LightScheme = lightColorScheme(
    primary = CallSyncColors.Black,
    onPrimary = CallSyncColors.White,
    background = CallSyncColors.White,
    onBackground = CallSyncColors.Black,
    surface = CallSyncColors.SoftGray,
    onSurface = CallSyncColors.Black,
    surfaceVariant = CallSyncColors.SoftGray,
    onSurfaceVariant = CallSyncColors.MutedLight,
    outline = CallSyncColors.HairlineLight,
    error = CallSyncColors.Crimson
)

private val DarkScheme = darkColorScheme(
    primary = CallSyncColors.White,
    onPrimary = CallSyncColors.Black,
    background = CallSyncColors.DarkBg,
    onBackground = CallSyncColors.White,
    surface = CallSyncColors.DarkSurface,
    onSurface = CallSyncColors.White,
    surfaceVariant = CallSyncColors.DarkSurface,
    onSurfaceVariant = CallSyncColors.MutedDark,
    outline = CallSyncColors.HairlineDark,
    error = Color(0xFFFF6B57)
)

private val CallSyncTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        letterSpacing = (-0.5).sp
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        letterSpacing = (-0.3).sp
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        fontFeatureSettings = "tnum"
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        letterSpacing = 0.4.sp
    )
)

@Composable
fun CallSyncTheme(
    darkTheme: Boolean = false,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkScheme else LightScheme,
        typography = CallSyncTypography,
        content = content
    )
}
