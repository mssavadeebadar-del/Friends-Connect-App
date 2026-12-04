package com.newfriends.app.rtc

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import io.livekit.android.LiveKit
import io.livekit.android.compose.ui.VideoTrackView
import io.livekit.android.room.track.CameraPosition
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoTrack
import kotlinx.coroutines.launch

/**
 * Unified LiveKit Call Screen:
 * - enableVideo = false: Random Friends Connect & Customer Support (Audio-Only)
 * - enableVideo = true: Premium Celebrity 2-Way Video + Audio Call with camera flip & PiP preview
 */
@Composable
fun RtcCallScreen(
    title: String,
    subtitle: String,
    serverUrl: String,
    token: String,
    enableVideo: Boolean,
    onEndCall: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val room = remember { LiveKit.create(context) }
    var micMuted by remember { mutableStateOf(false) }
    var cameraOff by remember { mutableStateOf(false) }
    var frontCamera by remember { mutableStateOf(true) }
    var remoteVideoTrack by remember { mutableStateOf<VideoTrack?>(null) }
    var localVideoTrack by remember { mutableStateOf<VideoTrack?>(null) }

    LaunchedEffect(serverUrl, token, enableVideo) {
        room.connect(serverUrl, token)
        room.localParticipant.setMicrophoneEnabled(true)
        if (enableVideo) {
            room.localParticipant.setCameraEnabled(true)
            localVideoTrack = room.localParticipant
                .getTrackPublication(Track.Source.CAMERA)?.track as? VideoTrack
        }
        while (true) {
            val remote = room.remoteParticipants.values.firstOrNull()
                ?.getTrackPublication(Track.Source.CAMERA)?.track as? VideoTrack
            remoteVideoTrack = remote
            kotlinx.coroutines.delay(500)
        }
    }

    DisposableEffect(Unit) {
        onDispose { room.disconnect() }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF090B12))
    ) {
        if (enableVideo) {
            remoteVideoTrack?.let { track ->
                VideoTrackView(
                    room = room,
                    videoTrack = track,
                    modifier = Modifier.fillMaxSize()
                )
            } ?: Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("Connecting Video Stream...", color = Color.White)
            }

            localVideoTrack?.let { localTrack ->
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(end = 16.dp, bottom = 110.dp)
                        .size(width = 110.dp, height = 150.dp)
                        .clip(RoundedCornerShape(16.dp))
                ) {
                    VideoTrackView(
                        room = room,
                        videoTrack = localTrack,
                        modifier = Modifier.fillMaxSize()
                    )
                }
            }
        } else {
            Column(
                modifier = Modifier.align(Alignment.Center),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(
                    imageVector = Icons.Default.Mic,
                    contentDescription = "Audio Call",
                    tint = Color(0xFF818CF8),
                    modifier = Modifier.size(72.dp)
                )
                Spacer(Modifier.height(16.dp))
                Text(title, style = MaterialTheme.typography.headlineSmall, color = Color.White)
                Text(subtitle, color = Color(0xFF94A3B8))
            }
        }

        Column(
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(20.dp)
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = Color.White)
            Text(
                if (enableVideo) "HD Video + Audio Call" else "Audio-Only Call",
                color = Color(0xFFA5B4FC)
            )
        }

        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 32.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            IconButton(
                onClick = {
                    micMuted = !micMuted
                    scope.launch {
                        room.localParticipant.setMicrophoneEnabled(!micMuted)
                    }
                },
                modifier = Modifier
                    .size(56.dp)
                    .background(Color(0xFF1E293B), CircleShape)
            ) {
                Icon(
                    if (micMuted) Icons.Default.MicOff else Icons.Default.Mic,
                    contentDescription = "Mic",
                    tint = Color.White
                )
            }

            if (enableVideo) {
                IconButton(
                    onClick = {
                        cameraOff = !cameraOff
                        scope.launch {
                            room.localParticipant.setCameraEnabled(!cameraOff)
                        }
                    },
                    modifier = Modifier
                        .size(56.dp)
                        .background(Color(0xFF1E293B), CircleShape)
                ) {
                    Icon(
                        if (cameraOff) Icons.Default.VideocamOff else Icons.Default.Videocam,
                        contentDescription = "Camera",
                        tint = Color.White
                    )
                }

                IconButton(
                    onClick = {
                        frontCamera = !frontCamera
                        val track = localVideoTrack as? LocalVideoTrack
                        track?.switchCamera(
                            position = if (frontCamera) CameraPosition.FRONT else CameraPosition.BACK
                        )
                    },
                    modifier = Modifier
                        .size(56.dp)
                        .background(Color(0xFF1E293B), CircleShape)
                ) {
                    Icon(Icons.Default.Cameraswitch, contentDescription = "Switch Camera", tint = Color.White)
                }
            }

            IconButton(
                onClick = {
                    room.disconnect()
                    onEndCall()
                },
                modifier = Modifier
                    .size(56.dp)
                    .background(Color(0xFFE11D48), CircleShape)
            ) {
                Icon(Icons.Default.CallEnd, contentDescription = "End Call", tint = Color.White)
            }
        }
    }
}
