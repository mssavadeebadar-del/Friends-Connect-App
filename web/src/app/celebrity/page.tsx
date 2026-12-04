'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import { Video, Phone, ImagePlus, Trash2, LogOut } from 'lucide-react';
import { apiFetch, clearAuthSession, getStoredToken, SOCKET_URL } from '@/lib/api';
import { RtcCallModal } from '@/components/RtcCallModal';
import { SupportPanel } from '@/components/SupportPanel';

interface CelebMe {
  celebrityProfile: {
    id: string;
    stageName: string;
    category: string;
    bio: string;
    availability: 'ONLINE' | 'BUSY' | 'OFFLINE';
    acceptsAudioCalls: boolean;
    acceptsVideoCalls: boolean;
  };
}

interface MediaItem {
  id: string;
  mediaType: 'PHOTO' | 'VIDEO';
  mediaUrl: string;
  caption?: string;
}

export default function CelebrityPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<CelebMe['celebrityProfile'] | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaType, setMediaType] = useState<'PHOTO' | 'VIDEO'>('PHOTO');
  const [mediaUrl, setMediaUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [incoming, setIncoming] = useState<{
    sessionId: string;
    callerName: string;
    callType: 'CELEBRITY_AUDIO' | 'CELEBRITY_VIDEO';
  } | null>(null);
  const [activeCall, setActiveCall] = useState<{
    sessionId: string;
    serverUrl: string;
    token: string;
    enableVideo: boolean;
    callerName: string;
  } | null>(null);

  const load = async () => {
    const me = await apiFetch<CelebMe>('/auth/me');
    setProfile(me.celebrityProfile);
    if (me.celebrityProfile) {
      const detail = await apiFetch<{ celebrity: { media: MediaItem[] } }>(
        `/celebrities/${me.celebrityProfile.id}`,
      );
      setMedia(detail.celebrity.media);
    }
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      router.push('/');
      return;
    }
    load().catch(() => router.push('/'));

    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on('celebrity:incoming_call', (payload) => {
      setIncoming(payload);
    });
    return () => {
      socket.disconnect();
    };
  }, [router]);

  const updateSettings = async (patch: Partial<NonNullable<CelebMe['celebrityProfile']>>) => {
    const res = await apiFetch<{ profile: CelebMe['celebrityProfile'] }>('/celebrities/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    setProfile(res.profile);
  };

  const addMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaUrl.trim()) return;
    await apiFetch('/celebrities/media', {
      method: 'POST',
      body: JSON.stringify({ mediaType, mediaUrl, caption }),
    });
    setMediaUrl('');
    setCaption('');
    await load();
  };

  const deleteMedia = async (id: string) => {
    await apiFetch(`/celebrities/media/${id}`, { method: 'DELETE' });
    await load();
  };

  const respondIncoming = async (action: 'ACCEPT' | 'DECLINE') => {
    if (!incoming) return;
    const res = await apiFetch<{
      rtc?: { serverUrl: string; token: string };
    }>(`/celebrities/calls/${incoming.sessionId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (action === 'ACCEPT' && res.rtc) {
      setActiveCall({
        sessionId: incoming.sessionId,
        serverUrl: res.rtc.serverUrl,
        token: res.rtc.token,
        enableVideo: incoming.callType === 'CELEBRITY_VIDEO',
        callerName: incoming.callerName,
      });
    }
    setIncoming(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold">Celebrity Studio — {profile?.stageName}</h1>
          <p className="text-xs text-slate-400">
            Upload Photos &amp; Videos and receive Premium Audio &amp; HD Video Calls
          </p>
        </div>
        <div className="flex items-center gap-3">
          {profile && (
            <select
              value={profile.availability}
              onChange={(e) =>
                updateSettings({
                  availability: e.target.value as 'ONLINE' | 'BUSY' | 'OFFLINE',
                })
              }
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="ONLINE">ONLINE (Accepting Calls)</option>
              <option value="BUSY">BUSY</option>
              <option value="OFFLINE">OFFLINE</option>
            </select>
          )}
          <button
            onClick={() => {
              clearAuthSession();
              router.push('/');
            }}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </header>

      {incoming && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-500/50 bg-emerald-950/60 p-5">
          <div>
            <h3 className="font-bold text-white">
              Incoming {incoming.callType === 'CELEBRITY_VIDEO' ? 'HD Video Call' : 'Audio Call'} from{' '}
              {incoming.callerName}
            </h3>
            <p className="text-xs text-emerald-300">Premium verified fan call</p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => respondIncoming('DECLINE')}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold"
            >
              Decline
            </button>
            <button
              onClick={() => respondIncoming('ACCEPT')}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold"
            >
              {incoming.callType === 'CELEBRITY_VIDEO' ? (
                <Video className="h-4 w-4" />
              ) : (
                <Phone className="h-4 w-4" />
              )}
              Accept Call
            </button>
          </div>
        </div>
      )}

      {profile && (
        <div className="flex flex-wrap gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={profile.acceptsAudioCalls}
              onChange={(e) => updateSettings({ acceptsAudioCalls: e.target.checked })}
            />
            Accept Premium Audio Calls
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={profile.acceptsVideoCalls}
              onChange={(e) => updateSettings({ acceptsVideoCalls: e.target.checked })}
            />
            Accept Premium Video Calls
          </label>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={addMedia} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center gap-2 font-semibold">
            <ImagePlus className="h-5 w-5 text-indigo-400" /> Add Photo or Video
          </div>
          <select
            value={mediaType}
            onChange={(e) => setMediaType(e.target.value as 'PHOTO' | 'VIDEO')}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="PHOTO">Photo</option>
            <option value="VIDEO">Video</option>
          </select>
          <input
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            placeholder="Media URL (https://...)"
            required
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Caption"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-semibold">
            Upload to Gallery
          </button>
        </form>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {media.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              {m.mediaType === 'PHOTO' ? (
                <img src={m.mediaUrl} alt={m.caption ?? ''} className="h-44 w-full rounded-lg object-cover" />
              ) : (
                <video src={m.mediaUrl} controls className="h-44 w-full rounded-lg bg-black object-cover" />
              )}
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-slate-300">{m.caption ?? m.mediaType}</span>
                <button onClick={() => deleteMedia(m.id)} className="text-rose-400 hover:text-rose-300">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <SupportPanel />

      {activeCall && (
        <RtcCallModal
          title={`Fan Call: ${activeCall.callerName}`}
          subtitle={activeCall.enableVideo ? '2-Way Celebrity Video Call' : 'Celebrity Audio Call'}
          serverUrl={activeCall.serverUrl}
          token={activeCall.token}
          enableVideo={activeCall.enableVideo}
          onEndCall={async () => {
            await apiFetch(`/calls/${activeCall.sessionId}/end`, { method: 'POST' }).catch(() => {});
            setActiveCall(null);
          }}
        />
      )}
    </div>
  );
}
