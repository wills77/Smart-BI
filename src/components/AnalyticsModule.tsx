import { useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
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
import { authFetch } from '../lib/firebase.ts';
import { exportDashboardExcel, exportDashboardPdf } from '../lib/export.ts';
import { formatCurrency, formatPercent } from '../lib/i18n.ts';
import type { DashboardPayload, Language } from '../types/bi.ts';

interface AnalyticsModuleProps {
  dashboard: DashboardPayload;
  companyId: number;
  lang: Language;
  dark: boolean;
}

type DimensionKey = 'timeline' | 'products' | 'clients' | 'departments';
type ChartKind = 'bar' | 'line' | 'pie';

const COLORS = ['#2563EB', '#059669', '#0F172A', '#D97706', '#DC2626', '#64748B'];

export function AnalyticsModule({ dashboard, companyId, lang, dark }: AnalyticsModuleProps) {
  const [dimension, setDimension] = useState<DimensionKey>('timeline');
  const [chartType, setChartType] = useState<ChartKind>('bar');
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>(['revenue', 'expenses', 'netProfit']);
  const [exportNote, setExportNote] = useState<string | null>(null);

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

  const metricOptions: Record<DimensionKey, Array<{ key: string; label: string; color: string }>> = {
    timeline: [
      { key: 'revenue', label: lang === 'fr' ? 'Chiffre d’affaires' : 'Revenue', color: '#2563EB' },
      { key: 'expenses', label: lang === 'fr' ? 'Dépenses' : 'Expenses', color: '#DC2626' },
      { key: 'netProfit', label: lang === 'fr' ? 'Bénéfice net' : 'Net Profit', color: '#059669' },
      { key: 'cashForecast', label: lang === 'fr' ? 'Trésorerie' : 'Cash', color: '#0F172A' },
    ],
    products: [
      { key: 'revenue', label: lang === 'fr' ? 'CA' : 'Revenue', color: '#2563EB' },
      { key: 'cost', label: lang === 'fr' ? 'Coût' : 'Cost', color: '#DC2626' },
      { key: 'profit', label: lang === 'fr' ? 'Marge brute' : 'Gross Profit', color: '#059669' },
    ],
    clients: [
      { key: 'revenue', label: lang === 'fr' ? 'CA Client' : 'Client Revenue', color: '#2563EB' },
      { key: 'avgBasket', label: lang === 'fr' ? 'Panier moyen' : 'Avg Basket', color: '#059669' },
    ],
    departments: [
      { key: 'payroll', label: lang === 'fr' ? 'Masse salariale' : 'Payroll', color: '#2563EB' },
      { key: 'avgProductivity', label: lang === 'fr' ? 'Productivité' : 'Productivity', color: '#059669' },
    ],
  };

  const handleDimensionChange = (next: DimensionKey) => {
    setDimension(next);
    setSelectedMetrics(metricOptions[next].slice(0, 2).map((m) => m.key));
  };

  const toggleMetric = (key: string) => {
    setSelectedMetrics((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key],
    );
  };

  const dataset: Array<Record<string, string | number>> =
    dimension === 'timeline'
      ? dashboard.series.filter((s) => !s.period.endsWith('*')).map((s) => ({ label: s.period, revenue: s.revenue, expenses: s.expenses, netProfit: s.netProfit, cashForecast: s.cashForecast }))
      : dimension === 'products'
        ? dashboard.salesByProduct.map((p) => ({ label: p.name.slice(0, 18), revenue: p.revenue, cost: p.cost, profit: p.profit }))
        : dimension === 'clients'
          ? dashboard.topClients.map((c) => ({ label: c.name.slice(0, 18), revenue: c.revenue, avgBasket: c.avgBasket }))
          : dashboard.departments.map((d) => ({ label: d.department, payroll: d.payroll, avgProductivity: d.avgProductivity }));

  const handleExport = async (kind: 'pdf' | 'excel') => {
    if (kind === 'pdf') {
      exportDashboardPdf(dashboard, lang);
    } else {
      exportDashboardExcel(dashboard, lang);
    }
    try {
      await authFetch('/api/reports', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          title: `Export ${kind.toUpperCase()} — ${dashboard.company.companyName}`,
          reportType: kind.toUpperCase(),
          periodLabel: `${dashboard.period.startDate} → ${dashboard.period.endDate}`,
          summary: `CA: ${formatCurrency(dashboard.kpis.revenue.value, ccy, lang)}, Marge: ${formatPercent(dashboard.kpis.profitMargin.value, lang)}`,
        }),
      });
    } catch {
      // non-blocking log
    }
    setExportNote(
      lang === 'fr'
        ? `Rapport ${kind.toUpperCase()} téléchargé et enregistré dans l’historique.`
        : `${kind.toUpperCase()} report downloaded and logged.`,
    );
    setTimeout(() => setExportNote(null), 4000);
  };

  const activeOpts = metricOptions[dimension];
  const primaryMetric = selectedMetrics[0] ?? activeOpts[0].key;

  return (
    <div className="space-y-6">
      {/* Builder Toolbar */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Constructeur d’analyses croisées' : 'Cross-Department Analytics Builder'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'fr' ? 'Sélectionnez une dimension, les indicateurs et le type de représentation graphique.' : 'Choose a dimension, metrics, and visualization type.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('excel')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF
            </button>
          </div>
        </div>

        {exportNote && (
          <div className="inline-flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <Download className="w-3.5 h-3.5" />
            {exportNote}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500">{lang === 'fr' ? 'Analyse croisée' : 'Dimension'}</div>
            <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  ['timeline', lang === 'fr' ? 'Finance & Temps' : 'Finance & Time'],
                  ['products', lang === 'fr' ? 'Ventes & Marges' : 'Sales & Margins'],
                  ['clients', lang === 'fr' ? 'Clients & CA' : 'Clients & Revenue'],
                  ['departments', lang === 'fr' ? 'RH & Productivité' : 'HR & Productivity'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleDimensionChange(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    dimension === k ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500">{lang === 'fr' ? 'Visualisation' : 'Chart type'}</div>
            <div className="flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  ['bar', lang === 'fr' ? 'Barres' : 'Bar'],
                  ['line', lang === 'fr' ? 'Courbes' : 'Line'],
                  ['pie', lang === 'fr' ? 'Secteurs' : 'Pie'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setChartType(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    chartType === k ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500">{lang === 'fr' ? 'Indicateurs actifs' : 'Active metrics'}</div>
            <div className="flex flex-wrap gap-2">
              {activeOpts.map((opt) => {
                const active = selectedMetrics.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleMetric(opt.key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Dynamic Chart */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart data={dataset}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {activeOpts
                  .filter((o) => selectedMetrics.includes(o.key))
                  .map((o) => (
                    <Bar key={o.key} dataKey={o.key} name={o.label} fill={o.color} radius={[4, 4, 0, 0]} />
                  ))}
              </BarChart>
            ) : chartType === 'line' ? (
              <LineChart data={dataset}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {activeOpts
                  .filter((o) => selectedMetrics.includes(o.key))
                  .map((o) => (
                    <Line key={o.key} type="monotone" dataKey={o.key} name={o.label} stroke={o.color} strokeWidth={2.2} dot={{ r: 3 }} />
                  ))}
              </LineChart>
            ) : (
              <PieChart>
                <Pie data={dataset} dataKey={primaryMetric} nameKey="label" innerRadius={60} outerRadius={110} paddingAngle={2}>
                  {dataset.map((entry, idx) => (
                    <Cell key={entry.label} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Comparative Cross-Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            {lang === 'fr' ? 'Synthèse croisée Ventes ↔ Stock' : 'Sales ↔ Inventory Summary'}
          </h3>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Valeur stock / CA période' : 'Inventory / Period Revenue'}</span>
              <span className="font-mono tabular-nums font-medium">
                {dashboard.kpis.revenue.value > 0
                  ? `${((dashboard.inventorySummary.totalValue / dashboard.kpis.revenue.value) * 100).toFixed(1)} %`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'CA potentiel en stock' : 'Potential Stock Revenue'}</span>
              <span className="font-mono tabular-nums font-medium">{formatCurrency(dashboard.inventorySummary.potentialRevenue, ccy, lang)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Trésorerie immobilisée (rotation lente)' : 'Slow-Moving Tied Capital'}</span>
              <span className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-400">{formatCurrency(dashboard.inventorySummary.slowMovingValue, ccy, lang)}</span>
            </div>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            {lang === 'fr' ? 'Synthèse croisée RH ↔ Rentabilité' : 'HR ↔ Profitability Summary'}
          </h3>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'CA moyen par employé (période)' : 'Revenue per Employee'}</span>
              <span className="font-mono tabular-nums font-medium">
                {dashboard.hrSummary.totalEmployees > 0
                  ? formatCurrency(dashboard.kpis.revenue.value / dashboard.hrSummary.totalEmployees, ccy, lang)
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Masse salariale mensuelle' : 'Monthly Payroll'}</span>
              <span className="font-mono tabular-nums font-medium">{formatCurrency(dashboard.hrSummary.monthlyPayroll, ccy, lang)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Productivité globale' : 'Avg Productivity'}</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">{dashboard.hrSummary.avgProductivity} / 100</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
