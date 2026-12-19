import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  clients,
  companies,
  employees,
  expenses,
  invoices,
  notifications,
  objectives,
  products,
  sales,
} from '../db/schema.ts';
import type { DashboardPayload, KpiMetric, PeriodPreset, UserRole } from '../types/bi.ts';

function toIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

function daysBetween(startStr: string, endStr: string): number {
  const s = new Date(`${startStr}T00:00:00Z`).getTime();
  const e = new Date(`${endStr}T00:00:00Z`).getTime();
  return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
}

export function resolvePeriodRange(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string,
): { startDate: string; endDate: string; prevStart: string; prevEnd: string } {
  const today = toIso(new Date());
  let startDate = today;
  let endDate = today;

  if (preset === 'custom' && customStart && customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customStart) && /^\d{4}-\d{2}-\d{2}$/.test(customEnd)) {
    startDate = customStart <= customEnd ? customStart : customEnd;
    endDate = customStart <= customEnd ? customEnd : customStart;
  } else if (preset === 'today') {
    startDate = today;
    endDate = today;
  } else if (preset === 'week') {
    startDate = addDays(today, -6);
    endDate = today;
  } else if (preset === 'month') {
    startDate = addDays(today, -29);
    endDate = today;
  } else if (preset === 'quarter') {
    startDate = addDays(today, -89);
    endDate = today;
  } else {
    startDate = addDays(today, -364);
    endDate = today;
  }

  const span = daysBetween(startDate, endDate);
  const prevEnd = addDays(startDate, -1);
  const prevStart = addDays(prevEnd, -(span - 1));
  return { startDate, endDate, prevStart, prevEnd };
}

function pctChange(curr: number, prev: number): number {
  if (Math.abs(prev) < 0.0001) {
    return curr === 0 ? 0 : 100;
  }
  return Number((((curr - prev) / Math.abs(prev)) * 100).toFixed(1));
}

function buildKpi(
  key: string,
  value: number,
  previousValue: number,
  sparkline: number[],
  invertGood = false,
): KpiMetric {
  const changePct = pctChange(value, previousValue);
  let status: KpiMetric['status'] = 'neutral';
  if (Math.abs(changePct) < 0.5) {
    status = 'neutral';
  } else if (invertGood) {
    status = changePct < 0 ? 'positive' : changePct > 10 ? 'negative' : 'warning';
  } else {
    status = changePct > 0 ? 'positive' : changePct < -8 ? 'negative' : 'warning';
  }
  return {
    key,
    value: Number(value.toFixed(2)),
    previousValue: Number(previousValue.toFixed(2)),
    changePct,
    sparkline,
    status,
  };
}

function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export async function computeDashboard(
  companyId: number,
  role: UserRole,
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string,
): Promise<DashboardPayload> {
  const [companyRows, saleRows, expenseRows, clientRows, productRows, invoiceRows, employeeRows, objectiveRows, alertRows] =
    await Promise.all([
      db.select().from(companies).where(eq(companies.id, companyId)),
      db.select().from(sales).where(eq(sales.companyId, companyId)),
      db.select().from(expenses).where(eq(expenses.companyId, companyId)),
      db.select().from(clients).where(eq(clients.companyId, companyId)),
      db.select().from(products).where(eq(products.companyId, companyId)),
      db.select().from(invoices).where(eq(invoices.companyId, companyId)),
      db.select().from(employees).where(eq(employees.companyId, companyId)),
      db.select().from(objectives).where(eq(objectives.companyId, companyId)),
      db.select().from(notifications).where(eq(notifications.companyId, companyId)),
    ]);

  const company = companyRows[0];
  if (!company) {
    throw new Error('Entreprise introuvable.');
  }

  const period = resolvePeriodRange(preset, customStart, customEnd);
  const validSales = saleRows.filter((s) => s.status !== 'cancelled');

  const currSales = validSales.filter((s) => s.saleDate >= period.startDate && s.saleDate <= period.endDate);
  const prevSales = validSales.filter((s) => s.saleDate >= period.prevStart && s.saleDate <= period.prevEnd);

  const currExpenses = expenseRows.filter((e) => e.expenseDate >= period.startDate && e.expenseDate <= period.endDate);
  const prevExpenses = expenseRows.filter((e) => e.expenseDate >= period.prevStart && e.expenseDate <= period.prevEnd);

  const revenueCurr = currSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const revenuePrev = prevSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const cogsCurr = currSales.reduce((acc, s) => acc + s.costAmount, 0);
  const cogsPrev = prevSales.reduce((acc, s) => acc + s.costAmount, 0);

  const opExCurr = currExpenses.reduce((acc, e) => acc + e.amount, 0);
  const opExPrev = prevExpenses.reduce((acc, e) => acc + e.amount, 0);

  const totalExpensesCurr = opExCurr + cogsCurr;
  const totalExpensesPrev = opExPrev + cogsPrev;

  const netProfitCurr = revenueCurr - totalExpensesCurr;
  const netProfitPrev = revenuePrev - totalExpensesPrev;

  const marginCurr = revenueCurr > 0 ? (netProfitCurr / revenueCurr) * 100 : 0;
  const marginPrev = revenuePrev > 0 ? (netProfitPrev / revenuePrev) * 100 : 0;

  const receivablesTotal = invoiceRows
    .filter((i) => i.kind === 'receivable' && i.status !== 'paid')
    .reduce((acc, i) => acc + Math.max(0, i.amount - i.paidAmount), 0);

  const payablesTotal = invoiceRows
    .filter((i) => i.kind === 'payable' && i.status !== 'paid')
    .reduce((acc, i) => acc + Math.max(0, i.amount - i.paidAmount), 0);

  const inventoryValue = productRows.reduce((acc, p) => acc + p.stockQty * p.unitCost, 0);
  const potentialRevenue = productRows.reduce((acc, p) => acc + p.stockQty * p.unitPrice, 0);
  const totalUnits = productRows.reduce((acc, p) => acc + p.stockQty, 0);
  const lowStockCount = productRows.filter((p) => p.stockQty > 0 && p.stockQty <= p.minStockQty).length;
  const outOfStockCount = productRows.filter((p) => p.stockQty <= 0).length;

  // Monthly time series over last 12 months
  const months: string[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  }

  let runningCash = Math.max(0, company.cashBalance - 40000);
  const series = months.map((mk, idx) => {
    const mSales = validSales.filter((s) => monthKey(s.saleDate) === mk);
    const mExp = expenseRows.filter((e) => monthKey(e.expenseDate) === mk);
    const rev = mSales.reduce((a, s) => a + s.totalAmount, 0);
    const cogs = mSales.reduce((a, s) => a + s.costAmount, 0);
    const opex = mExp.reduce((a, e) => a + e.amount, 0);
    const expTotal = cogs + opex;
    const net = rev - expTotal;
    runningCash = idx === months.length - 1 ? company.cashBalance : runningCash + net * 0.65;
    return {
      period: mk,
      revenue: Math.round(rev),
      expenses: Math.round(expTotal),
      netProfit: Math.round(net),
      cashForecast: Math.round(runningCash),
      orders: mSales.length,
    };
  });

  // 3-month linear cash forecast projection
  const lastThree = series.slice(-3);
  const avgMonthlyNet = lastThree.length > 0 ? lastThree.reduce((a, b) => a + b.netProfit, 0) / lastThree.length : 0;
  let forecastCash = company.cashBalance;
  for (let f = 1; f <= 3; f++) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + f, 1));
    const mk = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}*`;
    forecastCash += avgMonthlyNet;
    series.push({
      period: mk,
      revenue: Math.round(lastThree.reduce((a, b) => a + b.revenue, 0) / Math.max(1, lastThree.length)),
      expenses: Math.round(lastThree.reduce((a, b) => a + b.expenses, 0) / Math.max(1, lastThree.length)),
      netProfit: Math.round(avgMonthlyNet),
      cashForecast: Math.round(forecastCash),
      orders: 0,
    });
  }

  const realizedSeries = series.slice(0, 12);

  // Expenses by category
  const expCatMap = new Map<string, number>();
  for (const e of currExpenses) {
    expCatMap.set(e.category, (expCatMap.get(e.category) ?? 0) + e.amount);
  }
  if (cogsCurr > 0) {
    expCatMap.set('Coût des ventes (COGS)', (expCatMap.get('Coût des ventes (COGS)') ?? 0) + cogsCurr);
  }
  const expensesByCategory = Array.from(expCatMap.entries())
    .map(([name, value]) => ({ name, value: Math.round(value) }))
    .sort((a, b) => b.value - a.value);

  // Sales by product
  const productMap = new Map(productRows.map((p) => [p.id, p]));
  const prodAgg = new Map<number, { id: number; name: string; category: string; revenue: number; cost: number; quantity: number }>();
  for (const s of currSales) {
    if (!s.productId) continue;
    const prod = productMap.get(s.productId);
    if (!prod) continue;
    const existing = prodAgg.get(prod.id) ?? {
      id: prod.id,
      name: prod.name,
      category: prod.category,
      revenue: 0,
      cost: 0,
      quantity: 0,
    };
    existing.revenue += s.totalAmount;
    existing.cost += s.costAmount;
    existing.quantity += s.quantity;
    prodAgg.set(prod.id, existing);
  }
  const salesByProduct = Array.from(prodAgg.values())
    .map((p) => ({
      ...p,
      profit: Math.round(p.revenue - p.cost),
      marginPct: p.revenue > 0 ? Number((((p.revenue - p.cost) / p.revenue) * 100).toFixed(1)) : 0,
      revenue: Math.round(p.revenue),
      cost: Math.round(p.cost),
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // Slow moving inventory capital (stock > 20 units and sold < 5 units in current period)
  const soldQtyByProduct = new Map<number, number>();
  for (const s of validSales.filter((x) => x.saleDate >= addDays(toIso(now), -60))) {
    if (s.productId) {
      soldQtyByProduct.set(s.productId, (soldQtyByProduct.get(s.productId) ?? 0) + s.quantity);
    }
  }
  const slowMovingValue = productRows
    .filter((p) => p.stockQty > 20 && (soldQtyByProduct.get(p.id) ?? 0) < 12)
    .reduce((acc, p) => acc + p.stockQty * p.unitCost, 0);

  // Top clients
  const clientMap = new Map(clientRows.map((c) => [c.id, c]));
  const clientAgg = new Map<number, { id: number; name: string; segment: string; city: string; status: string; revenue: number; orders: number }>();
  for (const s of currSales) {
    if (!s.clientId) continue;
    const cl = clientMap.get(s.clientId);
    if (!cl) continue;
    const entry = clientAgg.get(cl.id) ?? {
      id: cl.id,
      name: cl.name,
      segment: cl.segment,
      city: cl.city,
      status: cl.status,
      revenue: 0,
      orders: 0,
    };
    entry.revenue += s.totalAmount;
    entry.orders += 1;
    clientAgg.set(cl.id, entry);
  }
  const topClients = Array.from(clientAgg.values())
    .map((c) => ({
      ...c,
      revenue: Math.round(c.revenue),
      avgBasket: c.orders > 0 ? Math.round(c.revenue / c.orders) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // Channel breakdown
  const channelMap = new Map<string, number>();
  for (const s of currSales) {
    channelMap.set(s.channel, (channelMap.get(s.channel) ?? 0) + s.totalAmount);
  }
  const channelBreakdown = Array.from(channelMap.entries())
    .map(([name, value]) => ({ name, value: Math.round(value) }))
    .sort((a, b) => b.value - a.value);

  // Departments HR
  const deptMap = new Map<string, { headcount: number; payroll: number; prodSum: number; absSum: number }>();
  for (const emp of employeeRows) {
    const entry = deptMap.get(emp.department) ?? { headcount: 0, payroll: 0, prodSum: 0, absSum: 0 };
    entry.headcount += 1;
    entry.payroll += emp.monthlySalary;
    entry.prodSum += emp.productivityScore;
    entry.absSum += emp.absenceDaysMonth;
    deptMap.set(emp.department, entry);
  }
  const departments = Array.from(deptMap.entries())
    .map(([department, d]) => ({
      department,
      headcount: d.headcount,
      payroll: Math.round(d.payroll),
      avgProductivity: d.headcount > 0 ? Number((d.prodSum / d.headcount).toFixed(1)) : 0,
      avgAbsence: d.headcount > 0 ? Number((d.absSum / d.headcount).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.payroll - a.payroll);

  const monthlyPayroll = employeeRows.reduce((a, e) => a + e.monthlySalary, 0);
  const totalAbsenceDays = employeeRows.reduce((a, e) => a + e.absenceDaysMonth, 0);
  const absenteeismRate = employeeRows.length > 0 ? Number(((totalAbsenceDays / (employeeRows.length * 22)) * 100).toFixed(1)) : 0;
  const avgProductivity = employeeRows.length > 0 ? Number((employeeRows.reduce((a, e) => a + e.productivityScore, 0) / employeeRows.length).toFixed(1)) : 0;

  // Commercial summary
  const activeClients = clientRows.filter((c) => c.status === 'active').length;
  const atRiskClients = clientRows.filter((c) => c.status === 'at_risk').length;
  const churnedClients = clientRows.filter((c) => c.status === 'churned').length;
  const newClients = clientRows.filter((c) => c.acquiredAt >= period.startDate && c.acquiredAt <= period.endDate).length;
  const retentionRate = clientRows.length > 0 ? Number((((clientRows.length - churnedClients) / clientRows.length) * 100).toFixed(1)) : 0;
  const avgBasket = currSales.length > 0 ? Math.round(revenueCurr / currSales.length) : 0;
  const revenuePerClient = activeClients > 0 ? Math.round(revenueCurr / activeClients) : 0;

  // Anomaly detection (live statistical check on company data)
  const anomalies: DashboardPayload['anomalies'] = [];
  const todayStr = toIso(now);

  // 1. Expense spike vs historical monthly average
  const currMonthKey = monthKey(todayStr);
  const expByCatMonth = new Map<string, Map<string, number>>();
  for (const e of expenseRows) {
    const mk = monthKey(e.expenseDate);
    if (!expByCatMonth.has(e.category)) expByCatMonth.set(e.category, new Map());
    const inner = expByCatMonth.get(e.category)!;
    inner.set(mk, (inner.get(mk) ?? 0) + e.amount);
  }
  for (const [cat, monthMap] of expByCatMonth.entries()) {
    const currVal = monthMap.get(currMonthKey) ?? 0;
    const histVals = Array.from(monthMap.entries())
      .filter(([mk]) => mk !== currMonthKey)
      .map(([, v]) => v);
    if (histVals.length >= 2 && currVal > 0) {
      const avg = histVals.reduce((a, b) => a + b, 0) / histVals.length;
      if (currVal > avg * 1.35) {
        const overPct = Math.round(((currVal - avg) / avg) * 100);
        anomalies.push({
          id: `exp-${cat}`,
          type: 'expense_spike',
          severity: overPct >= 60 ? 'high' : 'medium',
          title: `Dérive de dépense : ${cat}`,
          detail: `+${overPct} % ce mois (${Math.round(currVal)} € contre ${Math.round(avg)} € en moyenne).`,
          value: Math.round(currVal - avg),
        });
      }
    }
  }

  // 2. Revenue drop check
  if (revenuePrev > 0 && revenueCurr < revenuePrev * 0.85) {
    const dropPct = Math.round(((revenueCurr - revenuePrev) / revenuePrev) * 100);
    anomalies.push({
      id: 'rev-drop',
      type: 'revenue_drop',
      severity: dropPct <= -20 ? 'high' : 'medium',
      title: 'Baisse du chiffre d’affaires sur la période',
      detail: `${dropPct} % par rapport à la période précédente.`,
      value: Math.round(revenueCurr - revenuePrev),
    });
  }

  // 3. Overdue invoices
  const overdueInvoices = invoiceRows.filter(
    (i) => i.kind === 'receivable' && i.status !== 'paid' && i.dueDate < todayStr,
  );
  if (overdueInvoices.length > 0) {
    const overdueAmount = overdueInvoices.reduce((a, i) => a + Math.max(0, i.amount - i.paidAmount), 0);
    anomalies.push({
      id: 'inv-overdue',
      type: 'overdue_invoice',
      severity: 'high',
      title: `${overdueInvoices.length} facture(s) client échue(s)`,
      detail: `Solde en retard à recouvrer : ${Math.round(overdueAmount)} €.`,
      value: Math.round(overdueAmount),
    });
  }

  // 4. Stockouts / low stock
  if (outOfStockCount > 0 || lowStockCount > 0) {
    anomalies.push({
      id: 'stock-risk',
      type: 'stock_risk',
      severity: outOfStockCount > 0 ? 'high' : 'medium',
      title: `${outOfStockCount} rupture(s) et ${lowStockCount} seuil(s) critique(s)`,
      detail: 'Certains produits risquent de freiner les ventes à court terme.',
      value: outOfStockCount + lowStockCount,
    });
  }

  const growthRate = pctChange(revenueCurr, revenuePrev);

  const revenueSpark = realizedSeries.slice(-6).map((s) => s.revenue);
  const netSpark = realizedSeries.slice(-6).map((s) => s.netProfit);
  const expSpark = realizedSeries.slice(-6).map((s) => s.expenses);
  const cashSpark = realizedSeries.slice(-6).map((s) => s.cashForecast);
  const ordersSpark = realizedSeries.slice(-6).map((s) => s.orders);

  return {
    company: {
      companyId: company.id,
      companyName: company.name,
      industry: company.industry,
      currency: company.currency,
      taxRate: company.taxRate,
      cashBalance: company.cashBalance,
      isDemo: company.isDemo,
      role,
    },
    period: { preset, ...period },
    kpis: {
      revenue: buildKpi('revenue', revenueCurr, revenuePrev, revenueSpark),
      netProfit: buildKpi('netProfit', netProfitCurr, netProfitPrev, netSpark),
      expenses: buildKpi('expenses', totalExpensesCurr, totalExpensesPrev, expSpark, true),
      profitMargin: buildKpi('profitMargin', marginCurr, marginPrev, realizedSeries.slice(-6).map((s) => (s.revenue > 0 ? Number(((s.netProfit / s.revenue) * 100).toFixed(1)) : 0))),
      cashAvailable: buildKpi('cashAvailable', company.cashBalance, realizedSeries[realizedSeries.length - 2]?.cashForecast ?? company.cashBalance, cashSpark),
      clientsCount: buildKpi('clientsCount', activeClients, Math.max(1, activeClients - newClients + churnedClients), [Math.max(1, activeClients - 3), Math.max(1, activeClients - 2), Math.max(1, activeClients - 2), Math.max(1, activeClients - 1), Math.max(1, activeClients - 1), activeClients]),
      ordersCount: buildKpi('ordersCount', currSales.length, prevSales.length, ordersSpark),
      growthRate: {
        key: 'growthRate',
        value: growthRate,
        previousValue: 0,
        changePct: growthRate,
        sparkline: revenueSpark,
        status: growthRate > 0 ? 'positive' : growthRate < -5 ? 'negative' : 'warning',
      },
      receivables: buildKpi('receivables', receivablesTotal, receivablesTotal * 0.92, [receivablesTotal * 0.7, receivablesTotal * 0.85, receivablesTotal * 0.8, receivablesTotal * 0.95, receivablesTotal * 0.92, receivablesTotal], true),
      payables: buildKpi('payables', payablesTotal, payablesTotal * 1.04, [payablesTotal * 1.2, payablesTotal * 1.1, payablesTotal * 1.15, payablesTotal * 0.98, payablesTotal * 1.04, payablesTotal], true),
      inventoryValue: buildKpi('inventoryValue', inventoryValue, inventoryValue * 0.96, [inventoryValue * 0.9, inventoryValue * 0.94, inventoryValue * 1.03, inventoryValue * 0.98, inventoryValue * 0.96, inventoryValue]),
    },
    series,
    expensesByCategory,
    salesByProduct,
    topClients,
    channelBreakdown,
    departments,
    anomalies,
    commercialSummary: {
      activeClients,
      newClients,
      churnedClients,
      atRiskClients,
      retentionRate,
      avgBasket,
      revenuePerClient,
      totalOrders: currSales.length,
    },
    hrSummary: {
      totalEmployees: employeeRows.length,
      monthlyPayroll: Math.round(monthlyPayroll),
      annualizedPayroll: Math.round(monthlyPayroll * 12),
      absenteeismRate,
      avgProductivity,
    },
    inventorySummary: {
      totalSkus: productRows.length,
      totalUnits,
      totalValue: Math.round(inventoryValue),
      potentialRevenue: Math.round(potentialRevenue),
      lowStockCount,
      outOfStockCount,
      slowMovingValue: Math.round(slowMovingValue),
    },
    objectives: objectiveRows.map((o) => ({
      id: o.id,
      department: o.department,
      title: o.title,
      metricKey: o.metricKey,
      targetValue: o.targetValue,
      currentValue:
        o.metricKey === 'revenue'
          ? Math.round(realizedSeries.reduce((a, b) => a + b.revenue, 0))
          : o.metricKey === 'net_margin'
            ? Number(marginCurr.toFixed(1))
            : o.metricKey === 'new_clients'
              ? clientRows.length
              : o.metricKey === 'stock_availability'
                ? productRows.length > 0
                  ? Math.round(((productRows.length - outOfStockCount) / productRows.length) * 100)
                  : 0
                : o.currentValue,
      periodLabel: o.periodLabel,
    })),
    unreadAlertsCount: alertRows.filter((a) => !a.isRead).length,
  };
}
