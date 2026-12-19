import { useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { UploadCloud, Trash2, RotateCcw, Building2, CheckCircle2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { CompanyMembership, DashboardPayload, Language } from '../types/bi.ts';

interface DataModuleProps {
  dashboard: DashboardPayload;
  companyId: number;
  lang: Language;
  onRefreshAll: () => void;
  onCompanyCreated: (company: CompanyMembership) => void;
}

export function DataModule({ dashboard, companyId, lang, onRefreshAll, onCompanyCreated }: DataModuleProps) {
  const [target, setTarget] = useState<'sales' | 'expenses' | 'clients' | 'products' | 'employees'>('expenses');
  const [previewRows, setPreviewRows] = useState<Array<Record<string, unknown>>>([]);
  const [fileName, setFileName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newComp, setNewComp] = useState({ name: '', industry: 'Services', currency: 'EUR', cashBalance: '50000', seedDemo: false });
  const [settings, setSettings] = useState({
    name: dashboard.company.companyName,
    industry: dashboard.company.industry,
    cashBalance: String(dashboard.company.cashBalance),
  });

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      if (file.name.toLowerCase().endsWith('.csv')) {
        Papa.parse<Record<string, unknown>>(file, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            setPreviewRows((results.data ?? []).slice(0, 200));
          },
          error: () => setErrorMsg(lang === 'fr' ? 'Impossible de lire ce fichier CSV.' : 'Failed to parse CSV.'),
        });
      } else {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        setPreviewRows(rows.slice(0, 200));
      }
    } catch {
      setErrorMsg(lang === 'fr' ? 'Format de fichier non supporté.' : 'Unsupported file format.');
    }
  };

  const handleImport = async () => {
    if (!previewRows.length) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await authFetch('/api/import', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({ target, rows: previewRows }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Import failed');
      setStatusMsg(
        lang === 'fr'
          ? `${json.imported} ligne(s) importée(s), ${json.skipped} ignorée(s).`
          : `${json.imported} row(s) imported, ${json.skipped} skipped.`,
      );
      setPreviewRows([]);
      setFileName('');
      onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/companies/current', {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          name: settings.name,
          industry: settings.industry,
          cashBalance: Number(settings.cashBalance),
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Erreur');
      setStatusMsg(lang === 'fr' ? 'Paramètres de l’entreprise enregistrés.' : 'Company settings saved.');
      onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/companies', {
        method: 'POST',
        body: JSON.stringify({
          name: newComp.name,
          industry: newComp.industry,
          currency: newComp.currency,
          cashBalance: Number(newComp.cashBalance),
          seedDemo: newComp.seedDemo,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Erreur');
      setNewComp({ name: '', industry: 'Services', currency: 'EUR', cashBalance: '50000', seedDemo: false });
      onCompanyCreated(json);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  };

  const handleClearDemo = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/companies/current/clear-data', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
      });
      if (res.ok) {
        setStatusMsg(lang === 'fr' ? 'Données de démonstration supprimées. Vous pouvez saisir ou importer vos vraies données.' : 'Demo data cleared. Ready for real data.');
        onRefreshAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/companies/current/reset-demo', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
      });
      if (res.ok) {
        setStatusMsg(lang === 'fr' ? 'Jeu de démonstration Atelier Nord SAS rechargé.' : 'Demo dataset restored.');
        onRefreshAll();
      }
    } finally {
      setBusy(false);
    }
  };

  const columns = previewRows[0] ? Object.keys(previewRows[0]).slice(0, 6) : [];

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* CSV / Excel Importer */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Importation CSV et Excel' : 'CSV & Excel Data Import'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Chargez un fichier .csv ou .xlsx pour alimenter vos ventes, dépenses, clients, produits ou collaborateurs avec contrôle qualité automatique.'
              : 'Upload a .csv or .xlsx file to populate sales, expenses, clients, products, or employees with validation checks.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Table de destination' : 'Destination table'}</span>
            <select value={target} onChange={(e) => setTarget(e.target.value as typeof target)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="expenses">{lang === 'fr' ? 'Dépenses (label, category, amount, date)' : 'Expenses'}</option>
              <option value="sales">{lang === 'fr' ? 'Ventes (quantity, unitPrice, channel, date)' : 'Sales'}</option>
              <option value="clients">{lang === 'fr' ? 'Clients (name, segment, email, city)' : 'Clients'}</option>
              <option value="products">{lang === 'fr' ? 'Produits (sku, name, unitPrice, unitCost, stockQty)' : 'Products'}</option>
              <option value="employees">{lang === 'fr' ? 'Employés (fullName, department, position, monthlySalary)' : 'Employees'}</option>
            </select>
          </label>

          <label className="flex items-center justify-center gap-2 px-4 py-2 text-sm rounded-lg border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:border-blue-500 transition-colors">
            <UploadCloud className="w-4 h-4 text-blue-600" />
            <span className="truncate">{fileName || (lang === 'fr' ? 'Choisir .csv ou .xlsx' : 'Select .csv or .xlsx')}</span>
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFile} className="hidden" />
          </label>

          <button
            type="button"
            disabled={!previewRows.length || busy}
            onClick={handleImport}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {lang === 'fr' ? `Importer (${previewRows.length} lignes)` : `Import (${previewRows.length} rows)`}
          </button>
        </div>

        {previewRows.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60">
                <tr>
                  {columns.map((c) => <th key={c} className="px-3 py-2 text-left font-medium text-slate-600 dark:text-slate-300">{c}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {previewRows.slice(0, 5).map((r, idx) => (
                  <tr key={idx}>
                    {columns.map((c) => <td key={c} className="px-3 py-2 text-slate-700 dark:text-slate-300 font-mono">{String(r[c] ?? '')}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Company settings & Demo replacement */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <form onSubmit={handleSaveSettings} className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Paramètres de l’entreprise active' : 'Active Company Settings'}
          </h3>
          <input value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={settings.industry} onChange={(e) => setSettings({ ...settings, industry: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min="0" value={settings.cashBalance} onChange={(e) => setSettings({ ...settings, cashBalance: e.target.value })} placeholder="Trésorerie" className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800">
              {lang === 'fr' ? 'Enregistrer' : 'Save Settings'}
            </button>
            <button type="button" disabled={busy} onClick={handleResetDemo} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
              <RotateCcw className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Réinitialiser démo' : 'Reset Demo'}
            </button>
            <button type="button" disabled={busy} onClick={handleClearDemo} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30">
              <Trash2 className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Vider pour vraies données' : 'Clear for Real Data'}
            </button>
          </div>
        </form>

        <form onSubmit={handleCreateCompany} className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Créer une nouvelle entreprise (multi-sociétés)' : 'Create New Company'}
            </h3>
          </div>
          <input required placeholder={lang === 'fr' ? 'Nom de l’entreprise' : 'Company name'} value={newComp.name} onChange={(e) => setNewComp({ ...newComp, name: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-2 gap-3">
            <input placeholder={lang === 'fr' ? 'Secteur' : 'Industry'} value={newComp.industry} onChange={(e) => setNewComp({ ...newComp, industry: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={newComp.currency} onChange={(e) => setNewComp({ ...newComp, currency: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'XOF'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <input type="number" min="0" placeholder={lang === 'fr' ? 'Trésorerie initiale' : 'Initial cash'} value={newComp.cashBalance} onChange={(e) => setNewComp({ ...newComp, cashBalance: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={newComp.seedDemo} onChange={(e) => setNewComp({ ...newComp, seedDemo: e.target.checked })} />
            {lang === 'fr' ? 'Initialiser avec un jeu de démonstration' : 'Seed with demo dataset'}
          </label>
          <button type="submit" disabled={busy} className="w-full px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
            {lang === 'fr' ? 'Créer l’espace isolé' : 'Create Isolated Workspace'}
          </button>
        </form>
      </div>
    </div>
  );
}
