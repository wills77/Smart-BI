import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, CheckCircle2, AlertTriangle, Pencil } from 'lucide-react';
import { CrudModal } from './CrudModal.tsx';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, formatPercent } from '../lib/i18n.ts';
import type { DashboardPayload, ExpenseRow, InvoiceRow, Language, PaymentRow } from '../types/bi.ts';

interface FinanceModuleProps {
  dashboard: DashboardPayload;
  companyId: number;
  lang: Language;
  dark: boolean;
  onRefreshDashboard: () => void;
}

export function FinanceModule({ dashboard, companyId, lang, dark, onRefreshDashboard }: FinanceModuleProps) {
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'expenses' | 'invoices' | 'payments'>('overview');

  // Forms
  const [expForm, setExpForm] = useState({
    category: 'Cloud & IT',
    label: '',
    amount: '',
    vendor: '',
    expenseDate: new Date().toISOString().slice(0, 10),
  });
  const [invForm, setInvForm] = useState({
    invoiceNumber: `FAC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
    kind: 'receivable' as 'receivable' | 'payable',
    counterparty: '',
    amount: '',
    issuedDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });
  const [submitting, setSubmitting] = useState(false);

  // Edit / Delete CRUD states
  const [editingExpense, setEditingExpense] = useState<ExpenseRow | null>(null);
  const [editExpForm, setEditExpForm] = useState({
    category: 'Cloud & IT',
    label: '',
    amount: '',
    vendor: '',
    expenseDate: '',
    status: 'paid' as 'paid' | 'pending',
  });
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRow | null>(null);
  const [editInvForm, setEditInvForm] = useState({
    invoiceNumber: '',
    kind: 'receivable' as 'receivable' | 'payable',
    counterparty: '',
    amount: '',
    issuedDate: '',
    dueDate: '',
  });
  const [confirmDeleteExpId, setConfirmDeleteExpId] = useState<number | null>(null);
  const [confirmDeleteInvId, setConfirmDeleteInvId] = useState<number | null>(null);
  const [confirmDeletePayId, setConfirmDeletePayId] = useState<number | null>(null);

  const ccy = dashboard.company.currency;
  const gridStroke = dark ? '#1E293B' : '#E2E8F0';
  const tickColor = dark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: dark ? '#0F172A' : '#FFFFFF',
    border: `1px solid ${dark ? '#334155' : '#E2E8F0'}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: dark ? '#F8FAFC' : '#0F172A',
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = { 'x-company-id': String(companyId) };
      const [expRes, invRes] = await Promise.all([
        authFetch('/api/expenses', { headers }),
        authFetch('/api/invoices', { headers }),
      ]);
      if (!expRes.ok || !invRes.ok) {
        throw new Error(lang === 'fr' ? 'Accès refusé ou erreur de chargement financier.' : 'Failed to load financial records.');
      }
      const expJson = await expRes.json();
      const invJson = await invRes.json();
      setExpenses(expJson.expenses ?? []);
      setInvoices(invJson.invoices ?? []);
      setPayments(invJson.payments ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setLoading(false);
    }
  }, [companyId, lang]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch('/api/expenses', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          ...expForm,
          amount: Number(expForm.amount),
          isRecurring: false,
          status: 'paid',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur lors de la création.');
      }
      setExpForm((prev) => ({ ...prev, label: '', amount: '', vendor: '' }));
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditExpense = (exp: ExpenseRow) => {
    setEditingExpense(exp);
    setEditExpForm({
      category: exp.category,
      label: exp.label,
      amount: String(exp.amount),
      vendor: exp.vendor ?? '',
      expenseDate: exp.expenseDate,
      status: exp.status === 'pending' ? 'pending' : 'paid',
    });
  };

  const handleUpdateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/expenses/${editingExpense.id}`, {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          ...editExpForm,
          amount: Number(editExpForm.amount),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la modification.' : 'Failed to update expense.'));
      }
      setEditingExpense(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/expenses/${id}`, {
        method: 'DELETE',
        headers: { 'x-company-id': String(companyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete expense.'));
      }
      setConfirmDeleteExpId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleAddInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch('/api/invoices', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          ...invForm,
          amount: Number(invForm.amount),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur lors de la création.');
      }
      setInvForm((prev) => ({
        ...prev,
        invoiceNumber: `FAC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
        counterparty: '',
        amount: '',
      }));
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkPaid = async (inv: InvoiceRow) => {
    setError(null);
    try {
      const remaining = Math.max(0, inv.amount - inv.paidAmount);
      const res = await authFetch(`/api/invoices/${inv.id}/pay`, {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({ amount: remaining, method: 'Virement SEPA' }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur lors du paiement.');
      }
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const openEditInvoice = (inv: InvoiceRow) => {
    setEditingInvoice(inv);
    setEditInvForm({
      invoiceNumber: inv.invoiceNumber,
      kind: inv.kind,
      counterparty: inv.counterparty,
      amount: String(inv.amount),
      issuedDate: inv.issuedDate,
      dueDate: inv.dueDate,
    });
  };

  const handleUpdateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/invoices/${editingInvoice.id}`, {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          ...editInvForm,
          amount: Number(editInvForm.amount),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la modification.' : 'Failed to update invoice.'));
      }
      setEditingInvoice(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteInvoice = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/invoices/${id}`, {
        method: 'DELETE',
        headers: { 'x-company-id': String(companyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete invoice.'));
      }
      setConfirmDeleteInvId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleDeletePayment = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/payments/${id}`, {
        method: 'DELETE',
        headers: { 'x-company-id': String(companyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete payment.'));
      }
      setConfirmDeletePayId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const realized = dashboard.series.filter((s) => !s.period.endsWith('*'));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
          {(
            [
              ['overview', lang === 'fr' ? 'Synthèse & Prévisions' : 'Summary & Forecast'],
              ['expenses', lang === 'fr' ? `Dépenses (${expenses.length})` : `Expenses (${expenses.length})`],
              ['invoices', lang === 'fr' ? `Factures (${invoices.length})` : `Invoices (${invoices.length})`],
              ['payments', lang === 'fr' ? `Paiements (${payments.length})` : `Payments (${payments.length})`],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Key financial summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          [lang === 'fr' ? 'Revenus (période)' : 'Revenue', formatCurrency(dashboard.kpis.revenue.value, ccy, lang)],
          [lang === 'fr' ? 'Marge nette' : 'Net Margin', formatPercent(dashboard.kpis.profitMargin.value, lang)],
          [lang === 'fr' ? 'Créances clients' : 'Receivables', formatCurrency(dashboard.kpis.receivables.value, ccy, lang)],
          [lang === 'fr' ? 'Dettes fournisseurs' : 'Payables', formatCurrency(dashboard.kpis.payables.value, ccy, lang)],
        ].map(([k, v]) => (
          <div key={k} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">{k}</div>
            <div className="text-xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">{v}</div>
          </div>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {dashboard.anomalies.some((a) => a.type === 'expense_spike' || a.type === 'revenue_drop') && (
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                {lang === 'fr' ? 'Détection automatique d’anomalies financières' : 'Automatic Financial Anomaly Detection'}
              </div>
              {dashboard.anomalies
                .filter((a) => a.type === 'expense_spike' || a.type === 'revenue_drop' || a.type === 'overdue_invoice')
                .map((a) => (
                  <div key={a.id} className="text-xs text-amber-800 dark:text-amber-200">
                    <span className="font-semibold">{a.title}</span> — {a.detail}
                  </div>
                ))}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                {lang === 'fr' ? 'Revenus contre Dépenses' : 'Revenue vs Expenses'}
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={realized}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="period" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="revenue" name={lang === 'fr' ? 'Revenus' : 'Revenue'} fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name={lang === 'fr' ? 'Dépenses' : 'Expenses'} fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                {lang === 'fr' ? 'Bénéfices et prévisions de trésorerie' : 'Profit & Cash Forecast'}
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dashboard.series}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="period" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="cashForecast" name={lang === 'fr' ? 'Trésorerie' : 'Cash'} stroke="#2563EB" fill="#2563EB" fillOpacity={0.14} />
                    <Area type="monotone" dataKey="netProfit" name={lang === 'fr' ? 'Bénéfice net' : 'Net Profit'} stroke="#059669" fill="#059669" fillOpacity={0.12} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddExpense}
            className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Nouvelle dépense' : 'Add Expense'}
            </h3>
            <input
              required
              placeholder={lang === 'fr' ? 'Libellé (ex. Licences SaaS)' : 'Label'}
              value={expForm.label}
              onChange={(e) => setExpForm({ ...expForm, label: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {['Salaires & Charges', 'Cloud & IT', 'Marketing & Acquisition', 'Loyer & Bureaux', 'Logistique & Transport', 'Autres'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                placeholder={lang === 'fr' ? 'Montant' : 'Amount'}
                value={expForm.amount}
                onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                required
                type="date"
                value={expForm.expenseDate}
                onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <input
              placeholder={lang === 'fr' ? 'Fournisseur' : 'Vendor'}
              value={expForm.vendor}
              onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {lang === 'fr' ? 'Enregistrer' : 'Save Expense'}
            </button>
          </form>

          <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              {lang === 'fr' ? 'Journal des dépenses' : 'Expenses Ledger'}
            </h3>
            {loading ? (
              <div className="text-sm text-slate-500 py-8 text-center">{lang === 'fr' ? 'Chargement...' : 'Loading...'}</div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Libellé' : 'Label'}</th>
                    <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Catégorie' : 'Category'}</th>
                    <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Montant' : 'Amount'}</th>
                    <th className="py-2 pl-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {expenses.slice(0, 40).map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap">{e.expenseDate}</td>
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">{e.label}</td>
                      <td className="py-2 px-3 text-xs text-slate-600 dark:text-slate-400">{e.category}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">{formatCurrency(e.amount, ccy, lang)}</td>
                      <td className="py-2 pl-2 text-right whitespace-nowrap">
                        {confirmDeleteExpId === e.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(e.id)}
                              className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                            >
                              {lang === 'fr' ? 'OK' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExpId(null)}
                              className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {lang === 'fr' ? 'Non' : 'No'}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditExpense(e)}
                              aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExpId(e.id)}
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
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddInvoice}
            className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Créer une facture' : 'Create Invoice'}
            </h3>
            <input
              required
              value={invForm.invoiceNumber}
              onChange={(e) => setInvForm({ ...invForm, invoiceNumber: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
            <select
              value={invForm.kind}
              onChange={(e) => setInvForm({ ...invForm, kind: e.target.value as 'receivable' | 'payable' })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="receivable">{lang === 'fr' ? 'Créance client (à encaisser)' : 'Receivable (client)'}</option>
              <option value="payable">{lang === 'fr' ? 'Dette fournisseur (à payer)' : 'Payable (supplier)'}</option>
            </select>
            <input
              required
              placeholder={lang === 'fr' ? 'Client / Fournisseur' : 'Counterparty'}
              value={invForm.counterparty}
              onChange={(e) => setInvForm({ ...invForm, counterparty: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              placeholder={lang === 'fr' ? 'Montant TTC' : 'Amount'}
              value={invForm.amount}
              onChange={(e) => setInvForm({ ...invForm, amount: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={invForm.issuedDate}
                onChange={(e) => setInvForm({ ...invForm, issuedDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="date"
                value={invForm.dueDate}
                onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {lang === 'fr' ? 'Émettre' : 'Issue Invoice'}
            </button>
          </form>

          <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              {lang === 'fr' ? 'Factures, créances et dettes' : 'Invoices, Receivables & Payables'}
            </h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3 font-medium">N°</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Tiers' : 'Counterparty'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Échéance' : 'Due Date'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Statut' : 'Status'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Solde' : 'Remaining'}</th>
                  <th className="py-2 pl-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {invoices.map((inv) => {
                  const remaining = Math.max(0, inv.amount - inv.paidAmount);
                  const statusLabel =
                    inv.status === 'paid'
                      ? lang === 'fr' ? 'Payée' : 'Paid'
                      : inv.status === 'overdue'
                        ? lang === 'fr' ? 'En retard' : 'Overdue'
                        : inv.status === 'partial'
                          ? lang === 'fr' ? 'Partielle' : 'Partial'
                          : lang === 'fr' ? 'En attente' : 'Pending';
                  const statusClass =
                    inv.status === 'paid'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : inv.status === 'overdue'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-mono text-xs">{inv.invoiceNumber}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 dark:text-white">{inv.counterparty}</div>
                        <div className="text-xs text-slate-500">{inv.kind === 'receivable' ? (lang === 'fr' ? 'Créance client' : 'Receivable') : (lang === 'fr' ? 'Dette fournisseur' : 'Payable')}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{inv.dueDate}</td>
                      <td className={`py-2.5 px-3 text-xs font-semibold ${statusClass}`}>{statusLabel}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{formatCurrency(remaining, ccy, lang)}</td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        {confirmDeleteInvId === inv.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteInvoice(inv.id)}
                              className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                            >
                              {lang === 'fr' ? 'OK' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteInvId(null)}
                              className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {lang === 'fr' ? 'Non' : 'No'}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            {inv.status !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => handleMarkPaid(inv)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {lang === 'fr' ? 'Solder' : 'Mark paid'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditInvoice(inv)}
                              aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteInvId(inv.id)}
                              aria-label={lang === 'fr' ? 'Supprimer' : 'Delete'}
                              className="p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      )}

      {tab === 'payments' && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {lang === 'fr' ? 'Historique des paiements et encaissements' : 'Payments History'}
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                <th className="py-2 pr-3 font-medium">Date</th>
                <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Référence' : 'Reference'}</th>
                <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Sens' : 'Direction'}</th>
                <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Méthode' : 'Method'}</th>
                <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Montant' : 'Amount'}</th>
                <th className="py-2 pl-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{p.paymentDate}</td>
                  <td className="py-2.5 px-3 font-mono text-xs">{p.reference}</td>
                  <td className={`py-2.5 px-3 text-xs font-medium ${p.direction === 'in' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                    {p.direction === 'in' ? (lang === 'fr' ? 'Encaissement' : 'Inflow') : (lang === 'fr' ? 'Décaissement' : 'Outflow')}
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">{p.method}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">{formatCurrency(p.amount, ccy, lang)}</td>
                  <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                    {confirmDeletePayId === p.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeletePayment(p.id)}
                          className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                        >
                          {lang === 'fr' ? 'OK' : 'Yes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePayId(null)}
                          className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {lang === 'fr' ? 'Non' : 'No'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePayId(p.id)}
                        aria-label={lang === 'fr' ? 'Supprimer' : 'Delete'}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-500">{lang === 'fr' ? 'Aucun paiement enregistré.' : 'No payments yet.'}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <CrudModal
        open={editingExpense !== null}
        title={lang === 'fr' ? 'Modifier la dépense' : 'Edit Expense'}
        onClose={() => setEditingExpense(null)}
      >
        <form onSubmit={handleUpdateExpense} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Libellé' : 'Label'}</label>
            <input
              required
              value={editExpForm.label}
              onChange={(e) => setEditExpForm({ ...editExpForm, label: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Catégorie' : 'Category'}</label>
              <select
                value={editExpForm.category}
                onChange={(e) => setEditExpForm({ ...editExpForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {['Salaires & Charges', 'Cloud & IT', 'Marketing & Acquisition', 'Loyer & Bureaux', 'Logistique & Transport', 'Autres'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Statut' : 'Status'}</label>
              <select
                value={editExpForm.status}
                onChange={(e) => setEditExpForm({ ...editExpForm, status: e.target.value as 'paid' | 'pending' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="paid">{lang === 'fr' ? 'Payée' : 'Paid'}</option>
                <option value="pending">{lang === 'fr' ? 'En attente' : 'Pending'}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Montant' : 'Amount'}</label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={editExpForm.amount}
                onChange={(e) => setEditExpForm({ ...editExpForm, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
              <input
                required
                type="date"
                value={editExpForm.expenseDate}
                onChange={(e) => setEditExpForm({ ...editExpForm, expenseDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Fournisseur' : 'Vendor'}</label>
            <input
              value={editExpForm.vendor}
              onChange={(e) => setEditExpForm({ ...editExpForm, vendor: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingExpense(null)}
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

      <CrudModal
        open={editingInvoice !== null}
        title={lang === 'fr' ? 'Modifier la facture' : 'Edit Invoice'}
        onClose={() => setEditingInvoice(null)}
      >
        <form onSubmit={handleUpdateInvoice} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">N°</label>
              <input
                required
                value={editInvForm.invoiceNumber}
                onChange={(e) => setEditInvForm({ ...editInvForm, invoiceNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Type' : 'Kind'}</label>
              <select
                value={editInvForm.kind}
                onChange={(e) => setEditInvForm({ ...editInvForm, kind: e.target.value as 'receivable' | 'payable' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="receivable">{lang === 'fr' ? 'Créance client' : 'Receivable'}</option>
                <option value="payable">{lang === 'fr' ? 'Dette fournisseur' : 'Payable'}</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Tiers' : 'Counterparty'}</label>
            <input
              required
              value={editInvForm.counterparty}
              onChange={(e) => setEditInvForm({ ...editInvForm, counterparty: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Montant TTC' : 'Amount'}</label>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={editInvForm.amount}
              onChange={(e) => setEditInvForm({ ...editInvForm, amount: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Émission' : 'Issued'}</label>
              <input
                required
                type="date"
                value={editInvForm.issuedDate}
                onChange={(e) => setEditInvForm({ ...editInvForm, issuedDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Échéance' : 'Due Date'}</label>
              <input
                required
                type="date"
                value={editInvForm.dueDate}
                onChange={(e) => setEditInvForm({ ...editInvForm, dueDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingInvoice(null)}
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
