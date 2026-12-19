export type UserRole = 'admin' | 'director' | 'finance' | 'sales' | 'hr' | 'inventory';
export type PeriodPreset = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'custom';
export type Language = 'fr' | 'en';
export type AppModule =
  | 'overview'
  | 'finance'
  | 'sales'
  | 'hr'
  | 'inventory'
  | 'analytics'
  | 'assistant'
  | 'decision'
  | 'alerts'
  | 'data'
  | 'users';

export interface CompanyMembership {
  companyId: number;
  companyName: string;
  industry: string;
  currency: string;
  taxRate?: number;
  cashBalance?: number;
  isDemo: boolean;
  role: UserRole;
}

export interface KpiMetric {
  key: string;
  value: number;
  previousValue: number;
  changePct: number;
  sparkline: number[];
  status: 'positive' | 'warning' | 'negative' | 'neutral';
}

export interface MonthlySeriesPoint {
  period: string;
  revenue: number;
  expenses: number;
  netProfit: number;
  cashForecast: number;
  orders: number;
}

export interface CategorySlice {
  name: string;
  value: number;
  secondary?: number;
}

export interface DashboardPayload {
  company: CompanyMembership & { cashBalance: number; taxRate: number };
  period: { preset: PeriodPreset; startDate: string; endDate: string; prevStart: string; prevEnd: string };
  kpis: {
    revenue: KpiMetric;
    netProfit: KpiMetric;
    expenses: KpiMetric;
    profitMargin: KpiMetric;
    cashAvailable: KpiMetric;
    clientsCount: KpiMetric;
    ordersCount: KpiMetric;
    growthRate: KpiMetric;
    receivables: KpiMetric;
    payables: KpiMetric;
    inventoryValue: KpiMetric;
  };
  series: MonthlySeriesPoint[];
  expensesByCategory: CategorySlice[];
  salesByProduct: Array<{ id: number; name: string; category: string; revenue: number; cost: number; profit: number; marginPct: number; quantity: number }>;
  topClients: Array<{ id: number; name: string; segment: string; city: string; status: string; revenue: number; orders: number; avgBasket: number }>;
  channelBreakdown: CategorySlice[];
  departments: Array<{ department: string; headcount: number; payroll: number; avgProductivity: number; avgAbsence: number }>;
  anomalies: Array<{ id: string; type: 'expense_spike' | 'revenue_drop' | 'overdue_invoice' | 'stock_risk'; severity: 'high' | 'medium'; title: string; detail: string; value: number }>;
  commercialSummary: {
    activeClients: number;
    newClients: number;
    churnedClients: number;
    atRiskClients: number;
    retentionRate: number;
    avgBasket: number;
    revenuePerClient: number;
    totalOrders: number;
  };
  hrSummary: {
    totalEmployees: number;
    monthlyPayroll: number;
    annualizedPayroll: number;
    absenteeismRate: number;
    avgProductivity: number;
  };
  inventorySummary: {
    totalSkus: number;
    totalUnits: number;
    totalValue: number;
    potentialRevenue: number;
    lowStockCount: number;
    outOfStockCount: number;
    slowMovingValue: number;
  };
  objectives: Array<{ id: number; department: string; title: string; metricKey: string; targetValue: number; currentValue: number; periodLabel: string }>;
  unreadAlertsCount: number;
}

export interface ClientRow {
  id: number;
  name: string;
  segment: string;
  email: string;
  city: string;
  status: string;
  acquiredAt: string;
}

export interface ProductRow {
  id: number;
  supplierId: number | null;
  supplierName: string;
  sku: string;
  name: string;
  category: string;
  unitPrice: number;
  unitCost: number;
  stockQty: number;
  minStockQty: number;
}

export interface SaleRow {
  id: number;
  clientId: number | null;
  clientName: string;
  productId: number | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  costAmount: number;
  channel: string;
  saleDate: string;
  status: string;
}

export interface ExpenseRow {
  id: number;
  category: string;
  label: string;
  amount: number;
  vendor: string;
  expenseDate: string;
  isRecurring: boolean;
  status: string;
}

export interface InvoiceRow {
  id: number;
  clientId: number | null;
  invoiceNumber: string;
  kind: 'receivable' | 'payable';
  counterparty: string;
  amount: number;
  paidAmount: number;
  issuedDate: string;
  dueDate: string;
  status: string;
}

export interface PaymentRow {
  id: number;
  invoiceId: number | null;
  direction: 'in' | 'out';
  amount: number;
  method: string;
  paymentDate: string;
  reference: string;
}

export interface EmployeeRow {
  id: number;
  fullName: string;
  department: string;
  position: string;
  monthlySalary: number;
  status: string;
  absenceDaysMonth: number;
  productivityScore: number;
  hiredAt: string;
}

export interface SupplierRow {
  id: number;
  name: string;
  category: string;
  email: string;
  leadTimeDays: number;
  rating: number;
}

export interface StockMovementRow {
  id: number;
  productId: number;
  productName: string;
  direction: 'in' | 'out';
  quantity: number;
  reason: string;
  movementDate: string;
}

export interface AlertRow {
  id: number;
  severity: 'high' | 'medium' | 'low';
  category: string;
  title: string;
  description: string;
  recommendedAction: string;
  isRead: boolean;
  detectedDate: string;
}

export interface ReportRow {
  id: number;
  title: string;
  reportType: string;
  periodLabel: string;
  summary: string;
  createdAt: string;
}

export interface MemberRow {
  id: number;
  userId: number;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface AiAnalysisResponse {
  answer: string;
  facts: string[];
  estimates: string[];
  hypotheses: string[];
  recommendations: string[];
  chart?: {
    title: string;
    type: 'bar' | 'line';
    data: Array<{ label: string; value: number; unit?: string }>;
  };
}
