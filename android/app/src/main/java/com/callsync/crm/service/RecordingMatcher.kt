package com.callsync.crm.service

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import kotlinx.coroutines.delay
import java.security.MessageDigest
import kotlin.math.abs

data class MatchedRecording(
    val uri: Uri,
    val fileName: String,
    val sizeBytes: Long,
    val mimeType: String,
    val sha256: String
)

object RecordingMatcher {
    private val ALLOWED_EXTENSIONS = setOf("m4a", "amr", "mp3", "wav", "ogg")
    private val RETRY_DELAYS_MS = longArrayOf(2_000L, 5_000L, 10_000L)
    private const val MATCH_WINDOW_MS = 10_000L

    /**
     * Scans the persisted SAF directory (Samsung / Xiaomi / Oppo / OnePlus / Vivo)
     * with retry window (2s, 5s, 10s) to pair the newest audio file within ±10s of call end.
     */
    suspend fun findMatchingRecording(
        context: Context,
        folderUriString: String,
        callEndMs: Long
    ): MatchedRecording? {
        if (folderUriString.isBlank()) return null
        val treeUri = runCatching { Uri.parse(folderUriString) }.getOrNull() ?: return null

        for (waitMs in RETRY_DELAYS_MS) {
            delay(waitMs)
            val root = DocumentFile.fromTreeUri(context, treeUri) ?: return null
            val candidate = root.listFiles()
                .filter { file ->
                    file.isFile &&
                        file.length() > 0L &&
                        ALLOWED_EXTENSIONS.contains(file.name?.substringAfterLast('.', "")?.lowercase())
                }
                .filter { file ->
                    val mod = file.lastModified()
                    mod == 0L || abs(mod - callEndMs) <= MATCH_WINDOW_MS
                }
                .maxByOrNull { it.lastModified() }

            if (candidate != null) {
                val hash = computeSha256(context, candidate.uri)
                if (hash.isNotBlank()) {
                    return MatchedRecording(
                        uri = candidate.uri,
                        fileName = candidate.name ?: "call_recording.m4a",
                        sizeBytes = candidate.length(),
                        mimeType = candidate.type ?: "audio/mp4",
                        sha256 = hash
                    )
                }
            }
        }
        return null
    }

    fun computeSha256(context: Context, uri: Uri): String = try {
        val md = MessageDigest.getInstance("SHA-256")
        val buf = ByteArray(16 * 1024)
        context.contentResolver.openInputStream(uri)?.use { input ->
            while (true) {
                val read = input.read(buf)
                if (read == -1) break
                md.update(buf, 0, read)
            }
        }
        md.digest().joinToString("") { "%02x".format(it) }
    } catch (_: Exception) {
        ""
    }
}
