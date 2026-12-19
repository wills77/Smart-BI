import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCurrency, formatPercent } from '../lib/i18n.ts';
import type { DashboardPayload, Language } from '../types/bi.ts';

interface DecisionCenterProps {
  dashboard: DashboardPayload;
  lang: Language;
  dark: boolean;
}

interface ScenarioParams {
  label: string;
  priceChangePct: number;
  volumeChangePct: number;
  expensesChangePct: number;
  extraHires: number;
  avgHireMonthlySalary: number;
}

export function DecisionCenterModule({ dashboard, lang, dark }: DecisionCenterProps) {
  const ccy = dashboard.company.currency;
  const [params, setParams] = useState<ScenarioParams>({
    label: lang === 'fr' ? 'Hausse des prix (+5 %)' : 'Price increase (+5%)',
    priceChangePct: 5,
    volumeChangePct: -2,
    expensesChangePct: 0,
    extraHires: 0,
    avgHireMonthlySalary: 4200,
  });

  const presets: ScenarioParams[] = [
    {
      label: lang === 'fr' ? 'Dépenses +10 %' : 'Expenses +10%',
      priceChangePct: 0,
      volumeChangePct: 0,
      expensesChangePct: 10,
      extraHires: 0,
      avgHireMonthlySalary: 4200,
    },
    {
      label: lang === 'fr' ? 'Prix +5 %' : 'Prices +5%',
      priceChangePct: 5,
      volumeChangePct: -1,
      expensesChangePct: 0,
      extraHires: 0,
      avgHireMonthlySalary: 4200,
    },
    {
      label: lang === 'fr' ? 'Réduire charges -8 %' : 'Cut costs -8%',
      priceChangePct: 0,
      volumeChangePct: 0,
      expensesChangePct: -8,
      extraHires: 0,
      avgHireMonthlySalary: 4200,
    },
    {
      label: lang === 'fr' ? 'Recruter 2 profils' : 'Hire 2 employees',
      priceChangePct: 0,
      volumeChangePct: 8,
      expensesChangePct: 0,
      extraHires: 2,
      avgHireMonthlySalary: 4200,
    },
    {
      label: lang === 'fr' ? 'Baisse ventes -15 %' : 'Sales drop -15%',
      priceChangePct: 0,
      volumeChangePct: -15,
      expensesChangePct: -3,
      extraHires: 0,
      avgHireMonthlySalary: 4200,
    },
  ];

  // Use annualized baseline (12 realized months) for crisp executive simulation
  const realized = dashboard.series.filter((s) => !s.period.endsWith('*'));
  const baseRevenue = realized.reduce((a, b) => a + b.revenue, 0);
  const baseExpenses = realized.reduce((a, b) => a + b.expenses, 0);
  const baseProfit = baseRevenue - baseExpenses;
  const baseMargin = baseRevenue > 0 ? (baseProfit / baseRevenue) * 100 : 0;

  const sim = useMemo(() => {
    const newRevenue = baseRevenue * (1 + params.priceChangePct / 100) * (1 + params.volumeChangePct / 100);
    const hireAnnualCost = params.extraHires * params.avgHireMonthlySalary * 12 * 1.42; // ~42% charges patronales FR estimées
    const newExpenses = baseExpenses * (1 + params.expensesChangePct / 100) + hireAnnualCost;
    const newProfit = newRevenue - newExpenses;
    const newMargin = newRevenue > 0 ? (newProfit / newRevenue) * 100 : 0;
    const profitDelta = newProfit - baseProfit;
    const cashAfter12m = dashboard.kpis.cashAvailable.value + profitDelta;

    const risks: string[] = [];
    const opportunities: string[] = [];
    if (params.priceChangePct >= 5) {
      risks.push(lang === 'fr' ? 'Risque d’attrition sur les clients PME sensibles au prix.' : 'Potential churn risk among price-sensitive SMB clients.');
      opportunities.push(lang === 'fr' ? 'Amélioration immédiate de la marge brute sans augmenter les coûts fixes.' : 'Immediate gross margin uplift with no added fixed cost.');
    }
    if (params.volumeChangePct <= -10) {
      risks.push(lang === 'fr' ? 'Compression forte de la trésorerie si les charges fixes restent rigides.' : 'Tighter cash runway if fixed expenses remain rigid.');
    }
    if (params.extraHires > 0) {
      risks.push(lang === 'fr' ? `Coût chargé estimé à ${formatCurrency(hireAnnualCost, ccy, lang)} / an (coef. 1,42).` : `Loaded annual payroll cost estimated at ${formatCurrency(hireAnnualCost, ccy, lang)}.`);
      opportunities.push(lang === 'fr' ? 'Capacité commerciale ou de livraison accrue pour absorber la croissance.' : 'Expanded delivery or sales capacity to support growth.');
    }
    if (params.expensesChangePct < 0) {
      risks.push(lang === 'fr' ? 'Une baisse excessive peut dégrader la qualité produit ou l’acquisition.' : 'Deep cuts may reduce product quality or acquisition pace.');
      opportunities.push(lang === 'fr' ? 'Dégage une marge de sécurité financière supplémentaire.' : 'Creates extra cash runway buffer.');
    }
    if (params.expensesChangePct > 0) {
      risks.push(lang === 'fr' ? 'Effet ciseau si le chiffre d’affaires ne progresse pas au même rythme.' : 'Margin squeeze if revenue does not scale proportionally.');
    }
    if (opportunities.length === 0) {
      opportunities.push(lang === 'fr' ? 'Permet de tester la résilience du modèle économique avant engagement.' : 'Stress-tests business resilience prior to committing capital.');
    }

    const recommendation =
      profitDelta >= 0
        ? lang === 'fr'
          ? `Impact financier positif estimé (+${formatCurrency(profitDelta, ccy, lang)} / an). Recommandation : valider les hypothèses de volume avec l’équipe commerciale et déployer par paliers.`
          : `Positive estimated profit impact (+${formatCurrency(profitDelta, ccy, lang)} / yr). Validate volume assumptions and roll out incrementally.`
        : lang === 'fr'
          ? `Impact financier défavorable estimé (${formatCurrency(profitDelta, ccy, lang)} / an). Recommandation : identifier des leviers compensatoires (marge, coûts variables) avant toute décision.`
          : `Negative estimated profit impact (${formatCurrency(profitDelta, ccy, lang)} / yr). Identify offsetting levers before committing.`;

    return { newRevenue, newExpenses, newProfit, newMargin, profitDelta, cashAfter12m, hireAnnualCost, risks, opportunities, recommendation };
  }, [baseRevenue, baseExpenses, baseProfit, params, dashboard.kpis.cashAvailable.value, ccy, lang]);

  const compareChart = [
    { metric: lang === 'fr' ? 'CA annuel' : 'Annual Revenue', current: Math.round(baseRevenue), scenario: Math.round(sim.newRevenue) },
    { metric: lang === 'fr' ? 'Dépenses' : 'Expenses', current: Math.round(baseExpenses), scenario: Math.round(sim.newExpenses) },
    { metric: lang === 'fr' ? 'Bénéfice net' : 'Net Profit', current: Math.round(baseProfit), scenario: Math.round(sim.newProfit) },
  ];

  const tickColor = dark ? '#94A3B8' : '#64748B';
  const gridStroke = dark ? '#1E293B' : '#E2E8F0';

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            DECISION CENTER — {lang === 'fr' ? 'Simulateur de scénarios stratégiques' : 'Strategic Scenario Simulator'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Ces projections sont des estimations mathématiques basées sur les 12 derniers mois réalisés. La décision finale appartient toujours à la direction.'
              : 'Projections are mathematical estimates based on trailing 12-month realized data. Final decisions remain strictly human-led.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setParams(p)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                params.label === p.label
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-700 dark:text-slate-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Controls */}
        <div className="xl:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Paramètres du scénario' : 'Scenario Controls'}
          </h3>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>{lang === 'fr' ? 'Variation des prix' : 'Price change'}</span>
              <span className="font-mono font-semibold">{params.priceChangePct > 0 ? `+${params.priceChangePct}` : params.priceChangePct} %</span>
            </div>
            <input type="range" min="-20" max="25" value={params.priceChangePct} onChange={(e) => setParams({ ...params, label: 'Personnalisé', priceChangePct: Number(e.target.value) })} className="w-full accent-blue-600" />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>{lang === 'fr' ? 'Variation des volumes de vente' : 'Sales volume change'}</span>
              <span className="font-mono font-semibold">{params.volumeChangePct > 0 ? `+${params.volumeChangePct}` : params.volumeChangePct} %</span>
            </div>
            <input type="range" min="-35" max="35" value={params.volumeChangePct} onChange={(e) => setParams({ ...params, label: 'Personnalisé', volumeChangePct: Number(e.target.value) })} className="w-full accent-blue-600" />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>{lang === 'fr' ? 'Variation des dépenses globales' : 'Expenses change'}</span>
              <span className="font-mono font-semibold">{params.expensesChangePct > 0 ? `+${params.expensesChangePct}` : params.expensesChangePct} %</span>
            </div>
            <input type="range" min="-25" max="30" value={params.expensesChangePct} onChange={(e) => setParams({ ...params, label: 'Personnalisé', expensesChangePct: Number(e.target.value) })} className="w-full accent-blue-600" />
          </label>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="block space-y-1">
              <span className="text-xs text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Recrutements' : 'New hires'}</span>
              <input type="number" min="0" max="20" value={params.extraHires} onChange={(e) => setParams({ ...params, label: 'Personnalisé', extraHires: Math.max(0, Number(e.target.value)) })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-slate-600 dark:text-slate-400">{lang === 'fr' ? 'Salaire brut / mois' : 'Gross / month'}</span>
              <input type="number" min="1500" max="15000" step="100" value={params.avgHireMonthlySalary} onChange={(e) => setParams({ ...params, label: 'Personnalisé', avgHireMonthlySalary: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
        </div>

        {/* Comparison Chart & Impact */}
        <div className="xl:col-span-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">{lang === 'fr' ? 'Impact résultat net' : 'Net Profit Impact'}</div>
              <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${sim.profitDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                {sim.profitDelta >= 0 ? '+' : ''}{formatCurrency(sim.profitDelta, ccy, lang)}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">{lang === 'fr' ? 'Marge estimée' : 'Simulated Margin'}</div>
              <div className="text-xl font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
                {formatPercent(sim.newMargin, lang)} <span className="text-xs text-slate-400">(vs {formatPercent(baseMargin, lang)})</span>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">{lang === 'fr' ? 'Trésorerie projetée' : 'Projected Cash'}</div>
              <div className="text-xl font-semibold font-mono tabular-nums mt-1 text-blue-700 dark:text-blue-400">
                {formatCurrency(sim.cashAfter12m, ccy, lang)}
              </div>
            </div>
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compareChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="metric" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(val) => formatCurrency(Number(val ?? 0), ccy, lang)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="current" name={lang === 'fr' ? 'Situation actuelle' : 'Current Baseline'} fill={dark ? '#475569' : '#94A3B8'} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="scenario" name={lang === 'fr' ? 'Scénario simulé' : 'Simulated Scenario'} fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Risks, Opportunities & Balanced Recommendation */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <h4 className="text-xs font-semibold text-red-700 dark:text-red-400">{lang === 'fr' ? 'Risques potentiels' : 'Potential Risks'}</h4>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
            {sim.risks.length ? sim.risks.map((r, i) => <li key={i}>{r}</li>) : <li>{lang === 'fr' ? 'Aucun risque majeur détecté.' : 'No major risk flagged.'}</li>}
          </ul>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <h4 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{lang === 'fr' ? 'Opportunités' : 'Opportunities'}</h4>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
            {sim.opportunities.map((o, i) => <li key={i}>{o}</li>)}
          </ul>
        </div>
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <h4 className="text-xs font-semibold text-blue-700 dark:text-blue-400">{lang === 'fr' ? 'Recommandation argumentée' : 'Executive Recommendation'}</h4>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{sim.recommendation}</p>
        </div>
      </div>
    </div>
  );
}
