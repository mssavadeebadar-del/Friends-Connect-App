'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarPlus, LogOut } from 'lucide-react';
import { apiFetch, clearAuthSession, getStoredToken } from '@/lib/api';
import { SupportPanel } from '@/components/SupportPanel';

interface OrgEvent {
  id: string;
  title: string;
  city: string;
  venueName: string;
  startTime: string;
  _count: { bookings: number };
}

export default function OrganizationPage() {
  const router = useRouter();
  const [events, setEvents] = useState<OrgEvent[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Music');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Kochi');
  const [latitude, setLatitude] = useState('9.9312');
  const [longitude, setLongitude] = useState('76.2673');
  const [tierName, setTierName] = useState('General Entry');
  const [priceInRupees, setPriceInRupees] = useState('499');
  const [totalSeats, setTotalSeats] = useState('100');
  const [statusMsg, setStatusMsg] = useState('');

  const loadMine = async () => {
    const res = await apiFetch<{ events: OrgEvent[] }>('/events/org/mine');
    setEvents(res.events);
  };

  useEffect(() => {
    if (!getStoredToken()) {
      router.push('/');
      return;
    }
    loadMine().catch(() => router.push('/'));
  }, [router]);

  const createEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    try {
      const start = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
      const end = new Date(Date.now() + 3 * 24 * 3600 * 1000 + 3 * 3600 * 1000).toISOString();

      await apiFetch('/events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category,
          venueName,
          address,
          city,
          latitude: Number(latitude),
          longitude: Number(longitude),
          startTime: start,
          endTime: end,
          ticketTiers: [
            {
              name: tierName,
              priceInPaise: Math.round(Number(priceInRupees) * 100),
              totalSeats: Number(totalSeats),
            },
          ],
        }),
      });

      setTitle('');
      setDescription('');
      setVenueName('');
      setAddress('');
      setStatusMsg('Event posted successfully! Users nearby can now view and book tickets.');
      await loadMine();
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <header className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold">Organization Events Portal</h1>
          <p className="text-xs text-slate-400">Post location-aware events and manage ticket bookings</p>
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

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {statusMsg}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <form onSubmit={createEvent} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex items-center gap-2 text-lg font-semibold">
            <CalendarPlus className="h-5 w-5 text-indigo-400" /> Post New Event
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event Title"
            required
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Event Description (min 10 chars)"
            required
            rows={3}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <input
            value={venueName}
            onChange={(e) => setVenueName(e.target.value)}
            placeholder="Venue Name"
            required
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Full Address"
            required
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="Latitude"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="Longitude"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={tierName}
              onChange={(e) => setTierName(e.target.value)}
              placeholder="Tier Name"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={priceInRupees}
              onChange={(e) => setPriceInRupees(e.target.value)}
              placeholder="Price (INR)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              value={totalSeats}
              onChange={(e) => setTotalSeats(e.target.value)}
              placeholder="Seats"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <button className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold hover:bg-indigo-500">
            Publish Event
          </button>
        </form>

        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <h2 className="text-lg font-semibold">Your Listed Events</h2>
          {events.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-slate-800 bg-slate-950 p-4">
              <div className="font-semibold">{ev.title}</div>
              <div className="text-xs text-slate-400">
                {ev.venueName}, {ev.city} • {ev._count.bookings} bookings
              </div>
            </div>
          ))}
        </div>
      </div>

      <SupportPanel />
    </div>
  );
}
