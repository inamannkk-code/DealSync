package com.callsync.crm.data.remote

import okhttp3.MediaType
import okhttp3.RequestBody
import okio.BufferedSink
import java.io.InputStream

/**
 * Streams audio bytes from an InputStream / ContentResolver URI while reporting
 * upload progress percentage (0..100) for the live Upload Queue UI.
 */
class ProgressRequestBody(
    private val contentType: MediaType?,
    private val totalBytes: Long,
    private val streamProvider: () -> InputStream,
    private val onProgress: (Int) -> Unit
) : RequestBody() {

    override fun contentType(): MediaType? = contentType

    override fun contentLength(): Long = if (totalBytes > 0) totalBytes else -1L

    override fun writeTo(sink: BufferedSink) {
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        var uploaded = 0L
        var lastPct = -1

        streamProvider().use { input ->
            while (true) {
                val read = input.read(buffer)
                if (read == -1) break
                sink.write(buffer, 0, read)
                uploaded += read
                if (totalBytes > 0) {
                    val pct = ((uploaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                    if (pct != lastPct) {
                        lastPct = pct
                        onProgress(pct)
                    }
                }
            }
        }
        onProgress(100)
    }

    companion object {
        private const val DEFAULT_BUFFER_SIZE = 16 * 1024
    }
}
