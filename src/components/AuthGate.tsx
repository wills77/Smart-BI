import { useState } from 'react';
import { BarChart3, ShieldCheck, Globe, Sun, Moon, ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';
import type { Language } from '../types/bi.ts';

interface AuthGateProps {
  lang: Language;
  onToggleLang: () => void;
  dark: boolean;
  onToggleDark: () => void;
}

export function AuthGate({ lang, onToggleLang, dark, onToggleDark }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign in failed:', err);
      setError(
        lang === 'fr'
          ? 'La connexion Google a été annulée ou bloquée. Veuillez réessayer.'
          : 'Google sign-in was cancelled or blocked. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left executive architectural visual */}
      <div className="relative hidden lg:flex lg:col-span-7 overflow-hidden bg-slate-900 items-stretch">
        <img
          src="/src/assets/images/login_executive_backdrop_1797703911402.jpg"
          alt="Atrium architectural moderne SMART BUSINESS INTELLIGENCE"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/30" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div className="flex items-center gap-3 text-white">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight whitespace-nowrap">SMART BUSINESS INTELLIGENCE</span>
          </div>

          <div className="max-w-xl space-y-6">
            <h1 className="text-4xl font-semibold tracking-tight leading-tight text-white [text-wrap:balance]">
              {lang === 'fr'
                ? "Pilotez la performance de votre entreprise depuis des données fiables."
                : 'Steer company performance with unified, reliable intelligence.'}
            </h1>
            <p className="text-base text-slate-200 leading-relaxed">
              {lang === 'fr'
                ? 'Centralisez finance, ventes, ressources humaines, stocks et simulations stratégiques dans un espace sécurisé multi-entreprises avec assistant analytique IA.'
                : 'Unify finance, sales, HR, inventory, and strategic scenario modeling inside a secure multi-company workspace with an AI analytical assistant.'}
            </p>
            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/15 text-white">
              <div>
                <div className="text-2xl font-semibold font-mono tabular-nums">10+</div>
                <div className="text-xs text-slate-300 mt-1">{lang === 'fr' ? 'Modules métiers' : 'Business modules'}</div>
              </div>
              <div>
                <div className="text-2xl font-semibold font-mono tabular-nums">6</div>
                <div className="text-xs text-slate-300 mt-1">{lang === 'fr' ? 'Rôles & permissions' : 'RBAC roles'}</div>
              </div>
              <div>
                <div className="text-2xl font-semibold font-mono tabular-nums">PostgreSQL</div>
                <div className="text-xs text-slate-300 mt-1">{lang === 'fr' ? 'Données persistantes' : 'Persistent storage'}</div>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400">
            {lang === 'fr'
              ? 'Architecture sécurisée multi-entreprises · Isolation stricte par organisation'
              : 'Secure multi-company architecture · Strict tenant isolation'}
          </div>
        </div>
      </div>

      {/* Right authentication panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-8 sm:p-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm tracking-tight">SMART BI</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onToggleLang}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'EN' : 'FR'}
            </button>
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={dark ? 'Mode clair' : 'Mode sombre'}
              className="p-2 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="w-full max-w-sm mx-auto space-y-8 py-12">
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Accéder à votre espace' : 'Sign in to your workspace'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {lang === 'fr'
                ? 'Connectez-vous pour piloter vos indicateurs, explorer le jeu de démonstration Atelier Nord SAS ou importer vos propres données.'
                : 'Sign in to explore live metrics, test the Atelier Nord SAS demo dataset, or import your own company data.'}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <span>
              {loading
                ? lang === 'fr' ? 'Connexion en cours...' : 'Signing in...'
                : lang === 'fr' ? 'Continuer avec Google' : 'Continue with Google'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span>
                {lang === 'fr'
                  ? 'Chaque entreprise dispose de son propre espace isolé en base PostgreSQL. Un jeu de démonstration est créé au premier accès pour tester immédiatement toutes les fonctions.'
                  : 'Every organization runs in an isolated PostgreSQL workspace. A clearly labeled demo dataset is provisioned on first login so every module works immediately.'}
              </span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} SMART BUSINESS INTELLIGENCE
        </div>
      </div>
    </div>
  );
}
