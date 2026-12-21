package com.callsync.crm.data.remote

import com.callsync.crm.data.local.SecurePreferences
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Dynamically rewrites base host from SecurePreferences so reps can change
 * Server Endpoint URL in Settings without rebuilding the app, and attaches
 * device x-api-key or Bearer auth tokens.
 */
@Singleton
class AuthInterceptor @Inject constructor(
    private val prefs: SecurePreferences
) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        var request = chain.request()
        val configuredUrl = prefs.getServerUrl().toHttpUrlOrNull()

        if (configuredUrl != null) {
            val newUrl = request.url.newBuilder()
                .scheme(configuredUrl.scheme)
                .host(configuredUrl.host)
                .port(configuredUrl.port)
                .build()
            request = request.newBuilder().url(newUrl).build()
        }

        val builder = request.newBuilder()
            .header("Accept", "application/json")
            .header("X-Client-Platform", "android")

        val deviceToken = prefs.getDeviceToken()
        val authToken = prefs.getAuthToken()
        if (deviceToken.isNotBlank()) {
            builder.header("x-api-key", deviceToken)
        } else if (authToken.isNotBlank()) {
            builder.header("Authorization", "Bearer $authToken")
        }

        return chain.proceed(builder.build())
    }
}
