'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Phone, ShieldCheck, Sparkles, Calendar, Headphones } from 'lucide-react';
import { apiFetch, AuthUser, setAuthSession } from '@/lib/api';

export default function HomePage() {
  const router = useRouter();
  const [mode, setMode] = useState<'otp' | 'staff'>('otp');
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devHint, setDevHint] = useState('');
  const [role, setRole] = useState<'NORMAL_USER' | 'ORGANIZATION' | 'CELEBRITY'>('NORMAL_USER');
  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('Kochi');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const routeByRole = (user: AuthUser) => {
    switch (user.role) {
      case 'ORGANIZATION':
        router.push('/organization');
        break;
      case 'CELEBRITY':
        router.push('/celebrity');
        break;
      case 'SUPER_ADMIN':
        router.push('/admin');
        break;
      case 'SUPPORT_AGENT':
        router.push('/support');
        break;
      default:
        router.push('/dashboard');
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ sent: boolean; devOtpHint?: string }>('/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpSent(true);
      if (res.devOtpHint) setDevHint(res.devOtpHint);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone,
          otp,
          role,
          displayName: displayName || undefined,
          city: city || undefined,
        }),
      });
      setAuthSession(res.accessToken, res.user);
      routeByRole(res.user);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/staff/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthSession(res.accessToken, res.user);
      routeByRole(res.user);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-12 px-6 py-12 lg:flex-row lg:items-center">
      <section className="flex-1 space-y-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/40 bg-indigo-500/10 px-4 py-1.5 text-xs font-semibold text-indigo-300">
          <Sparkles className="h-4 w-4" /> Web • Native Android • Native iOS
        </span>
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          Connect with Friends, Events &amp; Celebrities
        </h1>
        <p className="max-w-xl text-base text-slate-300">
          Meet new friends on live random audio calls, discover nearby events with instant QR
          tickets, and connect with verified Celebrities via Premium Audio &amp; HD Video calls.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <Phone className="mb-2 h-5 w-5 text-indigo-400" />
            <h3 className="font-semibold">Random Friends (Audio)</h3>
            <p className="text-xs text-slate-400">
              One-tap matchmaking with online users over encrypted audio calls.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <Sparkles className="mb-2 h-5 w-5 text-amber-400" />
            <h3 className="font-semibold">Celebrity Audio &amp; Video</h3>
            <p className="text-xs text-slate-400">
              Browse photos &amp; videos; upgrade to Premium for 2-way HD Video &amp; Audio calls.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <Calendar className="mb-2 h-5 w-5 text-emerald-400" />
            <h3 className="font-semibold">Location-Based Events</h3>
            <p className="text-xs text-slate-400">
              Events tailored to your GPS coordinates with seamless ticket booking.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <Headphones className="mb-2 h-5 w-5 text-sky-400" />
            <h3 className="font-semibold">24/7 Customer Care</h3>
            <p className="text-xs text-slate-400">
              Live Text Chat &amp; Audio Call support for Users, Celebrities &amp; Organizations.
            </p>
          </div>
        </div>
      </section>

      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl">
        <div className="mb-5 flex rounded-xl bg-slate-950 p-1 text-xs font-semibold">
          <button
            onClick={() => setMode('otp')}
            className={`flex-1 rounded-lg py-2 ${
              mode === 'otp' ? 'bg-indigo-600 text-white' : 'text-slate-400'
            }`}
          >
            Mobile OTP Login
          </button>
          <button
            onClick={() => setMode('staff')}
            className={`flex-1 rounded-lg py-2 ${
              mode === 'staff' ? 'bg-indigo-600 text-white' : 'text-slate-400'
            }`}
          >
            Admin / Support Staff
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {mode === 'otp' ? (
          !otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Account Type</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as typeof role)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
                >
                  <option value="NORMAL_USER">Normal User</option>
                  <option value="ORGANIZATION">Organization (Events)</option>
                  <option value="CELEBRITY">Celebrity Account</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Mobile Number</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  required
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Display Name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name / brand"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Kochi"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
                />
              </div>
              <button className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500">
                Send OTP
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                OTP sent to {phone} {devHint ? `(Dev OTP: ${devHint})` : ''}
              </div>
              <input
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter 6-digit OTP"
                maxLength={6}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-center text-lg tracking-widest"
              />
              <button className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500">
                Verify &amp; Continue
              </button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="w-full text-xs text-slate-400 underline"
              >
                Change phone number
              </button>
            </form>
          )
        ) : (
          <form onSubmit={handleStaffLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Staff Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@newfriends.app"
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"
              />
            </div>
            <button className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500">
              Sign In to Console
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
