'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import {
  Phone,
  Video,
  MapPin,
  Ticket,
  Crown,
  LogOut,
  Loader2,
} from 'lucide-react';
import {
  apiFetch,
  AuthUser,
  clearAuthSession,
  getStoredToken,
  SOCKET_URL,
} from '@/lib/api';
import { RtcCallModal } from '@/components/RtcCallModal';
import { SupportPanel } from '@/components/SupportPanel';

interface EventItem {
  id: string;
  title: string;
  category: string;
  venueName: string;
  city: string;
  distanceKm?: number;
  startTime: string;
  ticketTiers: { id: string; name: string; priceInPaise: number; availableSeats: number }[];
}

interface CelebrityItem {
  id: string;
  stageName: string;
  category: string;
  bio: string;
  availability: string;
  acceptsAudioCalls: boolean;
  acceptsVideoCalls: boolean;
  media: { id: string; mediaType: 'PHOTO' | 'VIDEO'; mediaUrl: string; caption?: string }[];
}

export default function NormalUserDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [celebrities, setCelebrities] = useState<CelebrityItem[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [waitingFriend, setWaitingFriend] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [activeCall, setActiveCall] = useState<{
    sessionId: string;
    title: string;
    subtitle: string;
    serverUrl: string;
    token: string;
    enableVideo: boolean;
    peerId?: string;
  } | null>(null);
  const [message, setMessage] = useState('');

  const loadData = async (lat?: number, lng?: number) => {
    const me = await apiFetch<AuthUser>('/auth/me');
    setUser(me);

    const query = lat !== undefined && lng !== undefined ? `?lat=${lat}&lng=${lng}&radiusKm=100` : '';
    const [evRes, celRes] = await Promise.all([
      apiFetch<{ events: EventItem[] }>(`/events${query}`),
      apiFetch<{ celebrities: CelebrityItem[] }>('/celebrities'),
    ]);
    setEvents(evRes.events);
    setCelebrities(celRes.celebrities);
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      router.push('/');
      return;
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          loadData(pos.coords.latitude, pos.coords.longitude).catch(() => router.push('/'));
        },
        () => {
          loadData().catch(() => router.push('/'));
        },
      );
    } else {
      loadData().catch(() => router.push('/'));
    }

    const s = io(SOCKET_URL, { auth: { token } });
    s.on('random:waiting', () => setWaitingFriend(true));
    s.on('random:matched', (payload) => {
      setWaitingFriend(false);
      setActiveCall({
        sessionId: payload.sessionId,
        title: `Random Friend: ${payload.peer.displayName}`,
        subtitle: 'Audio-Only Call',
        serverUrl: payload.rtc.serverUrl,
        token: payload.rtc.token,
        enableVideo: false,
        peerId: payload.peer.userId,
      });
    });
    s.on('random:error', (payload) => {
      setWaitingFriend(false);
      setMessage(payload.error);
    });
    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, [router]);

  const toggleRandomConnect = () => {
    if (!socket) return;
    if (waitingFriend) {
      socket.emit('random:leave');
      setWaitingFriend(false);
    } else {
      socket.emit('random:join');
    }
  };

  const upgradePremium = async () => {
    try {
      await apiFetch('/subscriptions/checkout', {
        method: 'POST',
        body: JSON.stringify({ planCode: 'PREMIUM_MONTHLY', provider: 'RAZORPAY' }),
      });
      setMessage('Premium Plan Activated! Audio & Video calls to Celebrities unlocked.');
      await loadData(coords?.lat, coords?.lng);
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const callCelebrity = async (celeb: CelebrityItem, mode: 'AUDIO' | 'VIDEO') => {
    try {
      const res = await apiFetch<{
        session: { id: string };
        rtc: { serverUrl: string; token: string };
      }>(`/celebrities/${celeb.id}/call`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });

      setActiveCall({
        sessionId: res.session.id,
        title: `${celeb.stageName}`,
        subtitle: mode === 'VIDEO' ? 'Celebrity HD Video Call' : 'Celebrity Audio Call',
        serverUrl: res.rtc.serverUrl,
        token: res.rtc.token,
        enableVideo: mode === 'VIDEO',
      });
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const bookTicket = async (eventId: string, tierId: string) => {
    try {
      const res = await apiFetch<{ booking: { qrCodeToken: string } }>(`/events/${eventId}/book`, {
        method: 'POST',
        body: JSON.stringify({ tierId, quantity: 1 }),
      });
      setMessage(`Ticket booked! QR Code: ${res.booking.qrCodeToken}`);
      await loadData(coords?.lat, coords?.lng);
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const endActiveCall = async () => {
    if (!activeCall) return;
    await apiFetch(`/calls/${activeCall.sessionId}/end`, { method: 'POST' }).catch(() => {});
    setActiveCall(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold">Welcome, {user?.displayName ?? 'Friend'}</h1>
          <p className="text-xs text-slate-400">
            {user?.isPremium ? 'Premium Member (Celebrity Audio & Video Unlocked)' : 'Standard Account'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!user?.isPremium && (
            <button
              onClick={upgradePremium}
              className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <Crown className="h-4 w-4" />
              Upgrade to Premium
            </button>
          )}
          <button
            onClick={() => {
              clearAuthSession();
              router.push('/');
            }}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </header>

      {message && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3 text-sm text-indigo-200">
          {message}
        </div>
      )}

      {/* Random Friends Connect (Audio-Only) */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/80 to-slate-900 p-6">
        <div>
          <h2 className="text-xl font-bold">Random Friends Connect (Audio Call Only)</h2>
          <p className="text-sm text-slate-300">
            Tap Connect to enter the waiting queue and talk live over audio with an online friend.
          </p>
        </div>
        <button
          onClick={toggleRandomConnect}
          className={`flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white ${
            waitingFriend ? 'bg-amber-600 hover:bg-amber-500' : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          {waitingFriend ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
          {waitingFriend ? 'Waiting for Online Friend... (Cancel)' : 'Connect Random Friend'}
        </button>
      </section>

      {/* Celebrities Section (Photos, Videos, Premium Audio & Video Call) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Celebrities — Photos, Videos &amp; Live Calls</h2>
          <span className="text-xs text-amber-300">Audio &amp; Video Calls require Premium</span>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {celebrities.map((c) => (
            <div key={c.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-semibold">{c.stageName}</h3>
                  <p className="text-xs text-slate-400">
                    {c.category} • Status:{' '}
                    <span className={c.availability === 'ONLINE' ? 'text-emerald-400' : 'text-slate-400'}>
                      {c.availability}
                    </span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => callCelebrity(c, 'AUDIO')}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
                  >
                    <Phone className="h-3.5 w-3.5 text-emerald-400" /> Audio
                  </button>
                  <button
                    onClick={() => callCelebrity(c, 'VIDEO')}
                    className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold hover:bg-indigo-500"
                  >
                    <Video className="h-3.5 w-3.5" /> Video Call
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-300">{c.bio}</p>

              {c.media.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {c.media.slice(0, 2).map((m) =>
                    m.mediaType === 'PHOTO' ? (
                      <img
                        key={m.id}
                        src={m.mediaUrl}
                        alt={m.caption ?? c.stageName}
                        className="h-32 w-full rounded-lg object-cover"
                      />
                    ) : (
                      <video
                        key={m.id}
                        src={m.mediaUrl}
                        controls
                        className="h-32 w-full rounded-lg bg-black object-cover"
                      />
                    ),
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Location-Based Events */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-emerald-400" />
          <h2 className="text-xl font-bold">
            Nearby Events {coords ? `(${coords.lat.toFixed(2)}, ${coords.lng.toFixed(2)})` : ''}
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => (
            <div key={ev.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold">{ev.title}</h3>
                  <p className="text-xs text-slate-400">
                    {ev.venueName}, {ev.city}
                    {ev.distanceKm !== undefined ? ` • ${ev.distanceKm} km away` : ''}
                  </p>
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px]">{ev.category}</span>
              </div>
              <div className="mt-4 space-y-2">
                {ev.ticketTiers.map((tier) => (
                  <div
                    key={tier.id}
                    className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2 text-xs"
                  >
                    <span>
                      {tier.name} — ₹{(tier.priceInPaise / 100).toFixed(0)} ({tier.availableSeats} left)
                    </span>
                    <button
                      onClick={() => bookTicket(ev.id, tier.id)}
                      className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 font-semibold hover:bg-emerald-500"
                    >
                      <Ticket className="h-3.5 w-3.5" /> Book
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Customer Support (Chat & Audio Call) */}
      <SupportPanel />

      {activeCall && (
        <RtcCallModal
          title={activeCall.title}
          subtitle={activeCall.subtitle}
          serverUrl={activeCall.serverUrl}
          token={activeCall.token}
          enableVideo={activeCall.enableVideo}
          onEndCall={endActiveCall}
          onReport={
            activeCall.peerId
              ? async () => {
                  await apiFetch('/calls/report', {
                    method: 'POST',
                    body: JSON.stringify({
                      reportedUserId: activeCall.peerId,
                      callSessionId: activeCall.sessionId,
                      reason: 'Reported during random audio call',
                      alsoBlock: true,
                    }),
                  });
                  await endActiveCall();
                  setMessage('User reported and blocked.');
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
