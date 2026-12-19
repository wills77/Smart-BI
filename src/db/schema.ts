import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  industry: text('industry').notNull().default('Services & Distribution'),
  currency: text('currency').notNull().default('EUR'),
  taxRate: doublePrecision('tax_rate').notNull().default(25),
  cashBalance: doublePrecision('cash_balance').notNull().default(0),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const memberships = pgTable(
  'memberships',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    companyId: integer('company_id')
      .references(() => companies.id, { onDelete: 'cascade' })
      .notNull(),
    // admin | director | finance | sales | hr | inventory
    role: text('role').notNull().default('admin'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('memberships_user_company_idx').on(table.userId, table.companyId)],
);

export const employees = pgTable('employees', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  department: text('department').notNull(),
  position: text('position').notNull(),
  monthlySalary: doublePrecision('monthly_salary').notNull(),
  status: text('status').notNull().default('active'), // active | leave | inactive
  absenceDaysMonth: doublePrecision('absence_days_month').notNull().default(0),
  productivityScore: doublePrecision('productivity_score').notNull().default(80),
  hiredAt: text('hired_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  segment: text('segment').notNull().default('PME'),
  email: text('email').notNull().default(''),
  city: text('city').notNull().default(''),
  status: text('status').notNull().default('active'), // active | at_risk | churned
  acquiredAt: text('acquired_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  email: text('email').notNull().default(''),
  leadTimeDays: integer('lead_time_days').notNull().default(7),
  rating: doublePrecision('rating').notNull().default(4.5),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  unitPrice: doublePrecision('unit_price').notNull(),
  unitCost: doublePrecision('unit_cost').notNull(),
  stockQty: integer('stock_qty').notNull().default(0),
  minStockQty: integer('min_stock_qty').notNull().default(10),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sales = pgTable('sales', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id').references(() => clients.id, { onDelete: 'set null' }),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  quantity: integer('quantity').notNull().default(1),
  unitPrice: doublePrecision('unit_price').notNull(),
  totalAmount: doublePrecision('total_amount').notNull(),
  costAmount: doublePrecision('cost_amount').notNull().default(0),
  channel: text('channel').notNull().default('Direct'),
  saleDate: text('sale_date').notNull(), // YYYY-MM-DD
  status: text('status').notNull().default('completed'), // completed | pending | cancelled
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  label: text('label').notNull(),
  amount: doublePrecision('amount').notNull(),
  vendor: text('vendor').notNull().default(''),
  expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
  isRecurring: boolean('is_recurring').notNull().default(false),
  status: text('status').notNull().default('paid'), // paid | pending
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id').references(() => clients.id, { onDelete: 'set null' }),
  invoiceNumber: text('invoice_number').notNull(),
  kind: text('kind').notNull().default('receivable'), // receivable (créance) | payable (dette)
  counterparty: text('counterparty').notNull(),
  amount: doublePrecision('amount').notNull(),
  paidAmount: doublePrecision('paid_amount').notNull().default(0),
  issuedDate: text('issued_date').notNull(),
  dueDate: text('due_date').notNull(),
  status: text('status').notNull().default('pending'), // paid | partial | overdue | pending
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  invoiceId: integer('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
  direction: text('direction').notNull().default('in'), // in | out
  amount: doublePrecision('amount').notNull(),
  method: text('method').notNull().default('Virement'),
  paymentDate: text('payment_date').notNull(),
  reference: text('reference').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stockMovements = pgTable('stock_movements', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  direction: text('direction').notNull(), // in | out
  quantity: integer('quantity').notNull(),
  reason: text('reason').notNull(),
  movementDate: text('movement_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const objectives = pgTable('objectives', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  department: text('department').notNull(),
  title: text('title').notNull(),
  metricKey: text('metric_key').notNull(),
  targetValue: doublePrecision('target_value').notNull(),
  currentValue: doublePrecision('current_value').notNull().default(0),
  periodLabel: text('period_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  severity: text('severity').notNull().default('medium'), // high | medium | low
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  recommendedAction: text('recommended_action').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  detectedDate: text('detected_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  createdByUserId: integer('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  reportType: text('report_type').notNull(),
  periodLabel: text('period_label').notNull(),
  summary: text('summary').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
