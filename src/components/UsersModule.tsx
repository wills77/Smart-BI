import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { ROLE_LABELS } from '../lib/i18n.ts';
import type { Language, MemberRow, UserRole } from '../types/bi.ts';

interface UsersModuleProps {
  companyId: number;
  currentRole: UserRole;
  lang: Language;
}

const ALL_ROLES: UserRole[] = ['admin', 'director', 'finance', 'sales', 'hr', 'inventory'];

export function UsersModule({ companyId, currentRole, lang }: UsersModuleProps) {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('finance');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    setError(null);
    try {
      const res = await authFetch('/api/members', { headers: { 'x-company-id': String(companyId) } });
      if (!res.ok) throw new Error(lang === 'fr' ? 'Accès réservé aux administrateurs et directeurs.' : 'Access restricted to admins and directors.');
      setMembers((await res.json()).members ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  }, [companyId, lang]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setError(null);
    try {
      const res = await authFetch('/api/members', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({ email, role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Erreur');
      setMsg(lang === 'fr' ? 'Utilisateur rattaché à l’entreprise avec succès.' : 'Member added to company.');
      setEmail('');
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleRoleChange = async (memberId: number, nextRole: UserRole) => {
    await authFetch(`/api/members/${memberId}`, {
      method: 'PATCH',
      headers: { 'x-company-id': String(companyId) },
      body: JSON.stringify({ role: nextRole }),
    });
    await loadMembers();
  };

  return (
    <div className="space-y-6">
      {msg && <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300">{msg}</div>}
      {error && <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">{error}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {currentRole === 'admin' && (
          <form onSubmit={handleInvite} className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Attribuer un accès' : 'Assign Member Access'}</h3>
            </div>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="collaborateur@entreprise.fr" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[lang][r]}</option>)}
            </select>
            <button type="submit" className="w-full px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
              {lang === 'fr' ? 'Ajouter à l’organisation' : 'Add to Organization'}
            </button>
          </form>
        )}

        <div className={`${currentRole === 'admin' ? 'xl:col-span-8' : 'xl:col-span-12'} p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">{lang === 'fr' ? 'Membres de l’organisation' : 'Organization Members'}</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                <th className="py-2 pr-3 font-medium">{lang === 'fr' ? 'Utilisateur' : 'User'}</th>
                <th className="py-2 px-3 font-medium">Email</th>
                <th className="py-2 pl-3 font-medium">{lang === 'fr' ? 'Rôle' : 'Role'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">{m.displayName || '—'}</td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">{m.email}</td>
                  <td className="py-2.5 pl-3">
                    {currentRole === 'admin' ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleRoleChange(m.id, e.target.value as UserRole)}
                        className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[lang][r]}</option>)}
                      </select>
                    ) : (
                      <span className="text-xs font-medium">{ROLE_LABELS[lang][m.role]}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* RBAC Permissions Matrix */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <div className="flex items-center gap-2 mb-4">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Matrice des permissions par rôle' : 'Role Permissions Matrix'}</h3>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
              <th className="py-2 pr-4 font-medium">{lang === 'fr' ? 'Profil' : 'Role'}</th>
              <th className="py-2 px-3 font-medium">Finance</th>
              <th className="py-2 px-3 font-medium">Commercial</th>
              <th className="py-2 px-3 font-medium">RH</th>
              <th className="py-2 px-3 font-medium">Stocks</th>
              <th className="py-2 px-3 font-medium">Decision Center</th>
              <th className="py-2 pl-3 font-medium">Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {[
              [ROLE_LABELS[lang].admin, '✓', '✓', '✓', '✓', '✓', '✓'],
              [ROLE_LABELS[lang].director, '✓', '✓', '✓', '✓', '✓', '—'],
              [ROLE_LABELS[lang].finance, '✓', '—', '—', '—', '✓', '—'],
              [ROLE_LABELS[lang].sales, '—', '✓', '—', '—', '—', '—'],
              [ROLE_LABELS[lang].hr, '—', '—', '✓', '—', '—', '—'],
              [ROLE_LABELS[lang].inventory, '—', '—', '—', '✓', '—', '—'],
            ].map((row) => (
              <tr key={row[0]}>
                {row.map((cell, i) => (
                  <td key={i} className={`py-2.5 ${i === 0 ? 'pr-4 font-medium text-slate-900 dark:text-white' : 'px-3 font-mono text-slate-600 dark:text-slate-300'}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
