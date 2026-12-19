import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { CrudModal } from './CrudModal.tsx';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, formatPercent } from '../lib/i18n.ts';
import type { ClientRow, DashboardPayload, Language, ProductRow, SaleRow } from '../types/bi.ts';

interface SalesModuleProps {
  dashboard: DashboardPayload;
  companyId: number;
  lang: Language;
  dark: boolean;
  onRefreshDashboard: () => void;
}

const COLORS = ['#2563EB', '#0F172A', '#059669', '#D97706', '#64748B'];

export function SalesModule({ dashboard, companyId, lang, dark, onRefreshDashboard }: SalesModuleProps) {
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [tab, setTab] = useState<'analytics' | 'transactions' | 'clients'>('analytics');
  const [error, setError] = useState<string | null>(null);

  const [saleForm, setSaleForm] = useState({
    clientId: '',
    productId: '',
    quantity: '1',
    unitPrice: '',
    channel: 'Direct',
    saleDate: new Date().toISOString().slice(0, 10),
  });
  const [clientForm, setClientForm] = useState({
    name: '',
    segment: 'PME',
    email: '',
    city: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const [editingSale, setEditingSale] = useState<SaleRow | null>(null);
  const [editSaleForm, setEditSaleForm] = useState({
    clientId: '',
    productId: '',
    quantity: '1',
    unitPrice: '',
    channel: 'Direct',
    saleDate: '',
    status: 'completed' as 'completed' | 'pending' | 'cancelled',
  });
  const [editingClient, setEditingClient] = useState<ClientRow | null>(null);
  const [editClientForm, setEditClientForm] = useState({
    name: '',
    segment: 'PME',
    email: '',
    city: '',
    status: 'active' as 'active' | 'at_risk' | 'churned',
  });
  const [confirmDeleteSaleId, setConfirmDeleteSaleId] = useState<number | null>(null);
  const [confirmDeleteClientId, setConfirmDeleteClientId] = useState<number | null>(null);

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
      const headers = { 'x-company-id': String(companyId) };
      const [sRes, cRes, pRes] = await Promise.all([
        authFetch('/api/sales', { headers }),
        authFetch('/api/clients', { headers }),
        authFetch('/api/inventory', { headers }),
      ]);
      if (sRes.ok) setSales((await sRes.json()).sales ?? []);
      if (cRes.ok) setClients((await cRes.json()).clients ?? []);
      if (pRes.ok) setProducts((await pRes.json()).products ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/sales', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          clientId: saleForm.clientId ? Number(saleForm.clientId) : null,
          productId: saleForm.productId ? Number(saleForm.productId) : null,
          quantity: Number(saleForm.quantity),
          unitPrice: Number(saleForm.unitPrice),
          channel: saleForm.channel,
          saleDate: saleForm.saleDate,
          status: 'completed',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur');
      }
      setSaleForm((prev) => ({ ...prev, quantity: '1', unitPrice: '' }));
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/clients', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({ ...clientForm, status: 'active' }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur');
      }
      setClientForm({ name: '', segment: 'PME', email: '', city: '' });
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const openEditSale = (s: SaleRow) => {
    setEditingSale(s);
    setEditSaleForm({
      clientId: s.clientId ? String(s.clientId) : '',
      productId: s.productId ? String(s.productId) : '',
      quantity: String(s.quantity),
      unitPrice: String(s.unitPrice),
      channel: s.channel,
      saleDate: s.saleDate,
      status: s.status === 'pending' ? 'pending' : s.status === 'cancelled' ? 'cancelled' : 'completed',
    });
  };

  const handleUpdateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSale) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/sales/${editingSale.id}`, {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          clientId: editSaleForm.clientId ? Number(editSaleForm.clientId) : null,
          productId: editSaleForm.productId ? Number(editSaleForm.productId) : null,
          quantity: Number(editSaleForm.quantity),
          unitPrice: Number(editSaleForm.unitPrice),
          channel: editSaleForm.channel,
          saleDate: editSaleForm.saleDate,
          status: editSaleForm.status,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la modification.' : 'Failed to update sale.'));
      }
      setEditingSale(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSale = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/sales/${id}`, { method: 'DELETE', headers: { 'x-company-id': String(companyId) } });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete sale.'));
      }
      setConfirmDeleteSaleId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const openEditClient = (c: ClientRow) => {
    setEditingClient(c);
    setEditClientForm({
      name: c.name,
      segment: c.segment,
      email: c.email ?? '',
      city: c.city ?? '',
      status: c.status === 'at_risk' ? 'at_risk' : c.status === 'churned' ? 'churned' : 'active',
    });
  };

  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/clients/${editingClient.id}`, {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify(editClientForm),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la modification.' : 'Failed to update client.'));
      }
      setEditingClient(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClient = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/clients/${id}`, { method: 'DELETE', headers: { 'x-company-id': String(companyId) } });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete client.'));
      }
      setConfirmDeleteClientId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const summary = dashboard.commercialSummary;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
        {(
          [
            ['analytics', lang === 'fr' ? 'Performance commerciale' : 'Sales Analytics'],
            ['transactions', lang === 'fr' ? `Transactions (${sales.length})` : `Transactions (${sales.length})`],
            ['clients', lang === 'fr' ? `Clients (${clients.length})` : `Clients (${clients.length})`],
          ] as const
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-4">
        {[
          [lang === 'fr' ? 'Clients actifs' : 'Active Clients', String(summary.activeClients)],
          [lang === 'fr' ? 'Nouveaux clients' : 'New Clients', String(summary.newClients)],
          [lang === 'fr' ? 'Clients perdus' : 'Churned Clients', String(summary.churnedClients)],
          [lang === 'fr' ? 'Taux de fidélisation' : 'Retention Rate', formatPercent(summary.retentionRate, lang)],
          [lang === 'fr' ? 'Panier moyen' : 'Avg Basket', formatCurrency(summary.avgBasket, ccy, lang)],
          [lang === 'fr' ? 'CA / client actif' : 'Revenue / Client', formatCurrency(summary.revenuePerClient, ccy, lang)],
        ].map(([k, v]) => (
          <div key={k} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">{k}</div>
            <div className="text-lg font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">{v}</div>
          </div>
        ))}
      </div>

      {tab === 'analytics' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              {lang === 'fr' ? 'Classement des meilleurs clients' : 'Top Clients Ranking'}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Client' : 'Client'}</th>
                    <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Segment' : 'Segment'}</th>
                    <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Commandes' : 'Orders'}</th>
                    <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Panier moy.' : 'Avg Basket'}</th>
                    <th className="py-2 pl-3 font-medium text-right">{lang === 'fr' ? 'CA généré' : 'Revenue'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {dashboard.topClients.map((c, idx) => (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {c.name}
                        <span className="text-xs text-slate-400 font-normal"> · {c.city}</span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">{c.segment}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.orders}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatCurrency(c.avgBasket, ccy, lang)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400">{formatCurrency(c.revenue, ccy, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="xl:col-span-4 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              {lang === 'fr' ? 'Ventes par canal' : 'Sales by Channel'}
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={dashboard.channelBreakdown} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                    {dashboard.channelBreakdown.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 mt-2">
              {dashboard.channelBreakdown.map((ch, idx) => (
                <div key={ch.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                    {ch.name}
                  </span>
                  <span className="font-mono tabular-nums font-medium">{formatCurrency(ch.value, ccy, lang)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-12 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              {lang === 'fr' ? 'Chiffre d’affaires et marge par produit' : 'Revenue & Profit by Product'}
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard.salesByProduct}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                  <Bar dataKey="revenue" name={lang === 'fr' ? 'CA' : 'Revenue'} fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" name={lang === 'fr' ? 'Marge brute' : 'Gross Profit'} fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleAddSale} className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Enregistrer une vente' : 'Record Sale'}</h3>
            <select
              value={saleForm.clientId}
              onChange={(e) => setSaleForm({ ...saleForm, clientId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">{lang === 'fr' ? 'Client direct (optionnel)' : 'Direct sale (optional)'}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={saleForm.productId}
              onChange={(e) => {
                const pid = e.target.value;
                const found = products.find((p) => String(p.id) === pid);
                setSaleForm({ ...saleForm, productId: pid, unitPrice: found ? String(found.unitPrice) : saleForm.unitPrice });
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">{lang === 'fr' ? 'Produit / Service' : 'Product / Service'}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.stockQty} en stock)</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="number"
                min="1"
                value={saleForm.quantity}
                onChange={(e) => setSaleForm({ ...saleForm, quantity: e.target.value })}
                placeholder={lang === 'fr' ? 'Qté' : 'Qty'}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={saleForm.unitPrice}
                onChange={(e) => setSaleForm({ ...saleForm, unitPrice: e.target.value })}
                placeholder={lang === 'fr' ? 'Prix unit.' : 'Unit price'}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={saleForm.channel}
                onChange={(e) => setSaleForm({ ...saleForm, channel: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {['Direct', 'Partenaire', 'E-commerce', 'Appel d’offres'].map((ch) => <option key={ch} value={ch}>{ch}</option>)}
              </select>
              <input
                required
                type="date"
                value={saleForm.saleDate}
                onChange={(e) => setSaleForm({ ...saleForm, saleDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button type="submit" className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
              <Plus className="w-4 h-4" />
              {lang === 'fr' ? 'Valider la vente' : 'Save Sale'}
            </button>
          </form>

          <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Client' : 'Client'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Produit' : 'Product'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Total' : 'Total'}</th>
                  <th className="py-2 pl-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {sales.slice(0, 40).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap">{s.saleDate}</td>
                    <td className="py-2 px-3 font-medium">{s.clientName}</td>
                    <td className="py-2 px-3 text-xs text-slate-600 dark:text-slate-400">{s.productName} × {s.quantity}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">{formatCurrency(s.totalAmount, ccy, lang)}</td>
                    <td className="py-2 pl-2 text-right whitespace-nowrap">
                      {confirmDeleteSaleId === s.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteSale(s.id)}
                            className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                          >
                            {lang === 'fr' ? 'OK' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSaleId(null)}
                            className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {lang === 'fr' ? 'Non' : 'No'}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditSale(s)}
                            aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSaleId(s.id)}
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
          </div>
        </div>
      )}

      {tab === 'clients' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleAddClient} className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Ajouter un client' : 'Add Client'}</h3>
            <input required placeholder={lang === 'fr' ? 'Raison sociale' : 'Company name'} value={clientForm.name} onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={clientForm.segment} onChange={(e) => setClientForm({ ...clientForm, segment: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Grand Compte', 'ETI', 'PME', 'Startup'].map((seg) => <option key={seg} value={seg}>{seg}</option>)}
            </select>
            <input placeholder="Email" value={clientForm.email} onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input placeholder={lang === 'fr' ? 'Ville' : 'City'} value={clientForm.city} onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="submit" className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
              <Plus className="w-4 h-4" />
              {lang === 'fr' ? 'Créer le client' : 'Save Client'}
            </button>
          </form>

          <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3 font-medium">{lang === 'fr' ? 'Client' : 'Client'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Segment' : 'Segment'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Ville' : 'City'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Statut' : 'Status'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Acquisition' : 'Acquired'}</th>
                  <th className="py-2 pl-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900 dark:text-white">{c.name}</div>
                      {c.email && <div className="text-xs text-slate-500">{c.email}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">{c.segment}</td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">{c.city || '—'}</td>
                    <td className={`py-2.5 px-3 text-xs font-medium ${c.status === 'active' ? 'text-emerald-700 dark:text-emerald-400' : c.status === 'at_risk' ? 'text-amber-700 dark:text-amber-400' : 'text-red-700 dark:text-red-400'}`}>
                      {c.status === 'active' ? (lang === 'fr' ? 'Actif' : 'Active') : c.status === 'at_risk' ? (lang === 'fr' ? 'À risque' : 'At risk') : (lang === 'fr' ? 'Perdu' : 'Churned')}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{c.acquiredAt}</td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      {confirmDeleteClientId === c.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteClient(c.id)}
                            className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                          >
                            {lang === 'fr' ? 'OK' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteClientId(null)}
                            className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {lang === 'fr' ? 'Non' : 'No'}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditClient(c)}
                            aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteClientId(c.id)}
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
          </div>
        </div>
      )}

      <CrudModal
        open={editingSale !== null}
        title={lang === 'fr' ? 'Modifier la vente' : 'Edit Sale'}
        onClose={() => setEditingSale(null)}
      >
        <form onSubmit={handleUpdateSale} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Client' : 'Client'}</label>
            <select
              value={editSaleForm.clientId}
              onChange={(e) => setEditSaleForm({ ...editSaleForm, clientId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">{lang === 'fr' ? 'Vente directe (optionnel)' : 'Direct sale'}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Produit' : 'Product'}</label>
            <select
              value={editSaleForm.productId}
              onChange={(e) => {
                const pid = e.target.value;
                const found = products.find((p) => String(p.id) === pid);
                setEditSaleForm({ ...editSaleForm, productId: pid, unitPrice: found ? String(found.unitPrice) : editSaleForm.unitPrice });
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">{lang === 'fr' ? 'Prestation / Produit' : 'Product / Service'}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Quantité' : 'Quantity'}</label>
              <input
                required
                type="number"
                min="1"
                value={editSaleForm.quantity}
                onChange={(e) => setEditSaleForm({ ...editSaleForm, quantity: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Prix unitaire' : 'Unit price'}</label>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={editSaleForm.unitPrice}
                onChange={(e) => setEditSaleForm({ ...editSaleForm, unitPrice: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Canal' : 'Channel'}</label>
              <select
                value={editSaleForm.channel}
                onChange={(e) => setEditSaleForm({ ...editSaleForm, channel: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {['Direct', 'Partenaire', 'E-commerce', 'Appel d’offres'].map((ch) => <option key={ch} value={ch}>{ch}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
              <input
                required
                type="date"
                value={editSaleForm.saleDate}
                onChange={(e) => setEditSaleForm({ ...editSaleForm, saleDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Statut' : 'Status'}</label>
              <select
                value={editSaleForm.status}
                onChange={(e) => setEditSaleForm({ ...editSaleForm, status: e.target.value as 'completed' | 'pending' | 'cancelled' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="completed">{lang === 'fr' ? 'Finalisée' : 'Completed'}</option>
                <option value="pending">{lang === 'fr' ? 'En attente' : 'Pending'}</option>
                <option value="cancelled">{lang === 'fr' ? 'Annulée' : 'Cancelled'}</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingSale(null)}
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
        open={editingClient !== null}
        title={lang === 'fr' ? 'Modifier le client' : 'Edit Client'}
        onClose={() => setEditingClient(null)}
      >
        <form onSubmit={handleUpdateClient} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Raison sociale' : 'Company name'}</label>
            <input
              required
              value={editClientForm.name}
              onChange={(e) => setEditClientForm({ ...editClientForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Segment' : 'Segment'}</label>
              <select
                value={editClientForm.segment}
                onChange={(e) => setEditClientForm({ ...editClientForm, segment: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {['Grand Compte', 'ETI', 'PME', 'Startup'].map((seg) => <option key={seg} value={seg}>{seg}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Statut' : 'Status'}</label>
              <select
                value={editClientForm.status}
                onChange={(e) => setEditClientForm({ ...editClientForm, status: e.target.value as 'active' | 'at_risk' | 'churned' })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="active">{lang === 'fr' ? 'Actif' : 'Active'}</option>
                <option value="at_risk">{lang === 'fr' ? 'À risque' : 'At risk'}</option>
                <option value="churned">{lang === 'fr' ? 'Perdu' : 'Churned'}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Email</label>
              <input
                value={editClientForm.email}
                onChange={(e) => setEditClientForm({ ...editClientForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Ville' : 'City'}</label>
              <input
                value={editClientForm.city}
                onChange={(e) => setEditClientForm({ ...editClientForm, city: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingClient(null)}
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
