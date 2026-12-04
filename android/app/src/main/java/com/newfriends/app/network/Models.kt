package com.newfriends.app.network

data class SendOtpRequest(val phone: String)
data class SendOtpResponse(val sent: Boolean, val devOtpHint: String?)

data class VerifyOtpRequest(
    val phone: String,
    val otp: String,
    val role: String,
    val displayName: String? = null,
    val city: String? = null
)

data class UserDto(
    val id: String,
    val phone: String?,
    val displayName: String,
    val role: String,
    val status: String,
    val verificationStatus: String,
    val isPremium: Boolean,
    val city: String?
)

data class AuthResponse(
    val accessToken: String,
    val refreshToken: String,
    val user: UserDto
)

data class TicketTierDto(
    val id: String,
    val name: String,
    val priceInPaise: Int,
    val availableSeats: Int
)

data class EventDto(
    val id: String,
    val title: String,
    val category: String,
    val venueName: String,
    val city: String,
    val distanceKm: Double?,
    val ticketTiers: List<TicketTierDto>
)

data class EventsResponse(val events: List<EventDto>)

data class BookTicketRequest(val tierId: String, val quantity: Int = 1)
data class BookingDto(val id: String, val qrCodeToken: String)
data class BookTicketResponse(val booking: BookingDto)

data class CelebrityMediaDto(
    val id: String,
    val mediaType: String,
    val mediaUrl: String,
    val caption: String?
)

data class CelebrityDto(
    val id: String,
    val stageName: String,
    val category: String,
    val bio: String,
    val availability: String,
    val acceptsAudioCalls: Boolean,
    val acceptsVideoCalls: Boolean,
    val media: List<CelebrityMediaDto>
)

data class CelebritiesResponse(val celebrities: List<CelebrityDto>)

data class CelebrityCallRequest(val mode: String) // "AUDIO" or "VIDEO"
data class RtcTokenDto(val token: String, val serverUrl: String)
data class CallSessionDto(val id: String, val callType: String, val rtcRoomId: String)
data class CelebrityCallResponse(val session: CallSessionDto, val rtc: RtcTokenDto)

data class CheckoutRequest(val planCode: String = "PREMIUM_MONTHLY", val provider: String = "GOOGLE_PLAY")

data class SupportTicketRequest(val subject: String, val initialMessage: String)
data class SupportMessageRequest(val body: String)
data class SupportTicketDto(val id: String, val subject: String, val status: String)
data class SupportTicketsResponse(val tickets: List<SupportTicketDto>)
data class SupportMessageDto(val id: String, val body: String)
data class SupportMessagesResponse(val messages: List<SupportMessageDto>)
data class SupportAudioCallResponse(val roomId: String, val rtc: RtcTokenDto)

data class CreateEventRequest(
    val title: String,
    val description: String,
    val category: String,
    val venueName: String,
    val address: String,
    val city: String,
    val latitude: Double,
    val longitude: Double,
    val startTime: String,
    val endTime: String,
    val ticketTiers: List<Map<String, Any>>
)
