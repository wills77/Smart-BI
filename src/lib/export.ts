import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { DashboardPayload, Language } from '../types/bi.ts';
import { formatCurrency, formatPercent } from './i18n.ts';

export function exportDashboardExcel(dashboard: DashboardPayload, lang: Language) {
  const wb = XLSX.utils.book_new();
  const ccy = dashboard.company.currency;

  const kpiRows = [
    { Indicateur: lang === 'fr' ? "Chiffre d'affaires" : 'Revenue', Valeur: dashboard.kpis.revenue.value, Variation_pct: dashboard.kpis.revenue.changePct, Devise: ccy },
    { Indicateur: lang === 'fr' ? 'Bénéfice net' : 'Net Profit', Valeur: dashboard.kpis.netProfit.value, Variation_pct: dashboard.kpis.netProfit.changePct, Devise: ccy },
    { Indicateur: lang === 'fr' ? 'Dépenses totales' : 'Total Expenses', Valeur: dashboard.kpis.expenses.value, Variation_pct: dashboard.kpis.expenses.changePct, Devise: ccy },
    { Indicateur: lang === 'fr' ? 'Marge bénéficiaire (%)' : 'Profit Margin (%)', Valeur: dashboard.kpis.profitMargin.value, Variation_pct: dashboard.kpis.profitMargin.changePct, Devise: '%' },
    { Indicateur: lang === 'fr' ? 'Trésorerie disponible' : 'Available Cash', Valeur: dashboard.kpis.cashAvailable.value, Variation_pct: dashboard.kpis.cashAvailable.changePct, Devise: ccy },
    { Indicateur: lang === 'fr' ? 'Clients actifs' : 'Active Clients', Valeur: dashboard.kpis.clientsCount.value, Variation_pct: dashboard.kpis.clientsCount.changePct, Devise: 'count' },
    { Indicateur: lang === 'fr' ? 'Commandes' : 'Orders', Valeur: dashboard.kpis.ordersCount.value, Variation_pct: dashboard.kpis.ordersCount.changePct, Devise: 'count' },
    { Indicateur: lang === 'fr' ? 'Créances clients' : 'Receivables', Valeur: dashboard.kpis.receivables.value, Variation_pct: dashboard.kpis.receivables.changePct, Devise: ccy },
    { Indicateur: lang === 'fr' ? 'Dettes fournisseurs' : 'Payables', Valeur: dashboard.kpis.payables.value, Variation_pct: dashboard.kpis.payables.changePct, Devise: ccy },
    { Indicateur: lang === 'fr' ? 'Valeur du stock' : 'Inventory Value', Valeur: dashboard.kpis.inventoryValue.value, Variation_pct: dashboard.kpis.inventoryValue.changePct, Devise: ccy },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), 'KPIs');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dashboard.series), 'Chronologie');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dashboard.salesByProduct), 'Produits');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dashboard.topClients), 'Clients');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dashboard.departments), 'RH');

  const safeName = dashboard.company.companyName.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `SBI_Rapport_${safeName}_${dashboard.period.endDate}.xlsx`);
}

export function exportDashboardPdf(dashboard: DashboardPayload, lang: Language) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const ccy = dashboard.company.currency;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('SMART BUSINESS INTELLIGENCE', 40, 36);
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `${dashboard.company.companyName}  ·  ${dashboard.period.startDate} → ${dashboard.period.endDate}${dashboard.company.isDemo ? '  (Données de démonstration)' : ''}`,
    40,
    56,
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.text(lang === 'fr' ? 'Synthèse des indicateurs clés (KPI)' : 'Key Performance Indicators Summary', 40, 108);

  autoTable(doc, {
    startY: 120,
    head: [[lang === 'fr' ? 'Indicateur' : 'Metric', lang === 'fr' ? 'Valeur' : 'Value', lang === 'fr' ? 'Évolution' : 'Change']],
    body: [
      [lang === 'fr' ? "Chiffre d'affaires" : 'Revenue', formatCurrency(dashboard.kpis.revenue.value, ccy, lang), formatPercent(dashboard.kpis.revenue.changePct, lang, true)],
      [lang === 'fr' ? 'Bénéfice net' : 'Net Profit', formatCurrency(dashboard.kpis.netProfit.value, ccy, lang), formatPercent(dashboard.kpis.netProfit.changePct, lang, true)],
      [lang === 'fr' ? 'Dépenses totales' : 'Total Expenses', formatCurrency(dashboard.kpis.expenses.value, ccy, lang), formatPercent(dashboard.kpis.expenses.changePct, lang, true)],
      [lang === 'fr' ? 'Marge bénéficiaire' : 'Profit Margin', formatPercent(dashboard.kpis.profitMargin.value, lang), formatPercent(dashboard.kpis.profitMargin.changePct, lang, true)],
      [lang === 'fr' ? 'Trésorerie disponible' : 'Available Cash', formatCurrency(dashboard.kpis.cashAvailable.value, ccy, lang), formatPercent(dashboard.kpis.cashAvailable.changePct, lang, true)],
      [lang === 'fr' ? 'Créances clients' : 'Receivables', formatCurrency(dashboard.kpis.receivables.value, ccy, lang), '—'],
      [lang === 'fr' ? 'Dettes fournisseurs' : 'Payables', formatCurrency(dashboard.kpis.payables.value, ccy, lang), '—'],
      [lang === 'fr' ? 'Valeur du stock' : 'Inventory Value', formatCurrency(dashboard.kpis.inventoryValue.value, ccy, lang), '—'],
    ],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42] },
    styles: { fontSize: 9 },
  });

  const afterKpiY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 320;
  doc.setFontSize(12);
  doc.text(lang === 'fr' ? 'Performance par produit' : 'Product Performance', 40, afterKpiY + 26);

  autoTable(doc, {
    startY: afterKpiY + 38,
    head: [[lang === 'fr' ? 'Produit' : 'Product', lang === 'fr' ? 'Catégorie' : 'Category', lang === 'fr' ? 'CA' : 'Revenue', lang === 'fr' ? 'Marge' : 'Margin']],
    body: dashboard.salesByProduct.slice(0, 8).map((p) => [
      p.name,
      p.category,
      formatCurrency(p.revenue, ccy, lang),
      formatPercent(p.marginPct, lang),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [37, 99, 235] },
    styles: { fontSize: 8.5 },
  });

  const safeName = dashboard.company.companyName.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`SBI_Rapport_${safeName}_${dashboard.period.endDate}.pdf`);
}
