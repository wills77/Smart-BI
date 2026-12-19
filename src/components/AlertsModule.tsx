import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, RefreshCw } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { AlertRow, Language } from '../types/bi.ts';

interface AlertsModuleProps {
  companyId: number;
  lang: Language;
  onRefreshDashboard: () => void;
}

export function AlertsModule({ companyId, lang, onRefreshDashboard }: AlertsModuleProps) {
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [filter, setFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setError(null);
    try {
      const res = await authFetch('/api/alerts', { headers: { 'x-company-id': String(companyId) } });
      if (!res.ok) throw new Error('Erreur lors du chargement des alertes.');
      setAlerts((await res.json()).alerts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  }, [companyId]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await authFetch('/api/alerts/scan', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
      });
      if (res.ok) {
        const json = await res.json();
        setAlerts(json.alerts ?? []);
        onRefreshDashboard();
      }
    } finally {
      setScanning(false);
    }
  };

  const toggleRead = async (alert: AlertRow) => {
    await authFetch(`/api/alerts/${alert.id}`, {
      method: 'PATCH',
      headers: { 'x-company-id': String(companyId) },
      body: JSON.stringify({ isRead: !alert.isRead }),
    });
    await loadAlerts();
    onRefreshDashboard();
  };

  const filtered = filter === 'all' ? alerts : alerts.filter((a) => a.severity === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {(
            [
              ['all', lang === 'fr' ? 'Toutes' : 'All'],
              ['high', lang === 'fr' ? 'Critiques' : 'High'],
              ['medium', lang === 'fr' ? 'Vigilance' : 'Medium'],
              ['low', lang === 'fr' ? 'Info' : 'Low'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                filter === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleScan}
          disabled={scanning}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {lang === 'fr' ? 'Analyser les anomalies' : 'Scan Anomalies'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
            {lang === 'fr' ? 'Aucune alerte dans cette catégorie.' : 'No alerts in this category.'}
          </div>
        ) : (
          filtered.map((a) => {
            const sevColor =
              a.severity === 'high'
                ? 'text-red-700 dark:text-red-400'
                : a.severity === 'medium'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-blue-700 dark:text-blue-400';
            const sevLabel =
              a.severity === 'high'
                ? lang === 'fr' ? 'Priorité haute' : 'High priority'
                : a.severity === 'medium'
                  ? lang === 'fr' ? 'Vigilance' : 'Medium'
                  : lang === 'fr' ? 'Information' : 'Info';
            return (
              <div
                key={a.id}
                className={`p-5 rounded-xl border bg-white dark:bg-slate-900 transition-opacity ${
                  a.isRead ? 'border-slate-200 dark:border-slate-800 opacity-70' : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 max-w-3xl">
                    <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${sevColor}`} />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`font-semibold ${sevColor}`}>{sevLabel}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-500">{a.category}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-mono text-slate-500">{a.detectedDate}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{a.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{a.description}</p>
                      <p className="text-xs text-slate-800 dark:text-slate-200 pt-1">
                        <span className="font-semibold">{lang === 'fr' ? 'Action recommandée : ' : 'Recommended action: '}</span>
                        {a.recommendedAction}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRead(a)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {a.isRead ? (lang === 'fr' ? 'Non lu' : 'Mark unread') : (lang === 'fr' ? 'Marquer lu' : 'Mark read')}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
