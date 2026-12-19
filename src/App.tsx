import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Boxes,
  Compass,
  Database,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import { MODULE_LABELS, PERIOD_LABELS, ROLE_ALLOWED_MODULES, ROLE_LABELS } from './lib/i18n.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { OverviewModule } from './components/OverviewModule.tsx';
import { FinanceModule } from './components/FinanceModule.tsx';
import { SalesModule } from './components/SalesModule.tsx';
import { HrModule } from './components/HrModule.tsx';
import { InventoryModule } from './components/InventoryModule.tsx';
import { AnalyticsModule } from './components/AnalyticsModule.tsx';
import { AssistantModule } from './components/AssistantModule.tsx';
import { DecisionCenterModule } from './components/DecisionCenterModule.tsx';
import { AlertsModule } from './components/AlertsModule.tsx';
import { DataModule } from './components/DataModule.tsx';
import { UsersModule } from './components/UsersModule.tsx';
import type { AppModule, CompanyMembership, DashboardPayload, Language, PeriodPreset } from './types/bi.ts';

const NAV_ITEMS: Array<{ id: AppModule; icon: typeof LayoutDashboard }> = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'finance', icon: Wallet },
  { id: 'sales', icon: TrendingUp },
  { id: 'hr', icon: Users },
  { id: 'inventory', icon: Boxes },
  { id: 'analytics', icon: Activity },
  { id: 'assistant', icon: Bot },
  { id: 'decision', icon: Compass },
  { id: 'alerts', icon: AlertTriangle },
  { id: 'data', icon: Database },
  { id: 'users', icon: ShieldCheck },
];

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [lang, setLang] = useState<Language>(() => (localStorage.getItem('sbi_lang') === 'en' ? 'en' : 'fr'));
  const [dark, setDark] = useState<boolean>(() => localStorage.getItem('sbi_theme') === 'dark');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [companies, setCompanies] = useState<CompanyMembership[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<number | null>(null);
  const [activeModule, setActiveModule] = useState<AppModule>('overview');

  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 45);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('sbi_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('sbi_lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (!u) {
        setCompanies([]);
        setActiveCompanyId(null);
        setDashboard(null);
      }
    });
    return () => unsub();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!firebaseUser) return;
    setDashError(null);
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Impossible de charger votre profil.');
      }
      const json = await res.json();
      const list: CompanyMembership[] = json.companies ?? [];
      setCompanies(list);
      if (list.length > 0 && (!activeCompanyId || !list.some((c) => c.companyId === activeCompanyId))) {
        setActiveCompanyId(list[0].companyId);
      }
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Erreur réseau');
    }
  }, [firebaseUser, activeCompanyId]);

  useEffect(() => {
    if (firebaseUser) {
      loadProfile();
    }
  }, [firebaseUser, loadProfile]);

  const loadDashboard = useCallback(async () => {
    if (!firebaseUser || !activeCompanyId) return;
    setLoadingDash(true);
    setDashError(null);
    try {
      const params = new URLSearchParams({ preset });
      if (preset === 'custom') {
        params.set('start', customStart);
        params.set('end', customEnd);
      }
      const res = await authFetch(`/api/dashboard?${params.toString()}`, {
        headers: { 'x-company-id': String(activeCompanyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? 'Erreur lors du calcul des indicateurs.');
      }
      const json: DashboardPayload = await res.json();
      setDashboard(json);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setLoadingDash(false);
    }
  }, [firebaseUser, activeCompanyId, preset, customStart, customEnd]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        {lang === 'fr' ? 'Chargement de votre espace...' : 'Loading workspace...'}
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AuthGate
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'fr' ? 'en' : 'fr'))}
        dark={dark}
        onToggleDark={() => setDark((d) => !d)}
      />
    );
  }

  const activeCompany = companies.find((c) => c.companyId === activeCompanyId) ?? companies[0];
  const currentRole = activeCompany?.role ?? 'director';
  const allowedModules = ROLE_ALLOWED_MODULES[currentRole] ?? ROLE_ALLOWED_MODULES.director;
  const visibleNav = NAV_ITEMS.filter((item) => allowedModules.includes(item.id));

  const safeModule: AppModule = allowedModules.includes(activeModule) ? activeModule : 'overview';

  const handleSelectCompany = (id: number) => {
    setActiveCompanyId(id);
    setActiveModule('overview');
  };

  const handleCompanyCreated = (company: CompanyMembership) => {
    setCompanies((prev) => [...prev, company]);
    setActiveCompanyId(company.companyId);
    setActiveModule('overview');
  };

  const avatarSrc = firebaseUser.photoURL || '/src/assets/images/avatar_director_1797703910503.jpg';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Midnight Blue Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm tracking-tight truncate">SMART BI</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-Company Switcher */}
        {companies.length > 0 && (
          <div className="px-4 py-3 border-b border-slate-800">
            <label className="block text-[11px] font-medium text-slate-400 mb-1.5">
              {lang === 'fr' ? 'Entreprise active' : 'Active company'}
            </label>
            <select
              value={activeCompanyId ?? ''}
              onChange={(e) => handleSelectCompany(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {companies.map((c) => (
                <option key={c.companyId} value={c.companyId}>
                  {c.companyName}{c.isDemo ? ' (Démo)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map(({ id, icon: Icon }) => {
            const active = safeModule === id;
            const unread = id === 'alerts' ? (dashboard?.unreadAlertsCount ?? 0) : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveModule(id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{MODULE_LABELS[lang][id]}</span>
                </span>
                {unread > 0 && (
                  <span className="font-mono text-[11px] tabular-nums opacity-90 shrink-0">{unread}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Profile Footer */}
        <div className="p-4 border-t border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={avatarSrc}
              alt={firebaseUser.displayName || 'Profil dirigeant'}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-700"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {firebaseUser.displayName || firebaseUser.email?.split('@')[0]}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {ROLE_LABELS[lang][currentRole]}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {lang === 'fr' ? 'Déconnexion' : 'Sign out'}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-white truncate">
              {MODULE_LABELS[lang][safeModule]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'fr' ? 'en' : 'fr'))}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'EN' : 'FR'}
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? 'Activer le mode clair' : 'Activer le mode sombre'}
              className="p-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] w-full mx-auto">
          {/* Demo Dataset Clear Banner */}
          {dashboard?.company.isDemo && (
            <div className="px-4 py-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900 dark:text-blue-200">
              <span>
                <span className="font-semibold">
                  {lang === 'fr' ? 'Jeu de données de démonstration actif' : 'Demo dataset active'}
                </span>
                {' · '}
                {dashboard.company.companyName} —{' '}
                {lang === 'fr'
                  ? 'Toutes les données sont enregistrées en base PostgreSQL et modifiables.'
                  : 'All records are persisted in PostgreSQL and fully editable.'}
              </span>
              {allowedModules.includes('data') && (
                <button
                  type="button"
                  onClick={() => setActiveModule('data')}
                  className="font-semibold underline hover:text-blue-700 dark:hover:text-blue-300 whitespace-nowrap"
                >
                  {lang === 'fr' ? 'Importer mes vraies données' : 'Import real data'}
                </button>
              )}
            </div>
          )}

          {/* Global Interactive Period Filter Bar */}
          {['overview', 'finance', 'sales', 'analytics', 'assistant', 'decision'].includes(safeModule) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                {(['today', 'week', 'month', 'quarter', 'year', 'custom'] as PeriodPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPreset(p)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      preset === p
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {PERIOD_LABELS[lang][p]}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {preset === 'custom' && (
                  <>
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <span className="text-xs text-slate-400">→</span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </>
                )}
                {dashboard && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {dashboard.period.startDate} → {dashboard.period.endDate}
                  </span>
                )}
                <button
                  type="button"
                  onClick={loadDashboard}
                  aria-label={lang === 'fr' ? 'Actualiser' : 'Refresh'}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDash ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
          )}

          {dashError && (
            <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 flex flex-wrap items-center justify-between gap-3 text-sm text-red-700 dark:text-red-300">
              <span>{dashError}</span>
              <button
                type="button"
                onClick={loadDashboard}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40"
              >
                {lang === 'fr' ? 'Réessayer' : 'Retry'}
              </button>
            </div>
          )}

          {/* Skeleton loading */}
          {!dashboard && loadingDash && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 animate-pulse">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="h-32 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
              ))}
            </div>
          )}

          {/* Active Module Render */}
          {dashboard && activeCompanyId && (
            <>
              {safeModule === 'overview' && (
                <OverviewModule
                  data={dashboard}
                  companyId={activeCompanyId}
                  lang={lang}
                  dark={dark}
                  onNavigate={setActiveModule}
                  onRefreshDashboard={loadDashboard}
                />
              )}
              {safeModule === 'finance' && (
                <FinanceModule
                  dashboard={dashboard}
                  companyId={activeCompanyId}
                  lang={lang}
                  dark={dark}
                  onRefreshDashboard={loadDashboard}
                />
              )}
              {safeModule === 'sales' && (
                <SalesModule
                  dashboard={dashboard}
                  companyId={activeCompanyId}
                  lang={lang}
                  dark={dark}
                  onRefreshDashboard={loadDashboard}
                />
              )}
              {safeModule === 'hr' && (
                <HrModule
                  dashboard={dashboard}
                  companyId={activeCompanyId}
                  lang={lang}
                  dark={dark}
                  onRefreshDashboard={loadDashboard}
                />
              )}
              {safeModule === 'inventory' && (
                <InventoryModule
                  dashboard={dashboard}
                  companyId={activeCompanyId}
                  lang={lang}
                  onRefreshDashboard={loadDashboard}
                />
              )}
              {safeModule === 'analytics' && (
                <AnalyticsModule dashboard={dashboard} companyId={activeCompanyId} lang={lang} dark={dark} />
              )}
              {safeModule === 'assistant' && (
                <AssistantModule companyId={activeCompanyId} preset={preset} lang={lang} dark={dark} />
              )}
              {safeModule === 'decision' && (
                <DecisionCenterModule dashboard={dashboard} lang={lang} dark={dark} />
              )}
              {safeModule === 'alerts' && (
                <AlertsModule companyId={activeCompanyId} lang={lang} onRefreshDashboard={loadDashboard} />
              )}
              {safeModule === 'data' && (
                <DataModule
                  dashboard={dashboard}
                  companyId={activeCompanyId}
                  lang={lang}
                  onRefreshAll={() => {
                    loadProfile();
                    loadDashboard();
                  }}
                  onCompanyCreated={handleCompanyCreated}
                />
              )}
              {safeModule === 'users' && (
                <UsersModule companyId={activeCompanyId} currentRole={currentRole} lang={lang} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
