import { useState } from 'react';
import { Send, Loader2, CheckCircle2, HelpCircle, TrendingUp, Lightbulb } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import type { AiAnalysisResponse, Language, PeriodPreset } from '../types/bi.ts';

interface AssistantModuleProps {
  companyId: number;
  preset: PeriodPreset;
  lang: Language;
  dark: boolean;
}

interface Turn {
  id: string;
  question: string;
  response: AiAnalysisResponse;
}

const PRESETS_FR = [
  'Quels sont nos produits les plus rentables ?',
  'Quelles dépenses pouvons-nous réduire ?',
  'Quels sont les risques financiers actuels ?',
  'Comment améliorer notre marge bénéficiaire ?',
  'Quel département réalise les meilleures performances ?',
  'Quelle est notre situation financière par rapport à la période précédente ?',
];

const PRESETS_EN = [
  'Which products are the most profitable?',
  'Which expenses can we reduce?',
  'What are our current financial risks?',
  'How can we improve our profit margin?',
  'Which department performs best?',
  'How does our financial position compare to the previous period?',
];

export function AssistantModule({ companyId, preset, lang, dark }: AssistantModuleProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);

  const presets = lang === 'fr' ? PRESETS_FR : PRESETS_EN;
  const tickColor = dark ? '#94A3B8' : '#64748B';
  const gridStroke = dark ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: dark ? '#0F172A' : '#FFFFFF',
    border: `1px solid ${dark ? '#334155' : '#E2E8F0'}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: dark ? '#F8FAFC' : '#0F172A',
  };

  const askQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    setQuestion('');
    try {
      const res = await authFetch('/api/assistant/analyze', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({ question: trimmed, preset, lang }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? (lang === 'fr' ? 'Erreur lors de l’analyse IA.' : 'AI analysis failed.'));
      }
      setTurns((prev) => [{ id: String(Date.now()), question: trimmed, response: json.analysis }, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Assistant IA d’aide à la décision' : 'AI Business Assistant'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Analyse vos données PostgreSQL réelles en distinguant explicitement les faits, les estimations, les hypothèses et les recommandations. Aucune donnée n’est inventée.'
              : 'Analyzes your real PostgreSQL metrics while explicitly separating facts, estimates, hypotheses, and recommendations.'}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(question);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              lang === 'fr'
                ? 'Ex. Pourquoi nos dépenses Cloud ont-elles augmenté ce mois-ci ?'
                : 'E.g. Why did our Cloud expenses increase this month?'
            }
            className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {lang === 'fr' ? 'Analyser' : 'Analyze'}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              disabled={loading}
              onClick={() => askQuestion(p)}
              className="px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
            >
              {p}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
      </div>

      {loading && (
        <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>{lang === 'fr' ? 'Analyse structurée des données de l’entreprise en cours...' : 'Analyzing live company metrics...'}</span>
        </div>
      )}

      {turns.length === 0 && !loading && (
        <div className="p-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <div className="text-sm font-medium text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Sélectionnez une question ou formulez votre propre analyse' : 'Pick a preset question or ask your own'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {lang === 'fr'
              ? 'Chaque réponse s’appuie uniquement sur les indicateurs calculés depuis votre base de données pour la période active.'
              : 'Every response relies exclusively on live database metrics computed for the active period.'}
          </p>
        </div>
      )}

      {turns.map((turn) => (
        <article key={turn.id} className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">{lang === 'fr' ? 'Question analysée' : 'Analyzed question'}</div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">{turn.question}</h3>
            <p className="text-sm text-slate-700 dark:text-slate-300 mt-3 leading-relaxed">{turn.response.answer}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                {lang === 'fr' ? 'Faits observés (données réelles)' : 'Observed Facts (Verified Data)'}
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {turn.response.facts.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>

            <div className="p-4 rounded-lg border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-300">
                <TrendingUp className="w-4 h-4" />
                {lang === 'fr' ? 'Estimations calculées' : 'Derived Estimates'}
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {turn.response.estimates.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>

            <div className="p-4 rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <HelpCircle className="w-4 h-4" />
                {lang === 'fr' ? 'Hypothèses à vérifier' : 'Hypotheses to Verify'}
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {turn.response.hypotheses.map((h, i) => <li key={i}>{h}</li>)}
              </ul>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                <Lightbulb className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                {lang === 'fr' ? 'Recommandations stratégiques' : 'Actionable Recommendations'}
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {turn.response.recommendations.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          </div>

          {turn.response.chart && turn.response.chart.data && turn.response.chart.data.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">{turn.response.chart.title}</h4>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  {turn.response.chart.type === 'line' ? (
                    <LineChart data={turn.response.chart.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line type="monotone" dataKey="value" stroke="#2563EB" strokeWidth={2} />
                    </LineChart>
                  ) : (
                    <BarChart data={turn.response.chart.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="value" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
