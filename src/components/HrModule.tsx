import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { CrudModal } from './CrudModal.tsx';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, formatPercent } from '../lib/i18n.ts';
import type { DashboardPayload, EmployeeRow, Language } from '../types/bi.ts';

interface HrModuleProps {
  dashboard: DashboardPayload;
  companyId: number;
  lang: Language;
  dark: boolean;
  onRefreshDashboard: () => void;
}

const COLORS = ['#0F172A', '#2563EB', '#059669', '#D97706', '#64748B', '#DC2626'];

export function HrModule({ dashboard, companyId, lang, dark, onRefreshDashboard }: HrModuleProps) {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [deptFilter, setDeptFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    department: 'Commercial',
    position: '',
    monthlySalary: '',
    absenceDaysMonth: '0',
    productivityScore: '85',
  });
  const [submitting, setSubmitting] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeRow | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    department: 'Commercial',
    position: '',
    monthlySalary: '',
    status: 'active' as 'active' | 'leave' | 'inactive',
    absenceDaysMonth: '0',
    productivityScore: '85',
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const ccy = dashboard.company.currency;
  const tickColor = dark ? '#94A3B8' : '#64748B';
  const gridStroke = dark ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: dark ? '#0F172A' : '#FFFFFF',
    border: `1px solid ${dark ? '#334155' : '#E2E8F0'}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: dark ? '#F8FAFC' : '#0F172A',
  };

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const res = await authFetch('/api/employees', { headers: { 'x-company-id': String(companyId) } });
      if (!res.ok) throw new Error(lang === 'fr' ? 'Accès RH non autorisé ou erreur serveur.' : 'Failed to load HR records.');
      setEmployees((await res.json()).employees ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  }, [companyId, lang]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/employees', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          fullName: form.fullName,
          department: form.department,
          position: form.position,
          monthlySalary: Number(form.monthlySalary),
          absenceDaysMonth: Number(form.absenceDaysMonth),
          productivityScore: Number(form.productivityScore),
          status: 'active',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur');
      }
      setForm({ fullName: '', department: 'Commercial', position: '', monthlySalary: '', absenceDaysMonth: '0', productivityScore: '85' });
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const openEdit = (emp: EmployeeRow) => {
    setEditingEmp(emp);
    setEditForm({
      fullName: emp.fullName,
      department: emp.department,
      position: emp.position,
      monthlySalary: String(emp.monthlySalary),
      status: emp.status === 'leave' ? 'leave' : emp.status === 'inactive' ? 'inactive' : 'active',
      absenceDaysMonth: String(emp.absenceDaysMonth),
      productivityScore: String(emp.productivityScore),
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/employees/${editingEmp.id}`, {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          fullName: editForm.fullName,
          department: editForm.department,
          position: editForm.position,
          monthlySalary: Number(editForm.monthlySalary),
          status: editForm.status,
          absenceDaysMonth: Number(editForm.absenceDaysMonth),
          productivityScore: Number(editForm.productivityScore),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la modification.' : 'Failed to update employee.'));
      }
      setEditingEmp(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/employees/${id}`, { method: 'DELETE', headers: { 'x-company-id': String(companyId) } });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete employee.'));
      }
      setConfirmDeleteId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const departments = Array.from(new Set(employees.map((e) => e.department)));
  const filtered = deptFilter === 'all' ? employees : employees.filter((e) => e.department === deptFilter);
  const hr = dashboard.hrSummary;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          [lang === 'fr' ? 'Effectif total' : 'Headcount', String(hr.totalEmployees)],
          [lang === 'fr' ? 'Masse salariale / mois' : 'Monthly Payroll', formatCurrency(hr.monthlyPayroll, ccy, lang)],
          [lang === 'fr' ? 'Masse salariale / an' : 'Annual Payroll', formatCurrency(hr.annualizedPayroll, ccy, lang)],
          [lang === 'fr' ? 'Taux d’absentéisme' : 'Absenteeism Rate', formatPercent(hr.absenteeismRate, lang)],
          [lang === 'fr' ? 'Productivité moyenne' : 'Avg Productivity', `${hr.avgProductivity} / 100`],
        ].map(([k, v]) => (
          <div key={k} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">{k}</div>
            <div className="text-lg font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">{v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {lang === 'fr' ? 'Productivité et masse salariale par département' : 'Productivity & Payroll by Department'}
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.departments}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="department" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="avgProductivity" name={lang === 'fr' ? 'Productivité (/100)' : 'Productivity'} fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {lang === 'fr' ? 'Répartition des effectifs' : 'Headcount Distribution'}
          </h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={dashboard.departments} dataKey="headcount" nameKey="department" innerRadius={46} outerRadius={76} paddingAngle={2}>
                  {dashboard.departments.map((d, idx) => (
                    <Cell key={d.department} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 mt-2">
            {dashboard.departments.map((d, idx) => (
              <div key={d.department} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                  {d.department}
                </span>
                <span className="font-mono tabular-nums">{d.headcount} · {formatCurrency(d.payroll, ccy, lang)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form onSubmit={handleAdd} className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Ajouter un collaborateur' : 'Add Employee'}</h3>
          <input required placeholder={lang === 'fr' ? 'Nom complet' : 'Full name'} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Direction', 'Finance', 'Commercial', 'Opérations & Stock', 'Tech & Produit', 'RH & Admin'].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <input required placeholder={lang === 'fr' ? 'Poste' : 'Role / Position'} value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input required type="number" min="1" placeholder={lang === 'fr' ? 'Salaire brut mensuel' : 'Monthly salary'} value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-2 gap-3">
            <input type="number" min="0" max="25" step="0.5" placeholder={lang === 'fr' ? 'Abs. (j)' : 'Abs. days'} value={form.absenceDaysMonth} onChange={(e) => setForm({ ...form, absenceDaysMonth: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="number" min="0" max="100" placeholder={lang === 'fr' ? 'Score prod.' : 'Prod. score'} value={form.productivityScore} onChange={(e) => setForm({ ...form, productivityScore: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <button type="submit" className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
            <Plus className="w-4 h-4" />
            {lang === 'fr' ? 'Enregistrer' : 'Save'}
          </button>
        </form>

        <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Annuaire collaborateurs' : 'Employee Directory'}</h3>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">{lang === 'fr' ? 'Tous les départements' : 'All departments'}</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                <th className="py-2 pr-3 font-medium">{lang === 'fr' ? 'Nom' : 'Name'}</th>
                <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Département' : 'Dept.'}</th>
                <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Salaire / mois' : 'Salary'}</th>
                <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Prod.' : 'Prod.'}</th>
                <th className="py-2 pl-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filtered.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900 dark:text-white">{emp.fullName}</div>
                    <div className="text-xs text-slate-500">{emp.position}</div>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">{emp.department}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatCurrency(emp.monthlySalary, ccy, lang)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">{emp.productivityScore} %</td>
                  <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                    {confirmDeleteId === emp.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(emp.id)}
                          className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                        >
                          {lang === 'fr' ? 'OK' : 'Yes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {lang === 'fr' ? 'Non' : 'No'}
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(emp)}
                          aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                          className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(emp.id)}
                          aria-label={lang === 'fr' ? 'Supprimer' : 'Delete'}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-xs text-slate-500">
                    {lang === 'fr' ? 'Aucun collaborateur trouvé.' : 'No employees found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CrudModal
        open={editingEmp !== null}
        title={lang === 'fr' ? 'Modifier le collaborateur' : 'Edit Employee'}
        onClose={() => setEditingEmp(null)}
      >
        <form onSubmit={handleUpdate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Nom complet' : 'Full name'}</label>
            <input
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Département' : 'Department'}</label>
              <select
                value={editForm.department}
                onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {['Direction', 'Finance', 'Commercial', 'Opérations & Stock', 'Tech & Produit', 'RH & Admin'].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Statut' : 'Status'}</label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'active' | 'leave' | 'inactive' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="active">{lang === 'fr' ? 'Actif' : 'Active'}</option>
                <option value="leave">{lang === 'fr' ? 'Congé' : 'On leave'}</option>
                <option value="inactive">{lang === 'fr' ? 'Inactif' : 'Inactive'}</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Poste' : 'Role / Position'}</label>
            <input
              required
              value={editForm.position}
              onChange={(e) => setEditForm({ ...editForm, position: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Salaire / mois' : 'Salary'}</label>
              <input
                required
                type="number"
                min="1"
                value={editForm.monthlySalary}
                onChange={(e) => setEditForm({ ...editForm, monthlySalary: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Abs. (j)' : 'Abs. days'}</label>
              <input
                type="number"
                min="0"
                max="25"
                step="0.5"
                value={editForm.absenceDaysMonth}
                onChange={(e) => setEditForm({ ...editForm, absenceDaysMonth: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Prod. (%)' : 'Prod. (%)'}</label>
              <input
                type="number"
                min="0"
                max="100"
                value={editForm.productivityScore}
                onChange={(e) => setEditForm({ ...editForm, productivityScore: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingEmp(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {lang === 'fr' ? 'Enregistrer' : 'Save'}
            </button>
          </div>
        </form>
      </CrudModal>
    </div>
  );
}
