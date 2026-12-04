package com.newfriends.app.network

import com.newfriends.app.BuildConfig
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*

interface ApiService {
    @POST("auth/otp/send")
    suspend fun sendOtp(@Body body: SendOtpRequest): SendOtpResponse

    @POST("auth/otp/verify")
    suspend fun verifyOtp(@Body body: VerifyOtpRequest): AuthResponse

    @GET("auth/me")
    suspend fun me(): UserDto

    @GET("events")
    suspend fun getEvents(
        @Query("lat") lat: Double? = null,
        @Query("lng") lng: Double? = null,
        @Query("radiusKm") radiusKm: Int = 100
    ): EventsResponse

    @POST("events")
    suspend fun createEvent(@Body body: CreateEventRequest): Map<String, Any>

    @POST("events/{id}/book")
    suspend fun bookTicket(@Path("id") eventId: String, @Body body: BookTicketRequest): BookTicketResponse

    @GET("celebrities")
    suspend fun getCelebrities(): CelebritiesResponse

    @POST("celebrities/{id}/call")
    suspend fun callCelebrity(
        @Path("id") celebrityId: String,
        @Body body: CelebrityCallRequest
    ): CelebrityCallResponse

    @POST("subscriptions/checkout")
    suspend fun upgradePremium(@Body body: CheckoutRequest = CheckoutRequest()): Map<String, Any>

    @GET("support/tickets")
    suspend fun getSupportTickets(): SupportTicketsResponse

    @POST("support/tickets")
    suspend fun createSupportTicket(@Body body: SupportTicketRequest): Map<String, Any>

    @GET("support/tickets/{id}/messages")
    suspend fun getSupportMessages(@Path("id") ticketId: String): SupportMessagesResponse

    @POST("support/tickets/{id}/messages")
    suspend fun sendSupportMessage(
        @Path("id") ticketId: String,
        @Body body: SupportMessageRequest
    ): Map<String, Any>

    @POST("support/tickets/{id}/audio-call")
    suspend fun startSupportAudioCall(@Path("id") ticketId: String): SupportAudioCallResponse

    @POST("calls/{sessionId}/end")
    suspend fun endCall(@Path("sessionId") sessionId: String): Map<String, Any>
}

object ApiClient {
    @Volatile
    var authToken: String? = null

    val service: ApiService by lazy {
        val logging = HttpLoggingInterceptor().apply { level = HttpLoggingInterceptor.Level.BASIC }
        val client = OkHttpClient.Builder()
            .addInterceptor { chain ->
                val reqBuilder = chain.request().newBuilder()
                authToken?.let { reqBuilder.addHeader("Authorization", "Bearer $it") }
                chain.proceed(reqBuilder.build())
            }
            .addInterceptor(logging)
            .build()

        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(ApiService::class.java)
    }
}
