package com.newfriends.app.ui

import android.Manifest
import android.annotation.SuppressLint
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.google.android.gms.location.LocationServices
import com.newfriends.app.BuildConfig
import com.newfriends.app.network.*
import com.newfriends.app.rtc.RtcCallScreen
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.launch
import org.json.JSONObject

data class ActiveRtcCall(
    val sessionId: String?,
    val title: String,
    val subtitle: String,
    val serverUrl: String,
    val token: String,
    val enableVideo: Boolean
)

@Composable
fun OtpLoginScreen(onAuthenticated: (UserDto) -> Unit) {
    val scope = rememberCoroutineScope()
    var phone by remember { mutableStateOf("+91") }
    var otp by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("NORMAL_USER") }
    var otpSent by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text("New Friends App", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(8.dp))
        Text("Random Audio Friends, Nearby Events & Celebrity Video Calls")
        Spacer(Modifier.height(20.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("NORMAL_USER", "ORGANIZATION", "CELEBRITY").forEach { item ->
                FilterChip(
                    selected = role == item,
                    onClick = { role = item },
                    label = { Text(item.replace("_", " ")) }
                )
            }
        }
        Spacer(Modifier.height(12.dp))

        OutlinedTextField(
            value = phone,
            onValueChange = { phone = it },
            label = { Text("Mobile Number") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = displayName,
            onValueChange = { displayName = it },
            label = { Text("Display Name") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))

        if (!otpSent) {
            Button(
                onClick = {
                    scope.launch {
                        runCatching { ApiClient.service.sendOtp(SendOtpRequest(phone)) }
                            .onSuccess {
                                otpSent = true
                                status = "OTP sent ${it.devOtpHint?.let { h -> "(Dev: $h)" } ?: ""}"
                            }
                            .onFailure { status = it.message ?: "Failed to send OTP" }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Send OTP")
            }
        } else {
            OutlinedTextField(
                value = otp,
                onValueChange = { otp = it },
                label = { Text("6-Digit OTP") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(12.dp))
            Button(
                onClick = {
                    scope.launch {
                        runCatching {
                            ApiClient.service.verifyOtp(
                                VerifyOtpRequest(phone, otp, role, displayName.ifBlank { null })
                            )
                        }.onSuccess { res ->
                            ApiClient.authToken = res.accessToken
                            onAuthenticated(res.user)
                        }.onFailure { status = it.message ?: "Verification failed" }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Verify & Continue")
            }
        }

        if (status.isNotBlank()) {
            Spacer(Modifier.height(12.dp))
            Text(status, color = MaterialTheme.colorScheme.primary)
        }
    }
}

@SuppressLint("MissingPermission")
@Composable
fun MainAppScreen(user: UserDto, onLogout: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var tabIndex by remember { mutableStateOf(0) }
    var activeCall by remember { mutableStateOf<ActiveRtcCall?>(null) }
    var waitingRandom by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf("") }
    var events by remember { mutableStateOf<List<EventDto>>(emptyList()) }
    var celebrities by remember { mutableStateOf<List<CelebrityDto>>(emptyList()) }
    var isPremium by remember { mutableStateOf(user.isPremium) }
    var socket by remember { mutableStateOf<Socket?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {}

    LaunchedEffect(Unit) {
        permissionLauncher.launch(
            arrayOf(
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.CAMERA,
                Manifest.permission.ACCESS_FINE_LOCATION
            )
        )

        val fusedLocation = LocationServices.getFusedLocationProviderClient(context)
        fusedLocation.lastLocation.addOnSuccessListener { loc ->
            scope.launch {
                runCatching {
                    ApiClient.service.getEvents(loc?.latitude, loc?.longitude)
                }.onSuccess { events = it.events }
            }
        }

        runCatching { ApiClient.service.getCelebrities() }
            .onSuccess { celebrities = it.celebrities }

        val opts = IO.Options().apply { auth = mapOf("token" to (ApiClient.authToken ?: "")) }
        val s = IO.socket(BuildConfig.SOCKET_URL, opts)
        s.on("random:waiting") { waitingRandom = true }
        s.on("random:matched") { args ->
            waitingRandom = false
            val data = args[0] as JSONObject
            val rtc = data.getJSONObject("rtc")
            val peer = data.getJSONObject("peer")
            activeCall = ActiveRtcCall(
                sessionId = data.getString("sessionId"),
                title = "Random Friend: ${peer.getString("displayName")}",
                subtitle = "Audio-Only Call",
                serverUrl = rtc.getString("serverUrl"),
                token = rtc.getString("token"),
                enableVideo = false
            )
        }
        s.connect()
        socket = s
    }

    DisposableEffect(Unit) {
        onDispose { socket?.disconnect() }
    }

    if (activeCall != null) {
        val call = activeCall!!
        RtcCallScreen(
            title = call.title,
            subtitle = call.subtitle,
            serverUrl = call.serverUrl,
            token = call.token,
            enableVideo = call.enableVideo,
            onEndCall = {
                scope.launch {
                    call.sessionId?.let { runCatching { ApiClient.service.endCall(it) } }
                    activeCall = null
                }
            }
        )
        return
    }

    Scaffold(
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(user.displayName, style = MaterialTheme.typography.titleMedium)
                    Text(
                        if (isPremium) "${user.role} • Premium" else user.role,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
                TextButton(onClick = onLogout) { Text("Logout") }
            }
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = tabIndex == 0,
                    onClick = { tabIndex = 0 },
                    icon = { Text("Friends") },
                    label = { Text("Audio") }
                )
                NavigationBarItem(
                    selected = tabIndex == 1,
                    onClick = { tabIndex = 1 },
                    icon = { Text("Events") },
                    label = { Text("Nearby") }
                )
                NavigationBarItem(
                    selected = tabIndex == 2,
                    onClick = { tabIndex = 2 },
                    icon = { Text("Celebs") },
                    label = { Text("Video/Audio") }
                )
                NavigationBarItem(
                    selected = tabIndex == 3,
                    onClick = { tabIndex = 3 },
                    icon = { Text("Care") },
                    label = { Text("Support") }
                )
            }
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).padding(16.dp)) {
            if (statusMessage.isNotBlank()) {
                Text(statusMessage, color = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.height(8.dp))
            }

            when (tabIndex) {
                0 -> {
                    Text("Random Friends Connect (Audio Only)", style = MaterialTheme.typography.titleLarge)
                    Spacer(Modifier.height(12.dp))
                    Button(
                        onClick = {
                            if (waitingRandom) {
                                socket?.emit("random:leave")
                                waitingRandom = false
                            } else {
                                socket?.emit("random:join")
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (waitingRandom) "Waiting for Online Friend... (Cancel)" else "Connect Random Friend")
                    }
                }
                1 -> {
                    Text("Location-Based Events", style = MaterialTheme.typography.titleLarge)
                    Spacer(Modifier.height(8.dp))
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(events) { ev ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Text(ev.title, style = MaterialTheme.typography.titleMedium)
                                    Text("${ev.venueName}, ${ev.city}")
                                    ev.ticketTiers.firstOrNull()?.let { tier ->
                                        Spacer(Modifier.height(8.dp))
                                        Button(onClick = {
                                            scope.launch {
                                                runCatching {
                                                    ApiClient.service.bookTicket(ev.id, BookTicketRequest(tier.id, 1))
                                                }.onSuccess {
                                                    statusMessage = "Ticket booked! QR: ${it.booking.qrCodeToken}"
                                                }.onFailure { statusMessage = it.message ?: "Booking failed" }
                                            }
                                        }) {
                                            Text("Book ${tier.name} (₹${tier.priceInPaise / 100})")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                2 -> {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Celebrities", style = MaterialTheme.typography.titleLarge)
                        if (!isPremium) {
                            Button(onClick = {
                                scope.launch {
                                    runCatching { ApiClient.service.upgradePremium() }
                                        .onSuccess {
                                            isPremium = true
                                            statusMessage = "Premium unlocked for Celebrity Audio & Video calls!"
                                        }
                                }
                            }) { Text("Go Premium") }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(celebrities) { celeb ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Text("${celeb.stageName} (${celeb.availability})", style = MaterialTheme.typography.titleMedium)
                                    Text(celeb.bio)
                                    celeb.media.firstOrNull { it.mediaType == "PHOTO" }?.let { photo ->
                                        Spacer(Modifier.height(8.dp))
                                        AsyncImage(
                                            model = photo.mediaUrl,
                                            contentDescription = celeb.stageName,
                                            modifier = Modifier.fillMaxWidth().height(160.dp)
                                        )
                                    }
                                    Spacer(Modifier.height(8.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedButton(onClick = {
                                            scope.launch {
                                                runCatching {
                                                    ApiClient.service.callCelebrity(celeb.id, CelebrityCallRequest("AUDIO"))
                                                }.onSuccess { res ->
                                                    activeCall = ActiveRtcCall(
                                                        res.session.id,
                                                        celeb.stageName,
                                                        "Celebrity Audio Call",
                                                        res.rtc.serverUrl,
                                                        res.rtc.token,
                                                        enableVideo = false
                                                    )
                                                }.onFailure { statusMessage = it.message ?: "Requires Premium" }
                                            }
                                        }) { Text("Audio Call") }

                                        Button(onClick = {
                                            scope.launch {
                                                runCatching {
                                                    ApiClient.service.callCelebrity(celeb.id, CelebrityCallRequest("VIDEO"))
                                                }.onSuccess { res ->
                                                    activeCall = ActiveRtcCall(
                                                        res.session.id,
                                                        celeb.stageName,
                                                        "Celebrity HD Video Call",
                                                        res.rtc.serverUrl,
                                                        res.rtc.token,
                                                        enableVideo = true
                                                    )
                                                }.onFailure { statusMessage = it.message ?: "Requires Premium" }
                                            }
                                        }) { Text("Video Call") }
                                    }
                                }
                            }
                        }
                    }
                }
                3 -> {
                    SupportTab(onStartAudioCall = { room ->
                        activeCall = ActiveRtcCall(
                            null,
                            "Customer Care",
                            "Audio-Only Support",
                            room.serverUrl,
                            room.token,
                            enableVideo = false
                        )
                    })
                }
            }
        }
    }
}

@Composable
fun SupportTab(onStartAudioCall: (RtcTokenDto) -> Unit) {
    val scope = rememberCoroutineScope()
    var subject by remember { mutableStateOf("") }
    var text by remember { mutableStateOf("") }
    var tickets by remember { mutableStateOf<List<SupportTicketDto>>(emptyList()) }
    var messages by remember { mutableStateOf<List<SupportMessageDto>>(emptyList()) }

    LaunchedEffect(Unit) {
        runCatching { ApiClient.service.getSupportTickets() }
            .onSuccess {
                tickets = it.tickets
                it.tickets.firstOrNull()?.let { t ->
                    messages = ApiClient.service.getSupportMessages(t.id).messages
                }
            }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Customer Care (Text Chat & Audio Call)", style = MaterialTheme.typography.titleLarge)
        tickets.firstOrNull()?.let { activeTicket ->
            Button(onClick = {
                scope.launch {
                    val res = ApiClient.service.startSupportAudioCall(activeTicket.id)
                    onStartAudioCall(res.rtc)
                }
            }) { Text("Call Customer Care (Audio)") }

            LazyColumn(modifier = Modifier.height(220.dp)) {
                items(messages) { msg -> Text("• ${msg.body}") }
            }
            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                label = { Text("Message") },
                modifier = Modifier.fillMaxWidth()
            )
            Button(onClick = {
                scope.launch {
                    ApiClient.service.sendSupportMessage(activeTicket.id, SupportMessageRequest(text))
                    text = ""
                    messages = ApiClient.service.getSupportMessages(activeTicket.id).messages
                }
            }) { Text("Send Message") }
        } ?: Column {
            OutlinedTextField(value = subject, onValueChange = { subject = it }, label = { Text("Topic") })
            OutlinedTextField(value = text, onValueChange = { text = it }, label = { Text("Message") })
            Button(onClick = {
                scope.launch {
                    ApiClient.service.createSupportTicket(SupportTicketRequest(subject, text))
                    tickets = ApiClient.service.getSupportTickets().tickets
                }
            }) { Text("Start Support Chat") }
        }
    }
}
