'use client';

import { useEffect, useState } from 'react';
import { PhoneCall, Send, MessageSquare } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { RtcCallModal } from './RtcCallModal';

interface Ticket {
  id: string;
  subject: string;
  status: string;
}

interface Message {
  id: string;
  body: string;
  sender: { displayName: string; role: string };
  createdAt: string;
}

export function SupportPanel() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [audioCall, setAudioCall] = useState<{ serverUrl: string; token: string } | null>(null);
  const [error, setError] = useState('');

  const loadTickets = async () => {
    try {
      const res = await apiFetch<{ tickets: Ticket[] }>('/support/tickets');
      setTickets(res.tickets);
      if (!selectedId && res.tickets[0]) {
        setSelectedId(res.tickets[0].id);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    apiFetch<{ messages: Message[] }>(`/support/tickets/${selectedId}/messages`)
      .then((res) => setMessages(res.messages))
      .catch((e) => setError((e as Error).message));
  }, [selectedId]);

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !text.trim()) return;
    const res = await apiFetch<{ ticket: Ticket }>('/support/tickets', {
      method: 'POST',
      body: JSON.stringify({ subject, initialMessage: text }),
    });
    setSubject('');
    setText('');
    setSelectedId(res.ticket.id);
    await loadTickets();
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !text.trim()) return;
    await apiFetch(`/support/tickets/${selectedId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: text }),
    });
    setText('');
    const res = await apiFetch<{ messages: Message[] }>(`/support/tickets/${selectedId}/messages`);
    setMessages(res.messages);
  };

  const startAudioSupport = async () => {
    if (!selectedId) return;
    const res = await apiFetch<{ rtc: { serverUrl: string; token: string } }>(
      `/support/tickets/${selectedId}/audio-call`,
      { method: 'POST' },
    );
    setAudioCall(res.rtc);
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-emerald-400" />
          <h2 className="text-lg font-semibold">Customer Care (Text Chat & Audio Call)</h2>
        </div>
        {selectedId && (
          <button
            onClick={startAudioSupport}
            className="flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <PhoneCall className="h-4 w-4" />
            Call Customer Care (Audio)
          </button>
        )}
      </div>

      {error && <p className="mb-3 text-xs text-rose-400">{error}</p>}

      {tickets.length === 0 ? (
        <form onSubmit={createTicket} className="space-y-3">
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Support topic (e.g., Booking, Premium, Verification)"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Describe your issue..."
            rows={3}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <button className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold hover:bg-indigo-500">
            Start Support Chat
          </button>
        </form>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2 border-r border-slate-800 pr-3">
            {tickets.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedId(t.id)}
                className={`w-full rounded-lg p-2.5 text-left text-xs ${
                  selectedId === t.id ? 'bg-indigo-600/30 text-white' : 'bg-slate-950 text-slate-300'
                }`}
              >
                <div className="font-semibold">{t.subject}</div>
                <div className="text-[11px] text-slate-400">{t.status}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-col justify-between md:col-span-2">
            <div className="mb-3 max-h-56 space-y-2 overflow-y-auto rounded-lg bg-slate-950 p-3">
              {messages.map((m) => (
                <div key={m.id} className="rounded-lg bg-slate-900 p-2 text-xs">
                  <span className="font-semibold text-indigo-300">
                    {m.sender.displayName} ({m.sender.role}):{' '}
                  </span>
                  <span className="text-slate-200">{m.body}</span>
                </div>
              ))}
            </div>
            <form onSubmit={sendMessage} className="flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type a message to Customer Care..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
              <button className="flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold">
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {audioCall && (
        <RtcCallModal
          title="Customer Care Audio Call"
          subtitle="Live Support Agent Channel"
          serverUrl={audioCall.serverUrl}
          token={audioCall.token}
          enableVideo={false}
          onEndCall={() => setAudioCall(null)}
        />
      )}
    </div>
  );
}
