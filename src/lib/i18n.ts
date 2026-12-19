import type { AppModule, Language, PeriodPreset, UserRole } from '../types/bi.ts';

export const MODULE_LABELS: Record<Language, Record<AppModule, string>> = {
  fr: {
    overview: 'Tableau de bord',
    finance: 'Finance',
    sales: 'Commercial & Clients',
    hr: 'Ressources humaines',
    inventory: 'Stock & Fournisseurs',
    analytics: 'Analyse & BI',
    assistant: 'Assistant IA',
    decision: 'Decision Center',
    alerts: 'Alertes',
    data: 'Données & Import',
    users: 'Utilisateurs & Rôles',
  },
  en: {
    overview: 'Dashboard',
    finance: 'Finance',
    sales: 'Sales & Clients',
    hr: 'Human Resources',
    inventory: 'Inventory & Suppliers',
    analytics: 'Analytics & BI',
    assistant: 'AI Assistant',
    decision: 'Decision Center',
    alerts: 'Alerts',
    data: 'Data & Import',
    users: 'Users & Roles',
  },
};

export const PERIOD_LABELS: Record<Language, Record<PeriodPreset, string>> = {
  fr: {
    today: "Aujourd'hui",
    week: 'Cette semaine',
    month: 'Ce mois',
    quarter: 'Ce trimestre',
    year: 'Cette année',
    custom: 'Personnalisée',
  },
  en: {
    today: 'Today',
    week: 'This week',
    month: 'This month',
    quarter: 'This quarter',
    year: 'This year',
    custom: 'Custom',
  },
};

export const ROLE_LABELS: Record<Language, Record<UserRole, string>> = {
  fr: {
    admin: 'Administrateur',
    director: 'Directeur',
    finance: 'Responsable financier',
    sales: 'Responsable commercial',
    hr: 'Responsable RH',
    inventory: 'Gestionnaire de stock',
  },
  en: {
    admin: 'Administrator',
    director: 'Director',
    finance: 'Finance Manager',
    sales: 'Sales Manager',
    hr: 'HR Manager',
    inventory: 'Inventory Manager',
  },
};

export const ROLE_ALLOWED_MODULES: Record<UserRole, AppModule[]> = {
  admin: ['overview', 'finance', 'sales', 'hr', 'inventory', 'analytics', 'assistant', 'decision', 'alerts', 'data', 'users'],
  director: ['overview', 'finance', 'sales', 'hr', 'inventory', 'analytics', 'assistant', 'decision', 'alerts'],
  finance: ['overview', 'finance', 'analytics', 'assistant', 'decision', 'alerts', 'data'],
  sales: ['overview', 'sales', 'analytics', 'assistant', 'alerts', 'data'],
  hr: ['overview', 'hr', 'analytics', 'assistant', 'alerts'],
  inventory: ['overview', 'inventory', 'analytics', 'assistant', 'alerts', 'data'],
};

export function formatCurrency(value: number, currency = 'EUR', lang: Language = 'fr'): string {
  return new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatCompact(value: number, currency = 'EUR', lang: Language = 'fr'): string {
  return new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatPercent(value: number, lang: Language = 'fr', showSign = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(safe);
  return `${showSign && safe > 0 ? '+' : ''}${formatted} %`;
}

export function formatNumber(value: number, lang: Language = 'fr'): string {
  return new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', {
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}
