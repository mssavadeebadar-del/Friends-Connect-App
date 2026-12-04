'use client';

import { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, RemoteTrack, LocalTrackPublication } from 'livekit-client';
import { Mic, MicOff, PhoneOff, Video, VideoOff, ShieldAlert } from 'lucide-react';

interface RtcCallModalProps {
  title: string;
  subtitle: string;
  serverUrl: string;
  token: string;
  enableVideo: boolean;
  onEndCall: () => void;
  onReport?: () => void;
}

/**
 * Shared LiveKit RTC modal:
 * - enableVideo=false: Random Friends & Customer Care Audio-Only calls
 * - enableVideo=true: Premium Celebrity 2-Way HD Video + Audio calls
 */
export function RtcCallModal({
  title,
  subtitle,
  serverUrl,
  token,
  enableVideo,
  onEndCall,
  onReport,
}: RtcCallModalProps) {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    const handleTrackSubscribed = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Video && remoteVideoRef.current) {
        track.attach(remoteVideoRef.current);
      } else if (track.kind === Track.Kind.Audio && remoteAudioRef.current) {
        track.attach(remoteAudioRef.current);
      }
    };

    const handleLocalPublished = (pub: LocalTrackPublication) => {
      if (pub.track?.kind === Track.Kind.Video && localVideoRef.current) {
        pub.track.attach(localVideoRef.current);
      }
    };

    room.on(RoomEvent.TrackSubscribed, handleTrackSubscribed);
    room.on(RoomEvent.LocalTrackPublished, handleLocalPublished);

    (async () => {
      try {
        await room.connect(serverUrl, token);
        await room.localParticipant.setMicrophoneEnabled(true);
        if (enableVideo) {
          await room.localParticipant.setCameraEnabled(true);
        }
        setStatus('connected');
      } catch {
        setStatus('error');
      }
    })();

    return () => {
      room.disconnect();
    };
  }, [serverUrl, token, enableVideo]);

  const toggleMic = async () => {
    if (!roomRef.current) return;
    const next = !micMuted;
    await roomRef.current.localParticipant.setMicrophoneEnabled(!next);
    setMicMuted(next);
  };

  const toggleCamera = async () => {
    if (!roomRef.current || !enableVideo) return;
    const next = !cameraOff;
    await roomRef.current.localParticipant.setCameraEnabled(!next);
    setCameraOff(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-white">{title}</h3>
            <p className="text-xs text-slate-400">
              {subtitle} • {status === 'connected' ? 'Live' : status}
            </p>
          </div>
          <span className="rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium text-indigo-300">
            {enableVideo ? 'Video + Audio Call' : 'Audio-Only Call'}
          </span>
        </div>

        <div className="relative flex min-h-[320px] items-center justify-center bg-slate-950">
          <audio ref={remoteAudioRef} autoPlay />
          {enableVideo ? (
            <>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="h-full max-h-[420px] w-full object-cover"
              />
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="absolute bottom-4 right-4 h-32 w-24 rounded-xl border border-slate-600 bg-slate-800 object-cover shadow-lg"
              />
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 py-12">
              <div className="flex h-24 w-24 animate-pulse items-center justify-center rounded-full bg-indigo-600/30 text-3xl font-bold text-indigo-300">
                🎙️
              </div>
              <p className="text-sm text-slate-300">Encrypted Voice Channel Active</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-4 border-t border-slate-800 bg-slate-900 px-6 py-4">
          <button
            onClick={toggleMic}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-white hover:bg-slate-700"
            title={micMuted ? 'Unmute Mic' : 'Mute Mic'}
          >
            {micMuted ? <MicOff className="h-5 w-5 text-rose-400" /> : <Mic className="h-5 w-5" />}
          </button>

          {enableVideo && (
            <button
              onClick={toggleCamera}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-white hover:bg-slate-700"
              title={cameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
            >
              {cameraOff ? (
                <VideoOff className="h-5 w-5 text-rose-400" />
              ) : (
                <Video className="h-5 w-5" />
              )}
            </button>
          )}

          {onReport && (
            <button
              onClick={onReport}
              className="flex h-12 items-center gap-1.5 rounded-full bg-amber-600/20 px-4 text-xs font-medium text-amber-300 hover:bg-amber-600/30"
            >
              <ShieldAlert className="h-4 w-4" />
              Report
            </button>
          )}

          <button
            onClick={onEndCall}
            className="flex h-12 items-center gap-2 rounded-full bg-rose-600 px-6 text-sm font-semibold text-white hover:bg-rose-500"
          >
            <PhoneOff className="h-4 w-4" />
            End Call
          </button>
        </div>
      </div>
    </div>
  );
}
