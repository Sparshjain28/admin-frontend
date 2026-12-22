import React, { useState } from 'react';
import { ArrowLeftRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';

// Dual role: a Team Leader / Branch Manager the admin gave extra roles (Loan Ops,
// RTO Ops, Accounts) can switch the session to another of their roles. One session
// at a time: the server issues a one-time SSO ticket and the new session replaces this one.

export const ROLE_SWITCH_NAMES: Record<string, string> = {
  team_leader: 'Team Leader',
  branch_manager: 'Branch Manager',
  loan_operations: 'Loan Ops',
  operation_team: 'RTO Ops',
  accountant: 'Accounts',
};

type RoleUser = { role?: string; available_roles?: string[] } | null | undefined;

/** Roles this session can switch to (all of the user's roles except the current one). */
export function switchTargetRoles(user: RoleUser): string[] {
  const roles = Array.isArray(user?.available_roles) ? user!.available_roles! : [];
  if (roles.length < 2) return [];
  return roles.filter((role) => role !== user?.role);
}

const SWITCH_HOSTS = /^(?:[a-z0-9-]+\.)*finonest\.(?:com|org)$/i;
const isLocalHost = (host: string) => host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');

/** Only follow the server's own SSO hand-off URL on a Finonest (or local dev) host. */
export function isSafeRoleSwitchUrl(raw: unknown): boolean {
  try {
    const url = new URL(String(raw));
    const hostOk = (url.protocol === 'https:' && SWITCH_HOSTS.test(url.hostname)) || isLocalHost(url.hostname);
    return hostOk && url.pathname === '/sso' && (url.searchParams.get('ticket') || '').startsWith('sso_');
  } catch {
    return false;
  }
}

export default function RoleSwitchButton({ onBeforeSwitch, className = '' }: { onBeforeSwitch?: () => void; className?: string }) {
  const { user } = useAuth();
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const targets = switchTargetRoles(user as RoleUser);
  if (!targets.length) return null;

  const switchRole = async (target: string) => {
    setBusyRole(target);
    try {
      const data = await api.post('/auth/switch-role', { role: target });
      if (!isSafeRoleSwitchUrl(data?.redirect_url)) throw new Error('Could not switch role. Please try again.');
      onBeforeSwitch?.();
      window.location.assign(data.redirect_url);
    } catch (error: any) {
      toast.error(error?.message || 'Could not switch role. Please try again.');
      setBusyRole(null);
    }
  };

  return (
    <>
      {targets.map((target) => (
        <button
          key={target}
          type="button"
          onClick={() => switchRole(target)}
          disabled={busyRole !== null}
          className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-xl transition-all disabled:opacity-60 ${className}`}
          title={`Switch to ${ROLE_SWITCH_NAMES[target] || target}`}
        >
          {busyRole === target ? <Loader2 size={18} className="animate-spin" /> : <ArrowLeftRight size={18} />}
          Switch to {ROLE_SWITCH_NAMES[target] || target}
        </button>
      ))}
    </>
  );
}
