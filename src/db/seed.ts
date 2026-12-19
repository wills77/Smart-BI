import { eq } from 'drizzle-orm';
import { db } from './index.ts';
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
} from './schema.ts';

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgo(n: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() - n);
  return formatIsoDate(dt);
}

function daysAhead(n: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + n);
  return formatIsoDate(dt);
}

export async function upsertUser(uid: string, email: string, displayName: string, avatarUrl: string) {
  try {
    const [user] = await db
      .insert(users)
      .values({ uid, email, displayName, avatarUrl })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName, avatarUrl },
      })
      .returning();
    return user;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Erreur lors de la synchronisation du profil utilisateur.', { cause: error });
  }
}

export async function seedDemoCompanyData(companyId: number, creatorUserId: number) {
  // Suppliers
  const supplierRows = await db
    .insert(suppliers)
    .values([
      {
        companyId,
        name: 'Hexagone Hardware SAS',
        category: 'Équipements IT',
        email: 'commandes@hexagone-hw.fr',
        leadTimeDays: 5,
        rating: 4.8,
      },
      {
        companyId,
        name: 'Alpine Logistics Group',
        category: 'Composants & Stock',
        email: 'b2b@alpine-logistics.eu',
        leadTimeDays: 9,
        rating: 4.4,
      },
      {
        companyId,
        name: 'Lumière Bureau Pro',
        category: 'Fournitures',
        email: 'contact@lumiere-bureau.fr',
        leadTimeDays: 4,
        rating: 4.6,
      },
      {
        companyId,
        name: 'EuroTech Connect',
        category: 'Capteurs & IoT',
        email: 'supply@eurotech-connect.de',
        leadTimeDays: 12,
        rating: 4.2,
      },
    ])
    .returning();

  // Products
  const productRows = await db
    .insert(products)
    .values([
      {
        companyId,
        supplierId: supplierRows[0].id,
        sku: 'SBI-PRO-100',
        name: 'Station Analytique Pro X1',
        category: 'Systèmes BI',
        unitPrice: 2890,
        unitCost: 1420,
        stockQty: 26,
        minStockQty: 10,
      },
      {
        companyId,
        supplierId: supplierRows[0].id,
        sku: 'SBI-LIC-ENT',
        name: 'Suite Cloud Entreprise (Annuel)',
        category: 'Logiciels',
        unitPrice: 4200,
        unitCost: 680,
        stockQty: 180,
        minStockQty: 20,
      },
      {
        companyId,
        supplierId: supplierRows[3].id,
        sku: 'IOT-SNS-240',
        name: 'Module Télémétrie Edge S4',
        category: 'IoT',
        unitPrice: 640,
        unitCost: 310,
        stockQty: 7, // alert: below min
        minStockQty: 18,
      },
      {
        companyId,
        supplierId: supplierRows[1].id,
        sku: 'SEC-GW-500',
        name: 'Passerelle Réseau Sécurisée G5',
        category: 'Infrastructure',
        unitPrice: 1490,
        unitCost: 820,
        stockQty: 0, // alert: stockout
        minStockQty: 8,
      },
      {
        companyId,
        supplierId: supplierRows[2].id,
        sku: 'SRV-AUD-01',
        name: 'Pack Audit & Intégration BI',
        category: 'Services',
        unitPrice: 3600,
        unitCost: 1250,
        stockQty: 95,
        minStockQty: 10,
      },
      {
        companyId,
        supplierId: supplierRows[1].id,
        sku: 'ACC-RACK-90',
        name: 'Baie Modulaire Rack R9',
        category: 'Infrastructure',
        unitPrice: 920,
        unitCost: 690,
        stockQty: 44, // slow moving capital
        minStockQty: 6,
      },
      {
        companyId,
        supplierId: supplierRows[3].id,
        sku: 'IOT-HUB-88',
        name: 'Hub Agrégateur Terrain H8',
        category: 'IoT',
        unitPrice: 1180,
        unitCost: 590,
        stockQty: 14,
        minStockQty: 12,
      },
      {
        companyId,
        supplierId: supplierRows[2].id,
        sku: 'ACC-CAB-KIT',
        name: 'Kit Connectique Optique Pro',
        category: 'Fournitures',
        unitPrice: 195,
        unitCost: 118,
        stockQty: 62,
        minStockQty: 20,
      },
    ])
    .returning();

  // Clients
  const clientRows = await db
    .insert(clients)
    .values([
      { companyId, name: 'Groupe Valois Industrie', segment: 'Grand Compte', email: 'finance@valois-ind.fr', city: 'Lyon', status: 'active', acquiredAt: daysAgo(340) },
      { companyId, name: 'Atelier Mercure SAS', segment: 'ETI', email: 'direction@mercure-sas.fr', city: 'Paris', status: 'active', acquiredAt: daysAgo(290) },
      { companyId, name: 'Nordic Retail France', segment: 'Grand Compte', email: 'achats@nordicretail.fr', city: 'Lille', status: 'active', acquiredAt: daysAgo(250) },
      { companyId, name: 'BioSanté Laboratoire', segment: 'ETI', email: 'ops@biosante-lab.fr', city: 'Bordeaux', status: 'active', acquiredAt: daysAgo(210) },
      { companyId, name: 'Énergie Loire SARL', segment: 'PME', email: 'compta@energie-loire.fr', city: 'Nantes', status: 'active', acquiredAt: daysAgo(140) },
      { companyId, name: 'Transport Horizon', segment: 'ETI', email: 'dg@transport-horizon.fr', city: 'Marseille', status: 'at_risk', acquiredAt: daysAgo(310) },
      { companyId, name: 'Maison Delacroix', segment: 'PME', email: 'gestion@delacroix.fr', city: 'Toulouse', status: 'active', acquiredAt: daysAgo(22) },
      { companyId, name: 'Krono Logistique', segment: 'PME', email: 'contact@krono-log.fr', city: 'Strasbourg', status: 'active', acquiredAt: daysAgo(11) },
      { companyId, name: 'Optimum Conseil', segment: 'PME', email: 'admin@optimum-conseil.fr', city: 'Rennes', status: 'churned', acquiredAt: daysAgo(360) },
      { companyId, name: 'Cité Numérique SA', segment: 'Grand Compte', email: 'it@citenumerique.fr', city: 'Paris', status: 'active', acquiredAt: daysAgo(55) },
    ])
    .returning();

  // Employees
  await db.insert(employees).values([
    { companyId, fullName: 'Claire Moreau', department: 'Direction', position: 'Directrice Générale', monthlySalary: 7800, status: 'active', absenceDaysMonth: 0, productivityScore: 95, hiredAt: daysAgo(920) },
    { companyId, fullName: 'Lucas Bernard', department: 'Finance', position: 'Responsable Financier', monthlySalary: 5600, status: 'active', absenceDaysMonth: 0.5, productivityScore: 91, hiredAt: daysAgo(680) },
    { companyId, fullName: 'Sophie Laurent', department: 'Commercial', position: 'Directrice Commerciale', monthlySalary: 6100, status: 'active', absenceDaysMonth: 0, productivityScore: 94, hiredAt: daysAgo(710) },
    { companyId, fullName: 'Thomas Petit', department: 'Commercial', position: 'Ingénieur Grands Comptes', monthlySalary: 4400, status: 'active', absenceDaysMonth: 1, productivityScore: 88, hiredAt: daysAgo(410) },
    { companyId, fullName: 'Inès Benali', department: 'Commercial', position: 'Chargée de Clientèle', monthlySalary: 3500, status: 'active', absenceDaysMonth: 0, productivityScore: 84, hiredAt: daysAgo(215) },
    { companyId, fullName: 'Antoine Girard', department: 'Opérations & Stock', position: 'Responsable Logistique', monthlySalary: 4300, status: 'active', absenceDaysMonth: 1.5, productivityScore: 82, hiredAt: daysAgo(530) },
    { companyId, fullName: 'Camille Roux', department: 'Opérations & Stock', position: 'Gestionnaire Stock', monthlySalary: 3100, status: 'leave', absenceDaysMonth: 3, productivityScore: 76, hiredAt: daysAgo(290) },
    { companyId, fullName: 'Nicolas Fournier', department: 'Tech & Produit', position: 'Lead Data Engineer', monthlySalary: 5900, status: 'active', absenceDaysMonth: 0, productivityScore: 93, hiredAt: daysAgo(600) },
    { companyId, fullName: 'Élodie Mercier', department: 'Tech & Produit', position: 'Analyste BI Senior', monthlySalary: 4600, status: 'active', absenceDaysMonth: 0.5, productivityScore: 90, hiredAt: daysAgo(340) },
    { companyId, fullName: 'Julien Lefèvre', department: 'RH & Admin', position: 'Responsable RH', monthlySalary: 4500, status: 'active', absenceDaysMonth: 0, productivityScore: 86, hiredAt: daysAgo(470) },
  ]);

  // Deterministic realistic sales spanning 12 months (including today/this week/this month)
  const channels = ['Direct', 'Partenaire', 'E-commerce', 'Appel d’offres'];
  const saleValues: Array<typeof sales.$inferInsert> = [];

  for (let i = 0; i < 110; i++) {
    // Spread densely across recent 90 days and evenly over the full year
    const offset = i < 14 ? i % 7 : i < 36 ? 7 + ((i * 2) % 23) : 30 + ((i * 3) % 330);
    const productIdx = (i * 3 + (offset < 45 ? 1 : 0)) % productRows.length;
    const product = productRows[productIdx];
    const client = clientRows[(i * 5) % (clientRows.length - 1)]; // avoid churned client for recent
    const qty = product.category === 'Logiciels' ? 1 + (i % 3) : 1 + (i % 5);
    // Slight realistic dip in recent 10–35 days for IoT to trigger analytical nuance, strong software growth
    const seasonalFactor = offset < 60 ? 1.12 : offset > 180 ? 0.92 : 1.0;
    const unitPrice = Math.round(product.unitPrice * seasonalFactor);
    const totalAmount = unitPrice * qty;
    const costAmount = Math.round(product.unitCost * qty);

    saleValues.push({
      companyId,
      clientId: client.id,
      productId: product.id,
      quantity: qty,
      unitPrice,
      totalAmount,
      costAmount,
      channel: channels[i % channels.length],
      saleDate: daysAgo(offset),
      status: i === 4 ? 'pending' : 'completed',
    });
  }
  await db.insert(sales).values(saleValues);

  // Expenses spanning 12 months including one notable anomaly in Marketing/Cloud last 20 days
  const expenseValues: Array<typeof expenses.$inferInsert> = [];
  for (let month = 0; month < 12; month++) {
    const baseOffset = month * 30 + 3;
    expenseValues.push(
      {
        companyId,
        category: 'Salaires & Charges',
        label: `Masse salariale M-${month}`,
        amount: month < 3 ? 52800 : 49800,
        vendor: 'Paie Interne',
        expenseDate: daysAgo(baseOffset),
        isRecurring: true,
        status: 'paid',
      },
      {
        companyId,
        category: 'Cloud & IT',
        label: 'Hébergement Cloud & Licences',
        amount: month === 0 ? 11400 : 6200 + (month % 3) * 350, // anomaly in current month!
        vendor: 'CloudEurope Infrastructure',
        expenseDate: daysAgo(baseOffset + 1),
        isRecurring: true,
        status: 'paid',
      },
      {
        companyId,
        category: 'Marketing & Acquisition',
        label: 'Campagnes B2B & Salons',
        amount: month === 1 ? 14800 : 5400 + (month % 4) * 600,
        vendor: 'Agence Horizon Digital',
        expenseDate: daysAgo(baseOffset + 4),
        isRecurring: false,
        status: 'paid',
      },
      {
        companyId,
        category: 'Loyer & Bureaux',
        label: 'Loyer Siège & Charges',
        amount: 6800,
        vendor: 'Foncière Métropole',
        expenseDate: daysAgo(baseOffset + 2),
        isRecurring: true,
        status: 'paid',
      },
      {
        companyId,
        category: 'Logistique & Transport',
        label: 'Fret & Livraisons Clients',
        amount: 2900 + (month % 5) * 420,
        vendor: 'Alpine Logistics Group',
        expenseDate: daysAgo(baseOffset + 5),
        isRecurring: false,
        status: month === 0 ? 'pending' : 'paid',
      },
    );
  }
  await db.insert(expenses).values(expenseValues);

  // Invoices (receivables & payables)
  const invoiceRows = await db
    .insert(invoices)
    .values([
      {
        companyId,
        clientId: clientRows[0].id,
        invoiceNumber: 'FAC-2026-0142',
        kind: 'receivable',
        counterparty: 'Groupe Valois Industrie',
        amount: 28400,
        paidAmount: 28400,
        issuedDate: daysAgo(28),
        dueDate: daysAgo(2),
        status: 'paid',
      },
      {
        companyId,
        clientId: clientRows[2].id,
        invoiceNumber: 'FAC-2026-0148',
        kind: 'receivable',
        counterparty: 'Nordic Retail France',
        amount: 19600,
        paidAmount: 0,
        issuedDate: daysAgo(42),
        dueDate: daysAgo(12),
        status: 'overdue',
      },
      {
        companyId,
        clientId: clientRows[5].id,
        invoiceNumber: 'FAC-2026-0151',
        kind: 'receivable',
        counterparty: 'Transport Horizon',
        amount: 12800,
        paidAmount: 4000,
        issuedDate: daysAgo(37),
        dueDate: daysAgo(7),
        status: 'overdue',
      },
      {
        companyId,
        clientId: clientRows[9].id,
        invoiceNumber: 'FAC-2026-0159',
        kind: 'receivable',
        counterparty: 'Cité Numérique SA',
        amount: 24500,
        paidAmount: 0,
        issuedDate: daysAgo(9),
        dueDate: daysAhead(21),
        status: 'pending',
      },
      {
        companyId,
        clientId: null,
        invoiceNumber: 'FRN-2026-0081',
        kind: 'payable',
        counterparty: 'Hexagone Hardware SAS',
        amount: 14200,
        paidAmount: 0,
        issuedDate: daysAgo(14),
        dueDate: daysAhead(16),
        status: 'pending',
      },
      {
        companyId,
        clientId: null,
        invoiceNumber: 'FRN-2026-0084',
        kind: 'payable',
        counterparty: 'CloudEurope Infrastructure',
        amount: 11400,
        paidAmount: 5000,
        issuedDate: daysAgo(18),
        dueDate: daysAhead(4),
        status: 'partial',
      },
    ])
    .returning();

  // Payments
  await db.insert(payments).values([
    {
      companyId,
      invoiceId: invoiceRows[0].id,
      direction: 'in',
      amount: 28400,
      method: 'Virement SEPA',
      paymentDate: daysAgo(4),
      reference: 'VIR-VALOIS-142',
    },
    {
      companyId,
      invoiceId: invoiceRows[2].id,
      direction: 'in',
      amount: 4000,
      method: 'Virement SEPA',
      paymentDate: daysAgo(14),
      reference: 'VIR-HORIZON-AC',
    },
    {
      companyId,
      invoiceId: invoiceRows[5].id,
      direction: 'out',
      amount: 5000,
      method: 'Prélèvement',
      paymentDate: daysAgo(6),
      reference: 'PRLV-CLOUD-084',
    },
  ]);

  // Stock movements
  await db.insert(stockMovements).values([
    { companyId, productId: productRows[0].id, direction: 'in', quantity: 15, reason: 'Réapprovisionnement fournisseur', movementDate: daysAgo(18) },
    { companyId, productId: productRows[0].id, direction: 'out', quantity: 6, reason: 'Livraison commandes B2B', movementDate: daysAgo(6) },
    { companyId, productId: productRows[2].id, direction: 'out', quantity: 14, reason: 'Déploiement Nordic Retail', movementDate: daysAgo(9) },
    { companyId, productId: productRows[3].id, direction: 'out', quantity: 8, reason: 'Commandes urgentes Q4', movementDate: daysAgo(4) },
    { companyId, productId: productRows[5].id, direction: 'in', quantity: 20, reason: 'Lot trimestriel Alpine', movementDate: daysAgo(52) },
  ]);

  // Objectives
  await db.insert(objectives).values([
    { companyId, department: 'Commercial', title: 'Chiffre d’affaires annuel', metricKey: 'revenue', targetValue: 1250000, currentValue: 1094500, periodLabel: '2026' },
    { companyId, department: 'Finance', title: 'Marge nette cible', metricKey: 'net_margin', targetValue: 18, currentValue: 14.2, periodLabel: 'T4 2026' },
    { companyId, department: 'Commercial', title: 'Nouveaux clients actifs', metricKey: 'new_clients', targetValue: 18, currentValue: 14, periodLabel: '2026' },
    { companyId, department: 'Opérations & Stock', title: 'Taux de disponibilité stock', metricKey: 'stock_availability', targetValue: 96, currentValue: 75, periodLabel: 'T4 2026' },
  ]);

  // Smart Alerts (initial generated baseline; also refreshed dynamically by API)
  await db.insert(notifications).values([
    {
      companyId,
      severity: 'high',
      category: 'Stock',
      title: 'Rupture de stock critique : Passerelle Réseau G5',
      description: 'Le produit SEC-GW-500 affiche 0 unité disponible pour un seuil minimum fixé à 8 unités.',
      recommendedAction: 'Lancer une commande urgente auprès de Alpine Logistics Group (délai moyen : 9 jours).',
      isRead: false,
      detectedDate: daysAgo(1),
    },
    {
      companyId,
      severity: 'high',
      category: 'Finance',
      title: 'Factures clients en retard : 28 400 €',
      description: 'FAC-2026-0148 (Nordic Retail France, 19 600 €) et FAC-2026-0151 (Transport Horizon, solde 8 800 €) ont dépassé leur échéance.',
      recommendedAction: 'Déclencher une relance formelle et geler les livraisons additionnelles non garanties.',
      isRead: false,
      detectedDate: daysAgo(2),
    },
    {
      companyId,
      severity: 'medium',
      category: 'Dépenses',
      title: 'Hausse inhabituelle du poste Cloud & IT (+76 %)',
      description: 'La dépense Cloud & IT atteint 11 400 € ce mois contre une moyenne de 6 450 € sur les 11 mois précédents.',
      recommendedAction: 'Auditer la facturation CloudEurope Infrastructure et résilier les instances inutilisées.',
      isRead: false,
      detectedDate: daysAgo(3),
    },
    {
      companyId,
      severity: 'medium',
      category: 'Stock',
      title: 'Seuil minimum franchi : Module Télémétrie Edge S4',
      description: '7 unités restantes en stock contre un minimum de 18 unités requis.',
      recommendedAction: 'Prévoir un réapprovisionnement de 25 unités auprès de EuroTech Connect (délai 12 jours).',
      isRead: false,
      detectedDate: daysAgo(4),
    },
    {
      companyId,
      severity: 'low',
      category: 'Trésorerie',
      title: 'Immobilisation sur Baie Modulaire Rack R9',
      description: '44 unités immobilisent 30 360 € de trésorerie avec une rotation lente sur les 60 derniers jours.',
      recommendedAction: 'Envisager une remise groupée avec la Station Analytique Pro X1 pour accélérer la rotation.',
      isRead: true,
      detectedDate: daysAgo(6),
    },
  ]);

  // Saved Reports
  await db.insert(reports).values([
    {
      companyId,
      createdByUserId: creatorUserId,
      title: 'Synthèse Exécutive Mensuelle',
      reportType: 'Financier & Commercial',
      periodLabel: '30 derniers jours',
      summary: 'Progression du logiciel cloud et hausse ponctuelle des coûts Cloud & IT détectée.',
    },
    {
      companyId,
      createdByUserId: creatorUserId,
      title: 'Revue Risques Stock & Créances',
      reportType: 'Opérations',
      periodLabel: 'T4 2026',
      summary: '1 rupture critique, 1 alerte seuil minimum et 2 factures échues nécessitent une action rapide.',
    },
  ]);
}

export async function ensureUserHasCompany(userId: number, displayName: string) {
  const existing = await db
    .select({
      membershipId: memberships.id,
      role: memberships.role,
      companyId: companies.id,
      companyName: companies.name,
      industry: companies.industry,
      currency: companies.currency,
      isDemo: companies.isDemo,
    })
    .from(memberships)
    .innerJoin(companies, eq(memberships.companyId, companies.id))
    .where(eq(memberships.userId, userId));

  if (existing.length > 0) {
    return existing;
  }

  // Provision a clearly labeled demo company on first login
  const [company] = await db
    .insert(companies)
    .values({
      name: 'Atelier Nord SAS',
      industry: 'Logiciels BI & Distribution Tech',
      currency: 'EUR',
      taxRate: 25,
      cashBalance: 248500,
      isDemo: true,
    })
    .returning();

  await db.insert(memberships).values({
    userId,
    companyId: company.id,
    role: 'admin',
    isDefault: true,
  });

  await seedDemoCompanyData(company.id, userId);

  return [
    {
      membershipId: 0,
      role: 'admin',
      companyId: company.id,
      companyName: company.name,
      industry: company.industry,
      currency: company.currency,
      isDemo: true,
    },
  ];
}
