package com.callsync.crm.data.remote

import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface CallSyncApi {

    @POST("api/v1/auth/login")
    suspend fun login(@Body body: LoginRequest): Response<LoginResponse>

    @POST("api/v1/devices/register")
    suspend fun registerDevice(@Body body: RegisterDeviceRequest): Response<RegisterDeviceResponse>

    @POST("api/v1/devices/heartbeat")
    suspend fun sendHeartbeat(@Body body: HeartbeatRequest): Response<HeartbeatResponse>

    @GET("api/v1/devices")
    suspend fun getDevices(): Response<DevicesResponse>

    @POST("api/v1/devices/{id}/revoke")
    suspend fun revokeDevice(@Path("id") deviceId: String): Response<GenericOkResponse>

    @Multipart
    @POST("api/v1/calls/upload")
    suspend fun uploadCall(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Part file: MultipartBody.Part?,
        @Part("phone_number") phoneNumber: RequestBody,
        @Part("direction") direction: RequestBody,
        @Part("duration_sec") durationSec: RequestBody,
        @Part("sim_slot") simSlot: RequestBody,
        @Part("timestamp") timestamp: RequestBody,
        @Part("recording_consent") recordingConsent: RequestBody
    ): Response<UploadCallResponse>

    @POST("api/v1/calls/{id}/process")
    suspend fun processCall(@Path("id") callId: String): Response<GenericOkResponse>

    @GET("api/v1/calls")
    suspend fun getCalls(
        @Query("filter") filter: String = "all",
        @Query("q") query: String? = null
    ): Response<CallsFeedResponse>

    @PATCH("api/v1/calls/{id}/approve")
    suspend fun approveCall(
        @Path("id") callId: String,
        @Body body: ApproveCallRequest
    ): Response<GenericOkResponse>

    @PATCH("api/v1/calls/{id}/ignore")
    suspend fun ignoreCall(@Path("id") callId: String): Response<GenericOkResponse>

    @GET("api/v1/leads")
    suspend fun getLeads(@Query("q") query: String? = null): Response<LeadsResponse>

    @GET("api/v1/quotes")
    suspend fun getQuotes(@Query("status") status: String = "ALL"): Response<QuotesResponse>

    @PATCH("api/v1/quotes/{id}")
    suspend fun updateQuoteStatus(
        @Path("id") quoteId: String,
        @Body body: UpdateQuoteStatusRequest
    ): Response<GenericOkResponse>

    @GET("api/v1/tasks")
    suspend fun getTasks(@Query("filter") filter: String = "all"): Response<TasksResponse>

    @PATCH("api/v1/tasks/{id}")
    suspend fun toggleTask(
        @Path("id") taskId: String,
        @Body body: ToggleTaskRequest
    ): Response<GenericOkResponse>

    @GET("api/v1/analytics")
    suspend fun getAnalytics(@Query("range") range: String = "all"): Response<AnalyticsResponse>
}
