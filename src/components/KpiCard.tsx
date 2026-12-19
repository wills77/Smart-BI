import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import type { KpiMetric, Language } from '../types/bi.ts';
import { formatPercent } from '../lib/i18n.ts';

interface KpiCardProps {
  label: string;
  formattedValue: string;
  previousLabel: string;
  metric: KpiMetric;
  lang: Language;
  onClick?: () => void;
}

export function KpiCard({ label, formattedValue, previousLabel, metric, lang, onClick }: KpiCardProps) {
  const isPositive = metric.status === 'positive';
  const isNegative = metric.status === 'negative';
  const isWarning = metric.status === 'warning';

  const statusText = isPositive
    ? lang === 'fr' ? 'Favorable' : 'Favorable'
    : isNegative
      ? lang === 'fr' ? 'Alerte' : 'Alert'
      : isWarning
        ? lang === 'fr' ? 'Vigilance' : 'Watch'
        : lang === 'fr' ? 'Stable' : 'Stable';

  const statusColor = isPositive
    ? 'text-emerald-700 dark:text-emerald-400'
    : isNegative
      ? 'text-red-700 dark:text-red-400'
      : isWarning
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-slate-600 dark:text-slate-400';

  const strokeColor = isPositive ? '#059669' : isNegative ? '#DC2626' : isWarning ? '#D97706' : '#2563EB';
  const chartData = (metric.sparkline.length ? metric.sparkline : [0, 0]).map((v, i) => ({ i, v }));

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
      className={`p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 transition-colors flex flex-col justify-between gap-4 ${onClick ? 'cursor-pointer hover:border-blue-400 dark:hover:border-blue-500' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-tight">{label}</span>
        <span className={`inline-flex items-center gap-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${statusColor}`}>
          {metric.changePct > 0.4 ? (
            <ArrowUpRight className="w-3.5 h-3.5" />
          ) : metric.changePct < -0.4 ? (
            <ArrowDownRight className="w-3.5 h-3.5" />
          ) : (
            <Minus className="w-3.5 h-3.5" />
          )}
          <span className="font-mono tabular-nums">{formatPercent(metric.changePct, lang, true)}</span>
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-2xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-white truncate">
            {formattedValue}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            <span className={`font-medium ${statusColor}`}>{statusText}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-mono tabular-nums">{previousLabel}</span>
          </div>
        </div>

        <div className="w-20 h-11 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
              <defs>
                <linearGradient id={`grad-${metric.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="v"
                stroke={strokeColor}
                strokeWidth={1.75}
                fill={`url(#grad-${metric.key})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
