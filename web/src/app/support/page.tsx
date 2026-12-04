'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Headphones, PhoneCall, Send, CheckCircle2, LogOut } from 'lucide-react';
import { apiFetch, clearAuthSession, getStoredToken } from '@/lib/api';
import { RtcCallModal } from '@/components/RtcCallModal';

interface Ticket {
  id: string;
  subject: string;
  status: string;
  creator: { displayName: string; role: string; phone?: string };
}

interface Message {
  id: string;
  body: string;
  sender: { displayName: string; role: string };
}

export default function CustomerSupportConsole() {
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState('');
  const [audioCall, setAudioCall] = useState<{ serverUrl: string; token: string } | null>(null);

  const loadTickets = async () => {
    const res = await apiFetch<{ tickets: Ticket[] }>('/support/tickets');
    setTickets(res.tickets);
    if (!selected && res.tickets[0]) {
      setSelected(res.tickets[0]);
    }
  };

  useEffect(() => {
    if (!getStoredToken()) {
      router.push('/');
      return;
    }
    loadTickets().catch(() => router.push('/'));
  }, [router]);

  useEffect(() => {
    if (!selected) return;
    apiFetch<{ messages: Message[] }>(`/support/tickets/${selected.id}/messages`).then((res) =>
      setMessages(res.messages),
    );
  }, [selected]);

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !reply.trim()) return;
    await apiFetch(`/support/tickets/${selected.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: reply }),
    });
    setReply('');
    const res = await apiFetch<{ messages: Message[] }>(`/support/tickets/${selected.id}/messages`);
    setMessages(res.messages);
  };

  const joinAudio = async () => {
    if (!selected) return;
    const res = await apiFetch<{ rtc: { serverUrl: string; token: string } }>(
      `/support/tickets/${selected.id}/audio-call`,
      { method: 'POST' },
    );
    setAudioCall(res.rtc);
  };

  const resolveTicket = async () => {
    if (!selected) return;
    await apiFetch(`/support/tickets/${selected.id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status: 'RESOLVED' }),
    });
    await loadTickets();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <header className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <Headphones className="h-6 w-6 text-sky-400" />
          <div>
            <h1 className="text-2xl font-bold">Customer Support Console</h1>
            <p className="text-xs text-slate-400">
              Text Chat &amp; Audio Call queue for Normal Users, Celebrities, and Organizations
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            clearAuthSession();
            router.push('/');
          }}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs"
        >
          <LogOut className="h-4 w-4" /> Logout
        </button>
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <h2 className="text-sm font-semibold text-slate-300">Support Queue</h2>
          {tickets.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelected(t)}
              className={`w-full rounded-xl p-3 text-left text-xs ${
                selected?.id === t.id ? 'bg-indigo-600/30 text-white' : 'bg-slate-950 text-slate-300'
              }`}
            >
              <div className="font-semibold">{t.subject}</div>
              <div className="text-[11px] text-slate-400">
                {t.creator.displayName} ({t.creator.role}) • {t.status}
              </div>
            </button>
          ))}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-5 md:col-span-2">
          {selected ? (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="font-semibold">{selected.subject}</h3>
                  <p className="text-xs text-slate-400">
                    From {selected.creator.displayName} ({selected.creator.role})
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={joinAudio}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold"
                  >
                    <PhoneCall className="h-4 w-4" /> Audio Call
                  </button>
                  <button
                    onClick={resolveTicket}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Resolve
                  </button>
                </div>
              </div>

              <div className="mb-4 max-h-80 space-y-2 overflow-y-auto rounded-xl bg-slate-950 p-4">
                {messages.map((m) => (
                  <div key={m.id} className="rounded-lg bg-slate-900 p-2.5 text-xs">
                    <span className="font-semibold text-sky-300">
                      {m.sender.displayName} ({m.sender.role}):{' '}
                    </span>
                    <span>{m.body}</span>
                  </div>
                ))}
              </div>

              <form onSubmit={sendReply} className="flex gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write response..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
                <button className="flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold">
                  <Send className="h-4 w-4" /> Send
                </button>
              </form>
            </>
          ) : (
            <p className="text-sm text-slate-400">Select a support ticket to begin.</p>
          )}
        </div>
      </div>

      {audioCall && (
        <RtcCallModal
          title="Customer Support Audio Call"
          subtitle="Audio-Only Support Session"
          serverUrl={audioCall.serverUrl}
          token={audioCall.token}
          enableVideo={false}
          onEndCall={() => setAudioCall(null)}
        />
      )}
    </div>
  );
}
