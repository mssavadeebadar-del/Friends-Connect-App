import AVFoundation
import LiveKit
import SwiftUI

/// Unified LiveKit Call Screen for iOS:
/// - enableVideo = false: Random Friends Connect & Customer Support (Audio-Only)
/// - enableVideo = true: Premium Celebrity 2-Way HD Video + Audio Call
struct RtcCallView: View {
    let title: String
    let subtitle: String
    let serverUrl: String
    let token: String
    let enableVideo: Bool
    let onEndCall: () -> Void

    @State private var room = Room()
    @State private var micMuted = false
    @State private var cameraOff = false
    @State private var remoteVideoTrack: VideoTrack?
    @State private var localVideoTrack: VideoTrack?

    var body: some View {
        ZStack {
            Color(red: 0.04, green: 0.05, blue: 0.08).ignoresSafeArea()

            if enableVideo {
                if let remote = remoteVideoTrack {
                    SwiftUIVideoView(remote, layoutMode: .fill)
                        .ignoresSafeArea()
                } else {
                    Text("Connecting Video Stream...")
                        .foregroundColor(.white)
                }

                if let local = localVideoTrack {
                    VStack {
                        Spacer()
                        HStack {
                            Spacer()
                            SwiftUIVideoView(local, layoutMode: .fill)
                                .frame(width: 110, height: 150)
                                .cornerRadius(14)
                                .overlay(
                                    RoundedRectangle(cornerRadius: 14)
                                        .stroke(Color.white.opacity(0.3), lineWidth: 1)
                                )
                                .padding(.trailing, 16)
                                .padding(.bottom, 100)
                        }
                    }
                }
            } else {
                VStack(spacing: 16) {
                    Image(systemName: "mic.circle.fill")
                        .resizable()
                        .frame(width: 84, height: 84)
                        .foregroundColor(.indigo)
                    Text(title)
                        .font(.title2.bold())
                        .foregroundColor(.white)
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundColor(.gray)
                }
            }

            VStack {
                HStack {
                    VStack(alignment: .leading) {
                        Text(title).font(.headline).foregroundColor(.white)
                        Text(enableVideo ? "HD Video + Audio Call" : "Audio-Only Call")
                            .font(.caption)
                            .foregroundColor(.indigo)
                    }
                    Spacer()
                }
                .padding()

                Spacer()

                HStack(spacing: 20) {
                    Button {
                        Task {
                            micMuted.toggle()
                            try? await room.localParticipant.setMicrophone(enabled: !micMuted)
                        }
                    } label: {
                        Image(systemName: micMuted ? "mic.slash.fill" : "mic.fill")
                            .frame(width: 54, height: 54)
                            .background(Color.gray.opacity(0.3))
                            .clipShape(Circle())
                            .foregroundColor(.white)
                    }

                    if enableVideo {
                        Button {
                            Task {
                                cameraOff.toggle()
                                try? await room.localParticipant.setCamera(enabled: !cameraOff)
                            }
                        } label: {
                            Image(systemName: cameraOff ? "video.slash.fill" : "video.fill")
                                .frame(width: 54, height: 54)
                                .background(Color.gray.opacity(0.3))
                                .clipShape(Circle())
                                .foregroundColor(.white)
                        }
                    }

                    Button {
                        Task {
                            await room.disconnect()
                            onEndCall()
                        }
                    } label: {
                        Image(systemName: "phone.down.fill")
                            .frame(width: 54, height: 54)
                            .background(Color.red)
                            .clipShape(Circle())
                            .foregroundColor(.white)
                    }
                }
                .padding(.bottom, 32)
            }
        }
        .task {
            try? AVAudioSession.sharedInstance().setCategory(.playAndRecord, mode: .voiceChat)
            try? AVAudioSession.sharedInstance().setActive(true)
            try? await room.connect(url: serverUrl, token: token)
            try? await room.localParticipant.setMicrophone(enabled: true)
            if enableVideo {
                try? await room.localParticipant.setCamera(enabled: true)
                localVideoTrack = room.localParticipant.firstCameraVideoTrack
            }

            while !Task.isCancelled {
                remoteVideoTrack = room.remoteParticipants.values.first?.firstCameraVideoTrack
                try? await Task.sleep(nanoseconds: 500_000_000)
            }
        }
    }
}
