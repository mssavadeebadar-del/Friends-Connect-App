'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Ban, Trash2, CheckCircle, LogOut } from 'lucide-react';
import { apiFetch, clearAuthSession, getStoredToken } from '@/lib/api';

interface AdminUser {
  id: string;
  displayName: string;
  phone?: string;
  email?: string;
  role: string;
  status: string;
  verificationStatus: string;
  isPremium: boolean;
  restrictions: { id: string; restrictionType: string; reason: string }[];
}

export default function SuperAdminPage() {
  const router = useRouter();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [analytics, setAnalytics] = useState<Record<string, number>>({});
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    const [uRes, aRes] = await Promise.all([
      apiFetch<{ users: AdminUser[] }>('/admin/users'),
      apiFetch<{ analytics: Record<string, number> }>('/admin/analytics'),
    ]);
    setUsers(uRes.users);
    setAnalytics(aRes.analytics);
  };

  useEffect(() => {
    if (!getStoredToken()) {
      router.push('/');
      return;
    }
    load().catch(() => router.push('/'));
  }, [router]);

  const verifyUser = async (id: string) => {
    await apiFetch(`/admin/users/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ verificationStatus: 'VERIFIED' }),
    });
    setStatusMsg('Account verified.');
    await load();
  };

  const blockToggle = async (u: AdminUser) => {
    const endpoint = u.status === 'BLOCKED' ? 'unblock' : 'block';
    await apiFetch(`/admin/users/${u.id}/${endpoint}`, { method: 'POST' });
    setStatusMsg(`User ${u.displayName} ${endpoint}ed.`);
    await load();
  };

  const deleteUser = async (id: string) => {
    await apiFetch(`/admin/users/${id}`, { method: 'DELETE' });
    setStatusMsg('User account deleted.');
    await load();
  };

  const addRestriction = async (id: string, restrictionType: string) => {
    await apiFetch(`/admin/users/${id}/restrict`, {
      method: 'POST',
      body: JSON.stringify({
        restrictionType,
        reason: 'Restricted by Super Admin moderation',
        expiresInHours: 48,
      }),
    });
    setStatusMsg(`Restriction ${restrictionType} applied.`);
    await load();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <header className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <Shield className="h-6 w-6 text-rose-400" />
          <div>
            <h1 className="text-2xl font-bold">Super Admin Governance Console</h1>
            <p className="text-xs text-slate-400">
              Full platform control: verify, block, delete, and apply granular restrictions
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

      {statusMsg && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3 text-sm">
          {statusMsg}
        </div>
      )}

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries(analytics).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs uppercase text-slate-400">{k}</div>
            <div className="mt-1 text-2xl font-bold">{v}</div>
          </div>
        ))}
      </section>

      <section className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 bg-slate-950 text-slate-400">
            <tr>
              <th className="p-3">User</th>
              <th className="p-3">Role</th>
              <th className="p-3">Status</th>
              <th className="p-3">Verification</th>
              <th className="p-3">Restrictions</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="p-3">
                  <div className="font-semibold text-white">{u.displayName}</div>
                  <div className="text-slate-400">{u.phone ?? u.email}</div>
                </td>
                <td className="p-3">{u.role}</td>
                <td className="p-3">{u.status}</td>
                <td className="p-3">{u.verificationStatus}</td>
                <td className="p-3">
                  {u.restrictions.map((r) => (
                    <span
                      key={r.id}
                      className="mr-1 inline-block rounded bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-300"
                    >
                      {r.restrictionType}
                    </span>
                  ))}
                </td>
                <td className="flex flex-wrap gap-1.5 p-3">
                  {u.verificationStatus === 'PENDING' && (
                    <button
                      onClick={() => verifyUser(u.id)}
                      className="flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-white"
                    >
                      <CheckCircle className="h-3 w-3" /> Verify
                    </button>
                  )}
                  <button
                    onClick={() => blockToggle(u)}
                    className="flex items-center gap-1 rounded bg-amber-600 px-2 py-1 text-white"
                  >
                    <Ban className="h-3 w-3" /> {u.status === 'BLOCKED' ? 'Unblock' : 'Block'}
                  </button>
                  <button
                    onClick={() => addRestriction(u.id, 'NO_RANDOM_CALLS')}
                    className="rounded bg-slate-800 px-2 py-1 text-slate-200"
                  >
                    Restrict Calls
                  </button>
                  <button
                    onClick={() => deleteUser(u.id)}
                    className="flex items-center gap-1 rounded bg-rose-600 px-2 py-1 text-white"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
