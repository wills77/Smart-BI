import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  clients,
  companies,
  employees,
  expenses,
  invoices,
  memberships,
  notifications,
  objectives,
  payments,
  products,
  reports,
  sales,
  stockMovements,
  suppliers,
  users,
} from './src/db/schema.ts';
import { ensureUserHasCompany, seedDemoCompanyData, upsertUser } from './src/db/seed.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { computeDashboard } from './src/lib/analytics.ts';
import { analyzeBusinessData } from './src/lib/gemini.ts';
import type { Language, PeriodPreset, UserRole } from './src/types/bi.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

interface AccessContext {
  userId: number;
  email: string;
  displayName: string;
  companyId: number;
  companyName: string;
  currency: string;
  isDemo: boolean;
  role: UserRole;
}

const VALID_ROLES = ['admin', 'director', 'finance', 'sales', 'hr', 'inventory'] as const;

function parseId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function handleDbError(res: express.Response, context: string, error: unknown) {
  console.error(`${context}:`, error);
  res.status(500).json({ error: 'Erreur interne du serveur lors du traitement des données.' });
}

async function resolveAccess(
  req: AuthRequest,
  res: express.Response,
  allowedRoles?: UserRole[],
): Promise<AccessContext | null> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentification requise.' });
    return null;
  }

  const uid = req.user.uid;
  const email = req.user.email ?? '';
  const displayName = (req.user.name as string | undefined) ?? (email.split('@')[0] || 'Utilisateur');
  const avatarUrl = (req.user.picture as string | undefined) ?? '';

  const userRow = await upsertUser(uid, email, displayName, avatarUrl);
  const userCompanies = await ensureUserHasCompany(userRow.id, displayName);

  const requestedHeader = req.headers['x-company-id'];
  const requestedId = requestedHeader ? parseId(requestedHeader) : null;

  let chosen = userCompanies[0];
  if (requestedId) {
    const matched = userCompanies.find((c) => c.companyId === requestedId);
    if (!matched) {
      res.status(403).json({ error: 'Accès refusé à cette entreprise.' });
      return null;
    }
    chosen = matched;
  }

  const role = (VALID_ROLES.includes(chosen.role as UserRole) ? chosen.role : 'director') as UserRole;
  if (allowedRoles && !allowedRoles.includes(role)) {
    res.status(403).json({ error: 'Permissions insuffisantes pour cette action.' });
    return null;
  }

  return {
    userId: userRow.id,
    email: userRow.email,
    displayName: userRow.displayName,
    companyId: chosen.companyId,
    companyName: chosen.companyName,
    currency: chosen.currency,
    isDemo: chosen.isDemo,
    role,
  };
}

// ---------- Profile & Companies ----------

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = (req.user!.name as string | undefined) ?? (email.split('@')[0] || 'Utilisateur');
    const avatarUrl = (req.user!.picture as string | undefined) ?? '';
    const userRow = await upsertUser(uid, email, displayName, avatarUrl);
    const list = await ensureUserHasCompany(userRow.id, displayName);

    res.json({
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        displayName: userRow.displayName,
        avatarUrl: userRow.avatarUrl,
      },
      companies: list.map((c) => ({
        companyId: c.companyId,
        companyName: c.companyName,
        industry: c.industry,
        currency: c.currency,
        isDemo: c.isDemo,
        role: c.role,
      })),
    });
  } catch (error) {
    handleDbError(res, 'GET /api/me failed', error);
  }
});

const createCompanySchema = z.object({
  name: z.string().min(2).max(120),
  industry: z.string().min(2).max(120).default('Services'),
  currency: z.enum(['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'XOF']).default('EUR'),
  cashBalance: z.number().finite().min(0).default(0),
  seedDemo: z.boolean().default(false),
});

app.post('/api/companies', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createCompanySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Paramètres d’entreprise invalides.' });
      return;
    }
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = (req.user!.name as string | undefined) ?? (email.split('@')[0] || 'Utilisateur');
    const userRow = await upsertUser(uid, email, displayName, (req.user!.picture as string | undefined) ?? '');

    const [created] = await db
      .insert(companies)
      .values({
        name: parsed.data.name,
        industry: parsed.data.industry,
        currency: parsed.data.currency,
        cashBalance: parsed.data.cashBalance,
        isDemo: parsed.data.seedDemo,
      })
      .returning();

    await db.insert(memberships).values({
      userId: userRow.id,
      companyId: created.id,
      role: 'admin',
      isDefault: false,
    });

    if (parsed.data.seedDemo) {
      await seedDemoCompanyData(created.id, userRow.id);
    }

    res.status(201).json({
      companyId: created.id,
      companyName: created.name,
      industry: created.industry,
      currency: created.currency,
      isDemo: created.isDemo,
      role: 'admin',
    });
  } catch (error) {
    handleDbError(res, 'POST /api/companies failed', error);
  }
});

const updateCompanySchema = z.object({
  name: z.string().min(2).max(120).optional(),
  industry: z.string().min(2).max(120).optional(),
  currency: z.enum(['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'MAD', 'XOF']).optional(),
  cashBalance: z.number().finite().min(0).optional(),
  taxRate: z.number().finite().min(0).max(60).optional(),
  isDemo: z.boolean().optional(),
});

app.patch('/api/companies/current', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance']);
    if (!ctx) return;
    const parsed = updateCompanySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données invalides.' });
      return;
    }
    const [updated] = await db
      .update(companies)
      .set(parsed.data)
      .where(eq(companies.id, ctx.companyId))
      .returning();
    res.json({ company: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/companies/current failed', error);
  }
});

async function wipeCompanyData(companyId: number) {
  await Promise.all([
    db.delete(stockMovements).where(eq(stockMovements.companyId, companyId)),
    db.delete(payments).where(eq(payments.companyId, companyId)),
    db.delete(sales).where(eq(sales.companyId, companyId)),
    db.delete(expenses).where(eq(expenses.companyId, companyId)),
    db.delete(invoices).where(eq(invoices.companyId, companyId)),
    db.delete(objectives).where(eq(objectives.companyId, companyId)),
    db.delete(notifications).where(eq(notifications.companyId, companyId)),
    db.delete(reports).where(eq(reports.companyId, companyId)),
  ]);
  await Promise.all([
    db.delete(products).where(eq(products.companyId, companyId)),
    db.delete(clients).where(eq(clients.companyId, companyId)),
    db.delete(employees).where(eq(employees.companyId, companyId)),
  ]);
  await db.delete(suppliers).where(eq(suppliers.companyId, companyId));
}

app.post('/api/companies/current/clear-data', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin']);
    if (!ctx) return;
    await wipeCompanyData(ctx.companyId);
    await db
      .update(companies)
      .set({ isDemo: false, cashBalance: 0 })
      .where(eq(companies.id, ctx.companyId));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'POST clear-data failed', error);
  }
});

app.post('/api/companies/current/reset-demo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin']);
    if (!ctx) return;
    await wipeCompanyData(ctx.companyId);
    await db
      .update(companies)
      .set({ isDemo: true, cashBalance: 248500 })
      .where(eq(companies.id, ctx.companyId));
    await seedDemoCompanyData(ctx.companyId, ctx.userId);
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'POST reset-demo failed', error);
  }
});

// ---------- Dashboard Analytics ----------

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const rawPreset = String(req.query.preset ?? 'month');
    const preset: PeriodPreset = ['today', 'week', 'month', 'quarter', 'year', 'custom'].includes(rawPreset)
      ? (rawPreset as PeriodPreset)
      : 'month';
    const start = typeof req.query.start === 'string' ? req.query.start : undefined;
    const end = typeof req.query.end === 'string' ? req.query.end : undefined;

    const payload = await computeDashboard(ctx.companyId, ctx.role, preset, start, end);
    res.json(payload);
  } catch (error) {
    handleDbError(res, 'GET /api/dashboard failed', error);
  }
});

// ---------- Sales ----------

app.get('/api/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance', 'sales']);
    if (!ctx) return;
    const [saleRows, clientRows, productRows] = await Promise.all([
      db.select().from(sales).where(eq(sales.companyId, ctx.companyId)).orderBy(desc(sales.saleDate), desc(sales.id)),
      db.select().from(clients).where(eq(clients.companyId, ctx.companyId)),
      db.select().from(products).where(eq(products.companyId, ctx.companyId)),
    ]);
    const cMap = new Map(clientRows.map((c) => [c.id, c.name]));
    const pMap = new Map(productRows.map((p) => [p.id, p.name]));
    res.json({
      sales: saleRows.map((s) => ({
        ...s,
        clientName: s.clientId ? (cMap.get(s.clientId) ?? 'Client supprimé') : 'Vente directe',
        productName: s.productId ? (pMap.get(s.productId) ?? 'Produit supprimé') : 'Prestation',
      })),
    });
  } catch (error) {
    handleDbError(res, 'GET /api/sales failed', error);
  }
});

const createSaleSchema = z.object({
  clientId: z.number().int().positive().nullable().optional(),
  productId: z.number().int().positive().nullable().optional(),
  quantity: z.number().int().min(1).max(100000),
  unitPrice: z.number().finite().min(0),
  costAmount: z.number().finite().min(0).optional(),
  channel: z.string().min(1).max(60).default('Direct'),
  saleDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['completed', 'pending', 'cancelled']).default('completed'),
});

app.post('/api/sales', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance', 'sales']);
    if (!ctx) return;
    const parsed = createSaleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Vente invalide. Vérifiez les montants et la date.' });
      return;
    }

    let costAmount = parsed.data.costAmount ?? 0;
    if (parsed.data.productId) {
      const [prod] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, parsed.data.productId), eq(products.companyId, ctx.companyId)));
      if (!prod) {
        res.status(404).json({ error: 'Produit introuvable.' });
        return;
      }
      if (parsed.data.costAmount === undefined) {
        costAmount = prod.unitCost * parsed.data.quantity;
      }
      // Decrement stock automatically on completed sale
      if (parsed.data.status === 'completed') {
        const nextQty = Math.max(0, prod.stockQty - parsed.data.quantity);
        await db.update(products).set({ stockQty: nextQty }).where(eq(products.id, prod.id));
        await db.insert(stockMovements).values({
          companyId: ctx.companyId,
          productId: prod.id,
          direction: 'out',
          quantity: parsed.data.quantity,
          reason: 'Vente enregistrée',
          movementDate: parsed.data.saleDate,
        });
      }
    }

    if (parsed.data.clientId) {
      const [cl] = await db
        .select()
        .from(clients)
        .where(and(eq(clients.id, parsed.data.clientId), eq(clients.companyId, ctx.companyId)));
      if (!cl) {
        res.status(404).json({ error: 'Client introuvable.' });
        return;
      }
    }

    const totalAmount = parsed.data.unitPrice * parsed.data.quantity;
    const [created] = await db
      .insert(sales)
      .values({
        companyId: ctx.companyId,
        clientId: parsed.data.clientId ?? null,
        productId: parsed.data.productId ?? null,
        quantity: parsed.data.quantity,
        unitPrice: parsed.data.unitPrice,
        totalAmount,
        costAmount,
        channel: parsed.data.channel,
        saleDate: parsed.data.saleDate,
        status: parsed.data.status,
      })
      .returning();

    res.status(201).json({ sale: created });
  } catch (error) {
    handleDbError(res, 'POST /api/sales failed', error);
  }
});

app.patch('/api/sales/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance', 'sales']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = createSaleSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données de vente invalides.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(sales)
      .where(and(eq(sales.id, id), eq(sales.companyId, ctx.companyId)));
    if (!existing) {
      res.status(404).json({ error: 'Vente introuvable.' });
      return;
    }
    const quantity = parsed.data.quantity ?? existing.quantity;
    const unitPrice = parsed.data.unitPrice ?? existing.unitPrice;
    const totalAmount = quantity * unitPrice;
    let costAmount = parsed.data.costAmount ?? existing.costAmount;
    const productId = parsed.data.productId !== undefined ? parsed.data.productId : existing.productId;
    if (productId && parsed.data.costAmount === undefined && (parsed.data.quantity !== undefined || parsed.data.productId !== undefined)) {
      const [prod] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, productId), eq(products.companyId, ctx.companyId)));
      if (prod) {
        costAmount = prod.unitCost * quantity;
      }
    }
    const [updated] = await db
      .update(sales)
      .set({
        clientId: parsed.data.clientId !== undefined ? parsed.data.clientId : existing.clientId,
        productId,
        quantity,
        unitPrice,
        totalAmount,
        costAmount,
        channel: parsed.data.channel ?? existing.channel,
        saleDate: parsed.data.saleDate ?? existing.saleDate,
        status: parsed.data.status ?? existing.status,
      })
      .where(and(eq(sales.id, id), eq(sales.companyId, ctx.companyId)))
      .returning();
    res.json({ sale: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/sales/:id failed', error);
  }
});

app.delete('/api/sales/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance', 'sales']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(sales).where(and(eq(sales.id, id), eq(sales.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/sales/:id failed', error);
  }
});

// ---------- Expenses ----------

app.get('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance']);
    if (!ctx) return;
    const rows = await db
      .select()
      .from(expenses)
      .where(eq(expenses.companyId, ctx.companyId))
      .orderBy(desc(expenses.expenseDate), desc(expenses.id));
    res.json({ expenses: rows });
  } catch (error) {
    handleDbError(res, 'GET /api/expenses failed', error);
  }
});

const createExpenseSchema = z.object({
  category: z.string().min(2).max(80),
  label: z.string().min(2).max(160),
  amount: z.number().finite().positive(),
  vendor: z.string().max(120).default(''),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isRecurring: z.boolean().default(false),
  status: z.enum(['paid', 'pending']).default('paid'),
});

app.post('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance']);
    if (!ctx) return;
    const parsed = createExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dépense invalide.' });
      return;
    }
    const [created] = await db
      .insert(expenses)
      .values({ companyId: ctx.companyId, ...parsed.data })
      .returning();
    res.status(201).json({ expense: created });
  } catch (error) {
    handleDbError(res, 'POST /api/expenses failed', error);
  }
});

app.patch('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = createExpenseSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dépense invalide.' });
      return;
    }
    const [updated] = await db
      .update(expenses)
      .set(parsed.data)
      .where(and(eq(expenses.id, id), eq(expenses.companyId, ctx.companyId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Dépense introuvable.' });
      return;
    }
    res.json({ expense: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/expenses/:id failed', error);
  }
});

app.delete('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/expenses/:id failed', error);
  }
});

// ---------- Invoices & Payments ----------

app.get('/api/invoices', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance']);
    if (!ctx) return;
    const [invRows, payRows] = await Promise.all([
      db.select().from(invoices).where(eq(invoices.companyId, ctx.companyId)).orderBy(desc(invoices.issuedDate)),
      db.select().from(payments).where(eq(payments.companyId, ctx.companyId)).orderBy(desc(payments.paymentDate)),
    ]);
    res.json({ invoices: invRows, payments: payRows });
  } catch (error) {
    handleDbError(res, 'GET /api/invoices failed', error);
  }
});

const createInvoiceSchema = z.object({
  invoiceNumber: z.string().min(2).max(60),
  kind: z.enum(['receivable', 'payable']),
  counterparty: z.string().min(2).max(120),
  amount: z.number().finite().positive(),
  issuedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

app.post('/api/invoices', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance']);
    if (!ctx) return;
    const parsed = createInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Facture invalide.' });
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const status = parsed.data.dueDate < today ? 'overdue' : 'pending';
    const [created] = await db
      .insert(invoices)
      .values({ companyId: ctx.companyId, ...parsed.data, paidAmount: 0, status })
      .returning();
    res.status(201).json({ invoice: created });
  } catch (error) {
    handleDbError(res, 'POST /api/invoices failed', error);
  }
});

app.post('/api/invoices/:id/pay', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const [inv] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.companyId)));
    if (!inv) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    const remaining = Math.max(0, inv.amount - inv.paidAmount);
    const payAmount = Number(req.body?.amount ?? remaining);
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      res.status(400).json({ error: 'Montant de paiement invalide.' });
      return;
    }
    const applied = Math.min(remaining, payAmount);
    const nextPaid = inv.paidAmount + applied;
    const nextStatus = nextPaid >= inv.amount - 0.01 ? 'paid' : 'partial';

    await db
      .update(invoices)
      .set({ paidAmount: nextPaid, status: nextStatus })
      .where(eq(invoices.id, inv.id));

    await db.insert(payments).values({
      companyId: ctx.companyId,
      invoiceId: inv.id,
      direction: inv.kind === 'receivable' ? 'in' : 'out',
      amount: applied,
      method: typeof req.body?.method === 'string' ? req.body.method : 'Virement SEPA',
      paymentDate: new Date().toISOString().slice(0, 10),
      reference: `REG-${inv.invoiceNumber}`,
    });

    // Update cash balance
    const [comp] = await db.select().from(companies).where(eq(companies.id, ctx.companyId));
    if (comp) {
      const nextCash = inv.kind === 'receivable' ? comp.cashBalance + applied : Math.max(0, comp.cashBalance - applied);
      await db.update(companies).set({ cashBalance: nextCash }).where(eq(companies.id, ctx.companyId));
    }

    res.json({ ok: true, status: nextStatus, paidAmount: nextPaid });
  } catch (error) {
    handleDbError(res, 'POST /api/invoices/:id/pay failed', error);
  }
});

app.patch('/api/invoices/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = createInvoiceSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Facture invalide.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.companyId)));
    if (!existing) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    const nextAmount = parsed.data.amount ?? existing.amount;
    const nextDue = parsed.data.dueDate ?? existing.dueDate;
    const today = new Date().toISOString().slice(0, 10);
    const nextStatus =
      existing.paidAmount >= nextAmount - 0.01
        ? 'paid'
        : existing.paidAmount > 0
          ? 'partial'
          : nextDue < today
            ? 'overdue'
            : 'pending';
    const [updated] = await db
      .update(invoices)
      .set({ ...parsed.data, status: nextStatus })
      .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.companyId)))
      .returning();
    res.json({ invoice: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/invoices/:id failed', error);
  }
});

app.delete('/api/invoices/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(invoices).where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/invoices/:id failed', error);
  }
});

app.delete('/api/payments/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(payments).where(and(eq(payments.id, id), eq(payments.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/payments/:id failed', error);
  }
});

// ---------- Clients ----------

app.get('/api/clients', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance', 'sales']);
    if (!ctx) return;
    const rows = await db
      .select()
      .from(clients)
      .where(eq(clients.companyId, ctx.companyId))
      .orderBy(desc(clients.acquiredAt));
    res.json({ clients: rows });
  } catch (error) {
    handleDbError(res, 'GET /api/clients failed', error);
  }
});

const createClientSchema = z.object({
  name: z.string().min(2).max(120),
  segment: z.string().min(1).max(60).default('PME'),
  email: z.string().max(120).default(''),
  city: z.string().max(80).default(''),
  status: z.enum(['active', 'at_risk', 'churned']).default('active'),
  acquiredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

app.post('/api/clients', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'sales']);
    if (!ctx) return;
    const parsed = createClientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Client invalide.' });
      return;
    }
    const [created] = await db
      .insert(clients)
      .values({
        companyId: ctx.companyId,
        ...parsed.data,
        acquiredAt: parsed.data.acquiredAt ?? new Date().toISOString().slice(0, 10),
      })
      .returning();
    res.status(201).json({ client: created });
  } catch (error) {
    handleDbError(res, 'POST /api/clients failed', error);
  }
});

app.patch('/api/clients/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'sales']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = createClientSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Client invalide.' });
      return;
    }
    const [updated] = await db
      .update(clients)
      .set(parsed.data)
      .where(and(eq(clients.id, id), eq(clients.companyId, ctx.companyId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Client introuvable.' });
      return;
    }
    res.json({ client: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/clients/:id failed', error);
  }
});

app.delete('/api/clients/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'sales']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(clients).where(and(eq(clients.id, id), eq(clients.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/clients/:id failed', error);
  }
});

// ---------- Employees / HR ----------

app.get('/api/employees', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'hr']);
    if (!ctx) return;
    const rows = await db
      .select()
      .from(employees)
      .where(eq(employees.companyId, ctx.companyId))
      .orderBy(desc(employees.monthlySalary));
    res.json({ employees: rows });
  } catch (error) {
    handleDbError(res, 'GET /api/employees failed', error);
  }
});

const createEmployeeSchema = z.object({
  fullName: z.string().min(2).max(120),
  department: z.string().min(2).max(80),
  position: z.string().min(2).max(100),
  monthlySalary: z.number().finite().positive(),
  status: z.enum(['active', 'leave', 'inactive']).default('active'),
  absenceDaysMonth: z.number().finite().min(0).max(25).default(0),
  productivityScore: z.number().finite().min(0).max(100).default(85),
  hiredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

app.post('/api/employees', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'hr']);
    if (!ctx) return;
    const parsed = createEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données employé invalides.' });
      return;
    }
    const [created] = await db
      .insert(employees)
      .values({
        companyId: ctx.companyId,
        ...parsed.data,
        hiredAt: parsed.data.hiredAt ?? new Date().toISOString().slice(0, 10),
      })
      .returning();
    res.status(201).json({ employee: created });
  } catch (error) {
    handleDbError(res, 'POST /api/employees failed', error);
  }
});

app.patch('/api/employees/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'hr']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = createEmployeeSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données employé invalides.' });
      return;
    }
    const [updated] = await db
      .update(employees)
      .set(parsed.data)
      .where(and(eq(employees.id, id), eq(employees.companyId, ctx.companyId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Employé introuvable.' });
      return;
    }
    res.json({ employee: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/employees/:id failed', error);
  }
});

app.delete('/api/employees/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'hr']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(employees).where(and(eq(employees.id, id), eq(employees.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/employees/:id failed', error);
  }
});

// ---------- Inventory, Products & Suppliers ----------

app.get('/api/inventory', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'inventory', 'sales']);
    if (!ctx) return;
    const [prodRows, suppRows, movRows] = await Promise.all([
      db.select().from(products).where(eq(products.companyId, ctx.companyId)).orderBy(products.stockQty),
      db.select().from(suppliers).where(eq(suppliers.companyId, ctx.companyId)),
      db.select().from(stockMovements).where(eq(stockMovements.companyId, ctx.companyId)).orderBy(desc(stockMovements.movementDate), desc(stockMovements.id)),
    ]);
    const sMap = new Map(suppRows.map((s) => [s.id, s.name]));
    const pMap = new Map(prodRows.map((p) => [p.id, p.name]));
    res.json({
      products: prodRows.map((p) => ({ ...p, supplierName: p.supplierId ? (sMap.get(p.supplierId) ?? '—') : '—' })),
      suppliers: suppRows,
      movements: movRows.map((m) => ({ ...m, productName: pMap.get(m.productId) ?? 'Produit' })),
    });
  } catch (error) {
    handleDbError(res, 'GET /api/inventory failed', error);
  }
});

const createProductSchema = z.object({
  supplierId: z.number().int().positive().nullable().optional(),
  sku: z.string().min(2).max(50),
  name: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  unitPrice: z.number().finite().min(0),
  unitCost: z.number().finite().min(0),
  stockQty: z.number().int().min(0).default(0),
  minStockQty: z.number().int().min(0).default(10),
});

app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'inventory']);
    if (!ctx) return;
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Produit invalide.' });
      return;
    }
    const [created] = await db
      .insert(products)
      .values({ companyId: ctx.companyId, ...parsed.data, supplierId: parsed.data.supplierId ?? null })
      .returning();
    res.status(201).json({ product: created });
  } catch (error) {
    handleDbError(res, 'POST /api/products failed', error);
  }
});

app.patch('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'inventory', 'sales']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = createProductSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Produit invalide.' });
      return;
    }
    const [updated] = await db
      .update(products)
      .set(parsed.data)
      .where(and(eq(products.id, id), eq(products.companyId, ctx.companyId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    res.json({ product: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/products/:id failed', error);
  }
});

app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'inventory']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(products).where(and(eq(products.id, id), eq(products.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/products/:id failed', error);
  }
});

const stockMoveSchema = z.object({
  productId: z.number().int().positive(),
  direction: z.enum(['in', 'out']),
  quantity: z.number().int().positive(),
  reason: z.string().min(2).max(160),
});

app.post('/api/stock-movements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'inventory']);
    if (!ctx) return;
    const parsed = stockMoveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Mouvement de stock invalide.' });
      return;
    }
    const [prod] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, parsed.data.productId), eq(products.companyId, ctx.companyId)));
    if (!prod) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const nextQty =
      parsed.data.direction === 'in'
        ? prod.stockQty + parsed.data.quantity
        : Math.max(0, prod.stockQty - parsed.data.quantity);
    await db.update(products).set({ stockQty: nextQty }).where(eq(products.id, prod.id));
    const [mov] = await db
      .insert(stockMovements)
      .values({
        companyId: ctx.companyId,
        productId: prod.id,
        direction: parsed.data.direction,
        quantity: parsed.data.quantity,
        reason: parsed.data.reason,
        movementDate: new Date().toISOString().slice(0, 10),
      })
      .returning();
    res.status(201).json({ movement: mov, stockQty: nextQty });
  } catch (error) {
    handleDbError(res, 'POST /api/stock-movements failed', error);
  }
});

const createSupplierSchema = z.object({
  name: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  email: z.string().max(120).default(''),
  leadTimeDays: z.number().int().min(1).max(180).default(7),
  rating: z.number().finite().min(1).max(5).default(4.5),
});

app.post('/api/suppliers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'inventory']);
    if (!ctx) return;
    const parsed = createSupplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Fournisseur invalide.' });
      return;
    }
    const [created] = await db
      .insert(suppliers)
      .values({ companyId: ctx.companyId, ...parsed.data })
      .returning();
    res.status(201).json({ supplier: created });
  } catch (error) {
    handleDbError(res, 'POST /api/suppliers failed', error);
  }
});

app.patch('/api/suppliers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'inventory']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = createSupplierSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Fournisseur invalide.' });
      return;
    }
    const [updated] = await db
      .update(suppliers)
      .set(parsed.data)
      .where(and(eq(suppliers.id, id), eq(suppliers.companyId, ctx.companyId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Fournisseur introuvable.' });
      return;
    }
    res.json({ supplier: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/suppliers/:id failed', error);
  }
});

app.delete('/api/suppliers/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'inventory']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(suppliers).where(and(eq(suppliers.id, id), eq(suppliers.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/suppliers/:id failed', error);
  }
});

// ---------- Objectives ----------

const objectiveSchema = z.object({
  department: z.string().min(2).max(80),
  title: z.string().min(2).max(160),
  metricKey: z.string().min(2).max(60).default('custom'),
  targetValue: z.number().finite().positive(),
  currentValue: z.number().finite().min(0).default(0),
  periodLabel: z.string().min(1).max(60),
});

app.post('/api/objectives', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance', 'sales']);
    if (!ctx) return;
    const parsed = objectiveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Objectif invalide.' });
      return;
    }
    const [created] = await db
      .insert(objectives)
      .values({ companyId: ctx.companyId, ...parsed.data })
      .returning();
    res.status(201).json({ objective: created });
  } catch (error) {
    handleDbError(res, 'POST /api/objectives failed', error);
  }
});

app.patch('/api/objectives/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director', 'finance', 'sales']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const parsed = objectiveSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Objectif invalide.' });
      return;
    }
    const [updated] = await db
      .update(objectives)
      .set(parsed.data)
      .where(and(eq(objectives.id, id), eq(objectives.companyId, ctx.companyId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Objectif introuvable.' });
      return;
    }
    res.json({ objective: updated });
  } catch (error) {
    handleDbError(res, 'PATCH /api/objectives/:id failed', error);
  }
});

app.delete('/api/objectives/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(objectives).where(and(eq(objectives.id, id), eq(objectives.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/objectives/:id failed', error);
  }
});

// ---------- Alerts & Reports ----------

app.get('/api/alerts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.companyId, ctx.companyId))
      .orderBy(desc(notifications.detectedDate), desc(notifications.id));
    res.json({ alerts: rows });
  } catch (error) {
    handleDbError(res, 'GET /api/alerts failed', error);
  }
});

app.patch('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db
      .update(notifications)
      .set({ isRead: Boolean(req.body?.isRead ?? true) })
      .where(and(eq(notifications.id, id), eq(notifications.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'PATCH /api/alerts/:id failed', error);
  }
});

app.delete('/api/alerts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db.delete(notifications).where(and(eq(notifications.id, id), eq(notifications.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /api/alerts/:id failed', error);
  }
});

app.post('/api/alerts/scan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const dashboard = await computeDashboard(ctx.companyId, ctx.role, 'month');
    const existing = await db.select().from(notifications).where(eq(notifications.companyId, ctx.companyId));
    const existingTitles = new Set(existing.map((e) => e.title));
    const today = new Date().toISOString().slice(0, 10);
    let createdCount = 0;

    for (const anomaly of dashboard.anomalies) {
      if (!existingTitles.has(anomaly.title)) {
        await db.insert(notifications).values({
          companyId: ctx.companyId,
          severity: anomaly.severity,
          category: anomaly.type === 'stock_risk' ? 'Stock' : anomaly.type === 'expense_spike' ? 'Dépenses' : 'Finance',
          title: anomaly.title,
          description: anomaly.detail,
          recommendedAction: 'Consulter le module concerné et l’assistant IA pour évaluer les options correctives.',
          isRead: false,
          detectedDate: today,
        });
        createdCount += 1;
      }
    }

    const updated = await db
      .select()
      .from(notifications)
      .where(eq(notifications.companyId, ctx.companyId))
      .orderBy(desc(notifications.detectedDate), desc(notifications.id));
    res.json({ alerts: updated, createdCount });
  } catch (error) {
    handleDbError(res, 'POST /api/alerts/scan failed', error);
  }
});

app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const rows = await db
      .select()
      .from(reports)
      .where(eq(reports.companyId, ctx.companyId))
      .orderBy(desc(reports.createdAt));
    res.json({ reports: rows });
  } catch (error) {
    handleDbError(res, 'GET /api/reports failed', error);
  }
});

app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const reportType = typeof req.body?.reportType === 'string' ? req.body.reportType.trim() : 'Analytique';
    const periodLabel = typeof req.body?.periodLabel === 'string' ? req.body.periodLabel.trim() : 'Période active';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Titre de rapport requis.' });
      return;
    }
    const [created] = await db
      .insert(reports)
      .values({
        companyId: ctx.companyId,
        createdByUserId: ctx.userId,
        title,
        reportType,
        periodLabel,
        summary,
      })
      .returning();
    res.status(201).json({ report: created });
  } catch (error) {
    handleDbError(res, 'POST /api/reports failed', error);
  }
});

// ---------- Multi-User RBAC Members ----------

app.get('/api/members', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'director']);
    if (!ctx) return;
    const rows = await db
      .select({
        id: memberships.id,
        userId: users.id,
        email: users.email,
        displayName: users.displayName,
        role: memberships.role,
        createdAt: memberships.createdAt,
      })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .where(eq(memberships.companyId, ctx.companyId));
    res.json({ members: rows });
  } catch (error) {
    handleDbError(res, 'GET /api/members failed', error);
  }
});

app.post('/api/members', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin']);
    if (!ctx) return;
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = typeof req.body?.role === 'string' ? req.body.role : 'director';
    if (!email || !VALID_ROLES.includes(role as UserRole)) {
      res.status(400).json({ error: 'Adresse e-mail ou rôle invalide.' });
      return;
    }
    const [targetUser] = await db.select().from(users).where(eq(users.email, email));
    if (!targetUser) {
      res.status(404).json({
        error: 'Cet utilisateur ne s’est pas encore connecté à la plateforme. Demandez-lui de se connecter une première fois avec Google puis réessayez.',
      });
      return;
    }
    const [created] = await db
      .insert(memberships)
      .values({ userId: targetUser.id, companyId: ctx.companyId, role, isDefault: false })
      .onConflictDoUpdate({
        target: [memberships.userId, memberships.companyId],
        set: { role },
      })
      .returning();
    res.status(201).json({ membership: created });
  } catch (error) {
    handleDbError(res, 'POST /api/members failed', error);
  }
});

app.patch('/api/members/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin']);
    if (!ctx) return;
    const id = parseId(req.params.id);
    const role = typeof req.body?.role === 'string' ? req.body.role : '';
    if (!id || !VALID_ROLES.includes(role as UserRole)) {
      res.status(400).json({ error: 'Rôle invalide.' });
      return;
    }
    await db
      .update(memberships)
      .set({ role })
      .where(and(eq(memberships.id, id), eq(memberships.companyId, ctx.companyId)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'PATCH /api/members/:id failed', error);
  }
});

// ---------- Bulk Data Import (CSV / Excel JSON rows) ----------

const importSchema = z.object({
  target: z.enum(['sales', 'expenses', 'clients', 'products', 'employees']),
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
});

app.post('/api/import', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res, ['admin', 'finance', 'sales', 'inventory']);
    if (!ctx) return;
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Format d’importation invalide.' });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    let imported = 0;
    const errors: string[] = [];

    for (let i = 0; i < parsed.data.rows.length; i++) {
      const r = parsed.data.rows[i];
      const str = (keys: string[], fallback = '') => {
        for (const k of keys) {
          const val = r[k];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            return String(val).trim();
          }
        }
        return fallback;
      };
      const num = (keys: string[], fallback = NaN) => {
        const s = str(keys).replace(/\s/g, '').replace(',', '.');
        if (!s) return fallback;
        const n = Number(s);
        return Number.isFinite(n) ? n : NaN;
      };

      if (parsed.data.target === 'expenses') {
        const label = str(['label', 'libelle', 'description', 'name']);
        const category = str(['category', 'categorie'], 'Autres');
        const amount = num(['amount', 'montant']);
        const expenseDate = str(['date', 'expenseDate', 'expense_date'], today).slice(0, 10);
        if (!label || !Number.isFinite(amount) || amount <= 0) {
          errors.push(`Ligne ${i + 1}: libellé ou montant invalide.`);
          continue;
        }
        await db.insert(expenses).values({
          companyId: ctx.companyId,
          label,
          category,
          amount,
          vendor: str(['vendor', 'fournisseur']),
          expenseDate: /^\d{4}-\d{2}-\d{2}$/.test(expenseDate) ? expenseDate : today,
          isRecurring: false,
          status: 'paid',
        });
        imported += 1;
      } else if (parsed.data.target === 'clients') {
        const name = str(['name', 'nom', 'client']);
        if (!name) {
          errors.push(`Ligne ${i + 1}: nom client manquant.`);
          continue;
        }
        await db.insert(clients).values({
          companyId: ctx.companyId,
          name,
          segment: str(['segment'], 'PME'),
          email: str(['email', 'mail']),
          city: str(['city', 'ville']),
          status: 'active',
          acquiredAt: today,
        });
        imported += 1;
      } else if (parsed.data.target === 'products') {
        const name = str(['name', 'nom', 'produit']);
        const sku = str(['sku', 'code', 'reference'], `SKU-${Date.now()}-${i}`);
        const unitPrice = num(['unitPrice', 'prix', 'price']);
        const unitCost = num(['unitCost', 'cout', 'cost'], 0);
        const stockQty = Math.max(0, Math.round(num(['stockQty', 'stock', 'quantite'], 0)));
        if (!name || !Number.isFinite(unitPrice) || unitPrice < 0) {
          errors.push(`Ligne ${i + 1}: nom ou prix invalide.`);
          continue;
        }
        await db.insert(products).values({
          companyId: ctx.companyId,
          name,
          sku,
          category: str(['category', 'categorie'], 'Général'),
          unitPrice,
          unitCost: Number.isFinite(unitCost) ? unitCost : 0,
          stockQty: Number.isFinite(stockQty) ? stockQty : 0,
          minStockQty: 10,
        });
        imported += 1;
      } else if (parsed.data.target === 'sales') {
        const quantity = Math.max(1, Math.round(num(['quantity', 'quantite', 'qty'], 1)));
        const unitPrice = num(['unitPrice', 'prix', 'price', 'amount', 'montant']);
        const saleDate = str(['date', 'saleDate', 'sale_date'], today).slice(0, 10);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          errors.push(`Ligne ${i + 1}: prix/montant manquant ou invalide.`);
          continue;
        }
        const costRaw = num(['cost', 'cout', 'costAmount'], unitPrice * quantity * 0.45);
        await db.insert(sales).values({
          companyId: ctx.companyId,
          quantity,
          unitPrice,
          totalAmount: unitPrice * quantity,
          costAmount: Number.isFinite(costRaw) ? costRaw : 0,
          channel: str(['channel', 'canal'], 'Import CSV'),
          saleDate: /^\d{4}-\d{2}-\d{2}$/.test(saleDate) ? saleDate : today,
          status: 'completed',
        });
        imported += 1;
      } else if (parsed.data.target === 'employees') {
        const fullName = str(['fullName', 'nom', 'name']);
        const monthlySalary = num(['monthlySalary', 'salaire', 'salary']);
        if (!fullName || !Number.isFinite(monthlySalary) || monthlySalary <= 0) {
          errors.push(`Ligne ${i + 1}: nom ou salaire invalide.`);
          continue;
        }
        await db.insert(employees).values({
          companyId: ctx.companyId,
          fullName,
          department: str(['department', 'departement'], 'Opérations'),
          position: str(['position', 'poste'], 'Collaborateur'),
          monthlySalary,
          status: 'active',
          absenceDaysMonth: 0,
          productivityScore: 85,
          hiredAt: today,
        });
        imported += 1;
      }
    }

    res.json({ imported, skipped: errors.length, errors: errors.slice(0, 15) });
  } catch (error) {
    handleDbError(res, 'POST /api/import failed', error);
  }
});

// ---------- AI Business Assistant (Server-Side Gemini API) ----------

app.post('/api/assistant/analyze', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ctx = await resolveAccess(req, res);
    if (!ctx) return;
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const lang: Language = req.body?.lang === 'en' ? 'en' : 'fr';
    const rawPreset = String(req.body?.preset ?? 'month');
    const preset: PeriodPreset = ['today', 'week', 'month', 'quarter', 'year', 'custom'].includes(rawPreset)
      ? (rawPreset as PeriodPreset)
      : 'month';
    if (!question || question.length > 1000) {
      res.status(400).json({ error: 'Veuillez poser une question valide (1 000 caractères max).' });
      return;
    }

    const dashboard = await computeDashboard(ctx.companyId, ctx.role, preset);
    const analysis = await analyzeBusinessData(question, dashboard, lang);
    res.json({ analysis });
  } catch (error: unknown) {
    console.error('AI assistant failed:', error);
    const message =
      error instanceof Error && error.message.includes('API_KEY')
        ? 'Clé API IA non configurée dans les paramètres serveur.'
        : 'Impossible de générer l’analyse IA pour le moment. Réessayez.';
    res.status(502).json({ error: message });
  }
});

// ---------- Frontend Middleware / Static Serving ----------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`SMART BUSINESS INTELLIGENCE server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
