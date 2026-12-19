import { GoogleGenAI } from '@google/genai';
import type { AiAnalysisResponse, DashboardPayload, Language } from '../types/bi.ts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const analysisSchema = {
  type: 'object',
  properties: {
    answer: {
      type: 'string',
      description: 'Direct executive synthesis responding to the user question with exact cited figures.',
    },
    facts: {
      type: 'array',
      items: { type: 'string' },
      description: 'Observed factual statements backed directly by the provided database metrics.',
    },
    estimates: {
      type: 'array',
      items: { type: 'string' },
      description: 'Calculated estimates or projections clearly labeled as estimates, never guarantees.',
    },
    hypotheses: {
      type: 'array',
      items: { type: 'string' },
      description: 'Plausible hypotheses requiring executive verification (never stated as certainties).',
    },
    recommendations: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concrete, prioritized strategic or operational actions the executive can evaluate.',
    },
    chart: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        type: { type: 'string', enum: ['bar', 'line'] },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              value: { type: 'number' },
              unit: { type: 'string' },
            },
            required: ['label', 'value'],
          },
        },
      },
      required: ['title', 'type', 'data'],
    },
  },
  required: ['answer', 'facts', 'estimates', 'hypotheses', 'recommendations'],
};

export async function analyzeBusinessData(
  question: string,
  dashboard: DashboardPayload,
  lang: Language,
): Promise<AiAnalysisResponse> {
  const languageLabel = lang === 'fr' ? 'français' : 'English';
  const contextSnapshot = {
    company: {
      name: dashboard.company.companyName,
      industry: dashboard.company.industry,
      currency: dashboard.company.currency,
      isDemo: dashboard.company.isDemo,
    },
    period: dashboard.period,
    kpis: {
      revenue: dashboard.kpis.revenue.value,
      revenueChangePct: dashboard.kpis.revenue.changePct,
      netProfit: dashboard.kpis.netProfit.value,
      netProfitChangePct: dashboard.kpis.netProfit.changePct,
      expenses: dashboard.kpis.expenses.value,
      expensesChangePct: dashboard.kpis.expenses.changePct,
      profitMarginPct: dashboard.kpis.profitMargin.value,
      cashAvailable: dashboard.kpis.cashAvailable.value,
      ordersCount: dashboard.kpis.ordersCount.value,
      clientsCount: dashboard.kpis.clientsCount.value,
      growthRatePct: dashboard.kpis.growthRate.value,
      receivables: dashboard.kpis.receivables.value,
      payables: dashboard.kpis.payables.value,
      inventoryValue: dashboard.kpis.inventoryValue.value,
    },
    expensesByCategory: dashboard.expensesByCategory,
    topProducts: dashboard.salesByProduct.slice(0, 6),
    topClients: dashboard.topClients.slice(0, 6),
    departments: dashboard.departments,
    commercialSummary: dashboard.commercialSummary,
    hrSummary: dashboard.hrSummary,
    inventorySummary: dashboard.inventorySummary,
    anomalies: dashboard.anomalies,
    recentSeries: dashboard.series.slice(-6),
  };

  const systemInstruction = `You are a senior Chief Financial Officer & Business Intelligence advisor embedded in SMART BUSINESS INTELLIGENCE.
Respond strictly in ${languageLabel}.
CRITICAL EPISTEMIC RULES:
1. Never invent numbers or fabricate data missing from the JSON snapshot.
2. Clearly separate:
   - facts: verified figures from the provided data snapshot.
   - estimates: derived calculations or directional projections explicitly qualified as estimates.
   - hypotheses: plausible root-cause explanations that need human verification.
   - recommendations: concrete, actionable options for the executive (never pretend to execute decisions automatically).
3. Include a chart object whenever comparing categories, products, departments, or recent periods adds clarity.
4. Keep prose crisp, executive-ready, concise, and free of hype or filler.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: [
      {
        type: 'text',
        text: `Company BI snapshot (JSON):\n${JSON.stringify(contextSnapshot)}\n\nExecutive question:\n${question}`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: analysisSchema,
    },
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Réponse vide reçue de l’assistant IA.');
  }

  return JSON.parse(raw) as AiAnalysisResponse;
}
