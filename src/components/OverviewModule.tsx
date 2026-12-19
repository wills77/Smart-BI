import { useState } from 'react';
import { AlertTriangle, ArrowRight, Pencil, Plus, Trash2, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard } from './KpiCard.tsx';
import { CrudModal } from './CrudModal.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatCompact, formatCurrency, formatNumber, formatPercent } from '../lib/i18n.ts';
import type { AppModule, DashboardPayload, Language } from '../types/bi.ts';

interface OverviewModuleProps {
  data: DashboardPayload;
  companyId: number;
  lang: Language;
  dark: boolean;
  onNavigate: (mod: AppModule) => void;
  onRefreshDashboard: () => void;
}

const CHART_COLORS = ['#0F172A', '#2563EB', '#059669', '#D97706', '#DC2626', '#64748B'];

export function OverviewModule({ data, companyId, lang, dark, onNavigate, onRefreshDashboard }: OverviewModuleProps) {
  const [crudError, setCrudError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Product CRUD modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productForm, setProductForm] = useState({
    sku: '',
    name: '',
    category: 'Systèmes BI',
    unitPrice: '',
    unitCost: '',
    stockQty: '10',
    minStockQty: '5',
  });
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<number | null>(null);

  // Objective CRUD modal state
  const [objModalOpen, setObjModalOpen] = useState(false);
  const [editingObjId, setEditingObjId] = useState<number | null>(null);
  const [objForm, setObjForm] = useState({
    title: '',
    department: 'Commercial',
    metricKey: 'custom',
    targetValue: '',
    currentValue: '0',
    periodLabel: '2026',
  });
  const [confirmDeleteObjId, setConfirmDeleteObjId] = useState<number | null>(null);

  const openAddProduct = () => {
    setEditingProductId(null);
    setProductForm({ sku: `PRD-${Math.floor(100 + Math.random() * 899)}`, name: '', category: 'Systèmes BI', unitPrice: '', unitCost: '', stockQty: '10', minStockQty: '5' });
    setCrudError(null);
    setProductModalOpen(true);
  };

  const openEditProduct = async (productId: number, fallback: { name: string; category: string; revenue: number; cost: number; quantity: number }) => {
    setCrudError(null);
    setEditingProductId(productId);
    try {
      const res = await authFetch('/api/inventory', { headers: { 'x-company-id': String(companyId) } });
      if (res.ok) {
        const json = await res.json();
        const found = (json.products ?? []).find((x: { id: number }) => x.id === productId);
        if (found) {
          setProductForm({
            sku: found.sku,
            name: found.name,
            category: found.category,
            unitPrice: String(found.unitPrice),
            unitCost: String(found.unitCost),
            stockQty: String(found.stockQty),
            minStockQty: String(found.minStockQty),
          });
          setProductModalOpen(true);
          return;
        }
      }
    } catch {
      // fall back to row values
    }
    const unitPrice = fallback.quantity > 0 ? Math.round(fallback.revenue / fallback.quantity) : 0;
    const unitCost = fallback.quantity > 0 ? Math.round(fallback.cost / fallback.quantity) : 0;
    setProductForm({ sku: `PRD-${productId}`, name: fallback.name, category: fallback.category, unitPrice: String(unitPrice), unitCost: String(unitCost), stockQty: '10', minStockQty: '5' });
    setProductModalOpen(true);
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setCrudError(null);
    try {
      const payload = {
        sku: productForm.sku,
        name: productForm.name,
        category: productForm.category,
        unitPrice: Number(productForm.unitPrice),
        unitCost: Number(productForm.unitCost),
        stockQty: Math.max(0, Math.round(Number(productForm.stockQty))),
        minStockQty: Math.max(0, Math.round(Number(productForm.minStockQty))),
      };
      const res = await authFetch(editingProductId ? `/api/products/${editingProductId}` : '/api/products', {
        method: editingProductId ? 'PATCH' : 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur lors de la sauvegarde du produit.');
      }
      setProductModalOpen(false);
      onRefreshDashboard();
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (id: number) => {
    setCrudError(null);
    try {
      const res = await authFetch(`/api/products/${id}`, {
        method: 'DELETE',
        headers: { 'x-company-id': String(companyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Suppression impossible.');
      }
      setConfirmDeleteProductId(null);
      onRefreshDashboard();
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const openAddObjective = () => {
    setEditingObjId(null);
    setObjForm({ title: '', department: 'Commercial', metricKey: 'custom', targetValue: '', currentValue: '0', periodLabel: '2026' });
    setCrudError(null);
    setObjModalOpen(true);
  };

  const openEditObjective = (obj: DashboardPayload['objectives'][number]) => {
    setEditingObjId(obj.id);
    setObjForm({
      title: obj.title,
      department: obj.department,
      metricKey: obj.metricKey,
      targetValue: String(obj.targetValue),
      currentValue: String(obj.currentValue),
      periodLabel: obj.periodLabel,
    });
    setCrudError(null);
    setObjModalOpen(true);
  };

  const saveObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setCrudError(null);
    try {
      const payload = {
        title: objForm.title,
        department: objForm.department,
        metricKey: objForm.metricKey,
        targetValue: Number(objForm.targetValue),
        currentValue: Number(objForm.currentValue),
        periodLabel: objForm.periodLabel,
      };
      const res = await authFetch(editingObjId ? `/api/objectives/${editingObjId}` : '/api/objectives', {
        method: editingObjId ? 'PATCH' : 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur lors de la sauvegarde.');
      }
      setObjModalOpen(false);
      onRefreshDashboard();
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  };

  const deleteObjective = async (id: number) => {
    setCrudError(null);
    try {
      const res = await authFetch(`/api/objectives/${id}`, {
        method: 'DELETE',
        headers: { 'x-company-id': String(companyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Suppression impossible.');
      }
      setConfirmDeleteObjId(null);
      onRefreshDashboard();
    } catch (err) {
      setCrudError(err instanceof Error ? err.message : 'Erreur');
    }
  };
  const ccy = data.company.currency;
  const gridStroke = dark ? '#1E293B' : '#E2E8F0';
  const tickColor = dark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: dark ? '#0F172A' : '#FFFFFF',
    border: `1px solid ${dark ? '#334155' : '#E2E8F0'}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: dark ? '#F8FAFC' : '#0F172A',
  };

  const realized = data.series.filter((s) => !s.period.endsWith('*'));
  const prevPrefix = lang === 'fr' ? 'Préc.' : 'Prev.';

  return (
    <div className="space-y-8">
      {/* 10 Executive KPIs in a clean 2-row responsive grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <KpiCard
          label={lang === 'fr' ? "Chiffre d'affaires total" : 'Total Revenue'}
          formattedValue={formatCompact(data.kpis.revenue.value, ccy, lang)}
          previousLabel={`${prevPrefix} ${formatCompact(data.kpis.revenue.previousValue, ccy, lang)}`}
          metric={data.kpis.revenue}
          lang={lang}
          onClick={() => onNavigate('sales')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Bénéfice net' : 'Net Profit'}
          formattedValue={formatCompact(data.kpis.netProfit.value, ccy, lang)}
          previousLabel={`${prevPrefix} ${formatCompact(data.kpis.netProfit.previousValue, ccy, lang)}`}
          metric={data.kpis.netProfit}
          lang={lang}
          onClick={() => onNavigate('finance')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Dépenses totales' : 'Total Expenses'}
          formattedValue={formatCompact(data.kpis.expenses.value, ccy, lang)}
          previousLabel={`${prevPrefix} ${formatCompact(data.kpis.expenses.previousValue, ccy, lang)}`}
          metric={data.kpis.expenses}
          lang={lang}
          onClick={() => onNavigate('finance')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Marge bénéficiaire' : 'Profit Margin'}
          formattedValue={formatPercent(data.kpis.profitMargin.value, lang)}
          previousLabel={`${prevPrefix} ${formatPercent(data.kpis.profitMargin.previousValue, lang)}`}
          metric={data.kpis.profitMargin}
          lang={lang}
          onClick={() => onNavigate('finance')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Trésorerie disponible' : 'Available Cash'}
          formattedValue={formatCompact(data.kpis.cashAvailable.value, ccy, lang)}
          previousLabel={`${prevPrefix} ${formatCompact(data.kpis.cashAvailable.previousValue, ccy, lang)}`}
          metric={data.kpis.cashAvailable}
          lang={lang}
          onClick={() => onNavigate('finance')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Clients actifs' : 'Active Clients'}
          formattedValue={formatNumber(data.kpis.clientsCount.value, lang)}
          previousLabel={`${prevPrefix} ${formatNumber(data.kpis.clientsCount.previousValue, lang)}`}
          metric={data.kpis.clientsCount}
          lang={lang}
          onClick={() => onNavigate('sales')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Commandes' : 'Orders'}
          formattedValue={formatNumber(data.kpis.ordersCount.value, lang)}
          previousLabel={`${prevPrefix} ${formatNumber(data.kpis.ordersCount.previousValue, lang)}`}
          metric={data.kpis.ordersCount}
          lang={lang}
          onClick={() => onNavigate('sales')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Taux de croissance' : 'Growth Rate'}
          formattedValue={formatPercent(data.kpis.growthRate.value, lang, true)}
          previousLabel={lang === 'fr' ? 'Vs période préc.' : 'Vs prior period'}
          metric={data.kpis.growthRate}
          lang={lang}
          onClick={() => onNavigate('analytics')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Créances / Dettes' : 'Receivables / Payables'}
          formattedValue={`${formatCompact(data.kpis.receivables.value, ccy, lang)}`}
          previousLabel={`${lang === 'fr' ? 'Dettes' : 'Debt'} ${formatCompact(data.kpis.payables.value, ccy, lang)}`}
          metric={data.kpis.receivables}
          lang={lang}
          onClick={() => onNavigate('finance')}
        />
        <KpiCard
          label={lang === 'fr' ? 'Valeur du stock' : 'Inventory Value'}
          formattedValue={formatCompact(data.kpis.inventoryValue.value, ccy, lang)}
          previousLabel={`${data.inventorySummary.totalUnits} ${lang === 'fr' ? 'unités' : 'units'}`}
          metric={data.kpis.inventoryValue}
          lang={lang}
          onClick={() => onNavigate('inventory')}
        />
      </section>

      {/* Primary Charts Row */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Revenus, dépenses et bénéfice net' : 'Revenue, Expenses & Net Profit'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'fr' ? 'Évolution mensuelle réalisée sur les 12 derniers mois' : 'Realized monthly performance over the last 12 months'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              {lang === 'fr' ? 'Explorer en détail' : 'Explore deeper'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={realized} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="period" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name={lang === 'fr' ? 'Revenus' : 'Revenue'} fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name={lang === 'fr' ? 'Dépenses' : 'Expenses'} fill={dark ? '#475569' : '#94A3B8'} radius={[4, 4, 0, 0]} />
                <Bar dataKey="netProfit" name={lang === 'fr' ? 'Bénéfice net' : 'Net Profit'} fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-4 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Répartition des dépenses' : 'Expenses Breakdown'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            {lang === 'fr' ? 'Période sélectionnée par poste analytique' : 'Selected period by category'}
          </p>
          {data.expensesByCategory.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              {lang === 'fr' ? 'Aucune dépense sur cette période.' : 'No expenses in this period.'}
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.expensesByCategory}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {data.expensesByCategory.map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-3 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            {data.expensesByCategory.slice(0, 4).map((item, idx) => (
              <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white shrink-0">
                  {formatCurrency(item.value, ccy, lang)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Secondary Row: Cash Forecast + Detected Anomalies */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Prévisions de trésorerie (estimation à 3 mois)' : 'Cash Forecast (3-Month Estimate)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'fr' ? 'Les mois marqués * sont projetés sur la moyenne nette des 3 derniers mois.' : 'Months marked * are projected from the 3-month average net profit.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('decision')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Simuler un scénario' : 'Simulate scenario'}
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="period" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip contentStyle={tooltipStyle} formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                <Area
                  type="monotone"
                  dataKey="cashForecast"
                  name={lang === 'fr' ? 'Trésorerie' : 'Cash balance'}
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="url(#cashGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Anomalies et points d’attention' : 'Detected Anomalies'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'fr' ? 'Analyse statistique en direct sur vos données' : 'Live statistical checks on company records'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              {lang === 'fr' ? 'Tout voir' : 'View all'}
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {data.anomalies.length === 0 ? (
              <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 text-sm text-emerald-800 dark:text-emerald-300">
                {lang === 'fr'
                  ? 'Aucune anomalie critique détectée sur les données actuelles.'
                  : 'No critical anomalies detected in current records.'}
              </div>
            ) : (
              data.anomalies.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        item.severity === 'high' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{item.severity === 'high' ? (lang === 'fr' ? 'Priorité haute' : 'High') : (lang === 'fr' ? 'Vigilance' : 'Medium')}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="truncate">{item.title}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{item.detail}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Bottom Row: Objectives & Top Products (with CRUD) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Objectifs stratégiques' : 'Strategic Objectives'}
            </h2>
            <button
              type="button"
              onClick={openAddObjective}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Ajouter' : 'Add'}
            </button>
          </div>
          <div className="space-y-4">
            {data.objectives.map((obj) => {
              const pct = obj.targetValue > 0 ? Math.min(100, Math.round((obj.currentValue / obj.targetValue) * 100)) : 0;
              const isPctMetric = obj.metricKey === 'net_margin' || obj.metricKey === 'stock_availability';
              const isMoney = obj.metricKey === 'revenue';
              const currStr = isMoney ? formatCompact(obj.currentValue, ccy, lang) : isPctMetric ? `${obj.currentValue} %` : String(obj.currentValue);
              const targetStr = isMoney ? formatCompact(obj.targetValue, ccy, lang) : isPctMetric ? `${obj.targetValue} %` : String(obj.targetValue);
              return (
                <div key={obj.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {obj.title} <span className="text-slate-400">· {obj.periodLabel}</span>
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {currStr} / {targetStr} ({pct} %)
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditObjective(obj)}
                        aria-label={lang === 'fr' ? 'Modifier l’objectif' : 'Edit objective'}
                        className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteObjId === obj.id ? (
                        <button
                          type="button"
                          onClick={() => deleteObjective(obj.id)}
                          className="text-[11px] font-semibold text-red-600 hover:underline whitespace-nowrap"
                        >
                          {lang === 'fr' ? 'Confirmer' : 'Confirm'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteObjId(obj.id)}
                          aria-label={lang === 'fr' ? 'Supprimer l’objectif' : 'Delete objective'}
                          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${pct >= 85 ? 'bg-emerald-600' : pct >= 60 ? 'bg-blue-600' : 'bg-amber-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {data.objectives.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">
                {lang === 'fr' ? 'Aucun objectif défini.' : 'No objectives yet.'}
              </p>
            )}
          </div>
        </div>

        <div className="xl:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Produits les plus performants' : 'Top Performing Products'}
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={openAddProduct}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-500 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {lang === 'fr' ? 'Ajouter' : 'Add'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {lang === 'fr' ? 'Tout gérer' : 'Manage all'}
              </button>
            </div>
          </div>

          {crudError && (
            <div className="mb-3 p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {crudError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                  <th className="py-2.5 pr-4 font-medium">{lang === 'fr' ? 'Produit' : 'Product'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{lang === 'fr' ? 'Qté' : 'Qty'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{lang === 'fr' ? 'CA' : 'Revenue'}</th>
                  <th className="py-2.5 px-3 font-medium text-right">{lang === 'fr' ? 'Marge' : 'Margin'}</th>
                  <th className="py-2.5 pl-3 font-medium text-right">{lang === 'fr' ? 'Actions' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {data.salesByProduct.slice(0, 6).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-slate-900 dark:text-white">{p.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{p.category}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">{p.quantity}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">{formatCurrency(p.revenue, ccy, lang)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formatPercent(p.marginPct, lang)}</td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditProduct(p.id, p)}
                          aria-label={lang === 'fr' ? 'Modifier le produit' : 'Edit product'}
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteProductId === p.id ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => deleteProduct(p.id)}
                              className="px-2 py-1 text-[11px] font-semibold rounded bg-red-600 text-white hover:bg-red-500"
                            >
                              {lang === 'fr' ? 'OK' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProductId(null)}
                              className="px-1.5 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                            >
                              {lang === 'fr' ? 'Non' : 'No'}
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProductId(p.id)}
                            aria-label={lang === 'fr' ? 'Supprimer le produit' : 'Delete product'}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {data.salesByProduct.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'fr' ? 'Aucune vente sur la période sélectionnée.' : 'No sales for the selected period.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {/* Subtle orders trend line */}
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 h-24">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={realized}>
                <XAxis dataKey="period" hide />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="netProfit" name={lang === 'fr' ? 'Bénéfice mensuel' : 'Monthly net'} stroke="#059669" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Product Create / Edit Modal */}
      <CrudModal
        open={productModalOpen}
        title={
          editingProductId
            ? lang === 'fr' ? 'Modifier le produit' : 'Edit Product'
            : lang === 'fr' ? 'Ajouter un produit' : 'Add Product'
        }
        onClose={() => setProductModalOpen(false)}
      >
        <form onSubmit={saveProduct} className="space-y-3">
          {crudError && (
            <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {crudError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">SKU</span>
              <input required value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Catégorie' : 'Category'}</span>
              <input required value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Nom du produit' : 'Product name'}</span>
            <input required value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Prix de vente' : 'Unit price'}</span>
              <input required type="number" min="0" step="0.01" value={productForm.unitPrice} onChange={(e) => setProductForm({ ...productForm, unitPrice: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Coût unitaire' : 'Unit cost'}</span>
              <input required type="number" min="0" step="0.01" value={productForm.unitCost} onChange={(e) => setProductForm({ ...productForm, unitCost: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Stock actuel' : 'Stock qty'}</span>
              <input required type="number" min="0" value={productForm.stockQty} onChange={(e) => setProductForm({ ...productForm, stockQty: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Seuil minimum' : 'Min stock'}</span>
              <input required type="number" min="0" value={productForm.minStockQty} onChange={(e) => setProductForm({ ...productForm, minStockQty: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setProductModalOpen(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60">
              {saving ? (lang === 'fr' ? 'Enregistrement...' : 'Saving...') : (lang === 'fr' ? 'Enregistrer' : 'Save')}
            </button>
          </div>
        </form>
      </CrudModal>

      {/* Objective Create / Edit Modal */}
      <CrudModal
        open={objModalOpen}
        title={
          editingObjId
            ? lang === 'fr' ? 'Modifier l’objectif' : 'Edit Objective'
            : lang === 'fr' ? 'Nouvel objectif stratégique' : 'New Strategic Objective'
        }
        onClose={() => setObjModalOpen(false)}
      >
        <form onSubmit={saveObjective} className="space-y-3">
          {crudError && (
            <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {crudError}
            </div>
          )}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Intitulé' : 'Title'}</span>
            <input required value={objForm.title} onChange={(e) => setObjForm({ ...objForm, title: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Département' : 'Department'}</span>
              <input required value={objForm.department} onChange={(e) => setObjForm({ ...objForm, department: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Période' : 'Period'}</span>
              <input required value={objForm.periodLabel} onChange={(e) => setObjForm({ ...objForm, periodLabel: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Valeur cible' : 'Target value'}</span>
              <input required type="number" min="0.01" step="any" value={objForm.targetValue} onChange={(e) => setObjForm({ ...objForm, targetValue: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Valeur actuelle' : 'Current value'}</span>
              <input required type="number" min="0" step="any" value={objForm.currentValue} onChange={(e) => setObjForm({ ...objForm, currentValue: e.target.value })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setObjModalOpen(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60">
              {saving ? (lang === 'fr' ? 'Enregistrement...' : 'Saving...') : (lang === 'fr' ? 'Enregistrer' : 'Save')}
            </button>
          </div>
        </form>
      </CrudModal>
    </div>
  );
}
