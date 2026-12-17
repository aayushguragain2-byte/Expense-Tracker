import { useCallback, useEffect, useState } from 'react';
import { RotateCcw, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import type { AdminStats, AdminUserSummary } from '../types';
import { apiFetch } from '../lib/api';

interface AdminPanelProps {
  currentUserId: number;
}

export function AdminPanel({ currentUserId }: AdminPanelProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [statsRes, usersRes] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch('/api/admin/users'),
      ]);

      if (!statsRes.ok || !usersRes.ok) {
        const errBody = await (statsRes.ok ? usersRes : statsRes).json().catch(() => ({}));
        throw new Error(errBody.error || 'Unable to load admin console.');
      }

      const statsJson = (await statsRes.json()) as AdminStats;
      const usersJson = (await usersRes.json()) as { users: AdminUserSummary[] };
      setStats(statsJson);
      setUsers(usersJson.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleToggleFlag = async (
    targetUser: AdminUserSummary,
    updates: { is_active?: boolean; is_admin?: boolean }
  ) => {
    setUpdatingId(targetUser.id);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/users/${targetUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to update user.');
      }
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* System Statistics */}
      <section aria-label="System Statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">Total Users</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats ? stats.total_users : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats ? `${stats.admin_users} administrators` : 'Loading...'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">Active Users</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {stats ? stats.active_users : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats ? `${stats.disabled_users} disabled accounts` : 'Loading...'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">Total Transactions</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats ? stats.total_transactions : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across all ledgers</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="text-xs font-medium text-slate-500">Currencies in Use</span>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats ? stats.currencies_in_use.length : '—'}
          </p>
          <p className="mt-1 truncate text-xs text-slate-500">
            {stats && stats.currencies_in_use.length > 0
              ? stats.currencies_in_use.map((c) => `${c.currency_code} (${c.count})`).join(' · ')
              : 'None yet'}
          </p>
        </div>
      </section>

      {/* User Management Table */}
      <section aria-label="User Management" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">User Management</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Manage account access and administrator privileges
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {users.length} {users.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>

        {isLoading && users.length === 0 ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex h-12 items-center justify-between px-5">
                <div className="h-3.5 w-48 animate-pulse rounded bg-slate-200" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pr-3 pl-5 whitespace-nowrap">ID</th>
                  <th className="px-3 py-3">User</th>
                  <th className="hidden px-3 py-3 sm:table-cell whitespace-nowrap">Region</th>
                  <th className="px-3 py-3 whitespace-nowrap">Role</th>
                  <th className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th className="hidden px-3 py-3 text-right md:table-cell whitespace-nowrap">
                    Entries
                  </th>
                  <th className="py-3 pr-5 pl-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isBusy = updatingId === u.id;

                  return (
                    <tr key={u.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="py-3 pr-3 pl-5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        #{u.id}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">
                          {u.username}
                          {isSelf ? (
                            <span className="ml-2 text-xs font-normal text-slate-400">(You)</span>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="hidden px-3 py-3 font-mono text-xs text-slate-600 sm:table-cell whitespace-nowrap">
                        {u.country_code} · {u.currency_code}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {u.is_admin ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-900">
                            <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                            Admin
                          </span>
                        ) : (
                          <span className="text-xs text-slate-600">Member</span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            Disabled
                          </span>
                        )}
                      </td>
                      <td className="hidden px-3 py-3 text-right font-mono text-xs text-slate-600 tabular-nums md:table-cell whitespace-nowrap">
                        {u.transaction_count}
                      </td>
                      <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-xs text-slate-400">Self-protected</span>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleToggleFlag(u, { is_active: !u.is_active })
                              }
                              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 whitespace-nowrap ${
                                u.is_active
                                  ? 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                                  : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {u.is_active ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleToggleFlag(u, { is_admin: !u.is_admin })
                              }
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                            >
                              {u.is_admin ? 'Demote' : 'Make Admin'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
