import { useCallback, useEffect, useState } from 'react';
import { Plus, ArrowDownLeft, ArrowUpRight, AlertTriangle, Pencil, Trash2 } from 'lucide-react';
import { CrudModal } from './CrudModal.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrency, formatPercent } from '../lib/i18n.ts';
import type { DashboardPayload, Language, ProductRow, StockMovementRow, SupplierRow } from '../types/bi.ts';

interface InventoryModuleProps {
  dashboard: DashboardPayload;
  companyId: number;
  lang: Language;
  onRefreshDashboard: () => void;
}

export function InventoryModule({ dashboard, companyId, lang, onRefreshDashboard }: InventoryModuleProps) {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [tab, setTab] = useState<'products' | 'movements' | 'suppliers'>('products');
  const [error, setError] = useState<string | null>(null);

  const [prodForm, setProdForm] = useState({ sku: '', name: '', category: 'Systèmes BI', unitPrice: '', unitCost: '', stockQty: '10', minStockQty: '8', supplierId: '' });
  const [moveForm, setMoveForm] = useState({ productId: '', direction: 'in' as 'in' | 'out', quantity: '10', reason: 'Réapprovisionnement' });
  const [suppForm, setSuppForm] = useState({ name: '', category: 'Composants', email: '', leadTimeDays: '7', rating: '4.5' });
  const [submitting, setSubmitting] = useState(false);

  const [editingProd, setEditingProd] = useState<ProductRow | null>(null);
  const [editProdForm, setEditProdForm] = useState({
    sku: '',
    name: '',
    category: '',
    unitPrice: '',
    unitCost: '',
    stockQty: '0',
    minStockQty: '0',
    supplierId: '',
  });
  const [editingSupp, setEditingSupp] = useState<SupplierRow | null>(null);
  const [editSuppForm, setEditSuppForm] = useState({
    name: '',
    category: '',
    email: '',
    leadTimeDays: '7',
    rating: '4.5',
  });
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<number | null>(null);
  const [confirmDeleteSuppId, setConfirmDeleteSuppId] = useState<number | null>(null);

  const ccy = dashboard.company.currency;

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const res = await authFetch('/api/inventory', { headers: { 'x-company-id': String(companyId) } });
      if (!res.ok) throw new Error(lang === 'fr' ? 'Accès stock refusé.' : 'Failed to load inventory.');
      const json = await res.json();
      setProducts(json.products ?? []);
      setSuppliers(json.suppliers ?? []);
      setMovements(json.movements ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  }, [companyId, lang]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/products', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          ...prodForm,
          supplierId: prodForm.supplierId ? Number(prodForm.supplierId) : null,
          unitPrice: Number(prodForm.unitPrice),
          unitCost: Number(prodForm.unitCost),
          stockQty: Number(prodForm.stockQty),
          minStockQty: Number(prodForm.minStockQty),
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Erreur');
      setProdForm({ sku: '', name: '', category: 'Systèmes BI', unitPrice: '', unitCost: '', stockQty: '10', minStockQty: '8', supplierId: '' });
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleAddMove = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/stock-movements', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          productId: Number(moveForm.productId),
          direction: moveForm.direction,
          quantity: Number(moveForm.quantity),
          reason: moveForm.reason,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Erreur');
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/suppliers', {
        method: 'POST',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          ...suppForm,
          leadTimeDays: Number(suppForm.leadTimeDays),
          rating: Number(suppForm.rating),
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Erreur');
      setSuppForm({ name: '', category: 'Composants', email: '', leadTimeDays: '7', rating: '4.5' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const openEditProduct = (p: ProductRow) => {
    setEditingProd(p);
    setEditProdForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      unitPrice: String(p.unitPrice),
      unitCost: String(p.unitCost),
      stockQty: String(p.stockQty),
      minStockQty: String(p.minStockQty),
      supplierId: p.supplierId ? String(p.supplierId) : '',
    });
  };

  const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProd) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/products/${editingProd.id}`, {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          sku: editProdForm.sku,
          name: editProdForm.name,
          category: editProdForm.category,
          supplierId: editProdForm.supplierId ? Number(editProdForm.supplierId) : null,
          unitPrice: Number(editProdForm.unitPrice),
          unitCost: Number(editProdForm.unitCost),
          stockQty: Number(editProdForm.stockQty),
          minStockQty: Number(editProdForm.minStockQty),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la modification.' : 'Failed to update product.'));
      }
      setEditingProd(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/products/${id}`, {
        method: 'DELETE',
        headers: { 'x-company-id': String(companyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete product.'));
      }
      setConfirmDeleteProdId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const openEditSupplier = (s: SupplierRow) => {
    setEditingSupp(s);
    setEditSuppForm({
      name: s.name,
      category: s.category,
      email: s.email ?? '',
      leadTimeDays: String(s.leadTimeDays),
      rating: String(s.rating),
    });
  };

  const handleUpdateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSupp) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`/api/suppliers/${editingSupp.id}`, {
        method: 'PATCH',
        headers: { 'x-company-id': String(companyId) },
        body: JSON.stringify({
          name: editSuppForm.name,
          category: editSuppForm.category,
          email: editSuppForm.email,
          leadTimeDays: Number(editSuppForm.leadTimeDays),
          rating: Number(editSuppForm.rating),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la modification.' : 'Failed to update supplier.'));
      }
      setEditingSupp(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSupplier = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/suppliers/${id}`, {
        method: 'DELETE',
        headers: { 'x-company-id': String(companyId) },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? (lang === 'fr' ? 'Erreur lors de la suppression.' : 'Failed to delete supplier.'));
      }
      setConfirmDeleteSuppId(null);
      await loadData();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    }
  };

  const inv = dashboard.inventorySummary;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
        {(
          [
            ['products', lang === 'fr' ? `Produits (${products.length})` : `Products (${products.length})`],
            ['movements', lang === 'fr' ? `Entrées / Sorties (${movements.length})` : `Movements (${movements.length})`],
            ['suppliers', lang === 'fr' ? `Fournisseurs (${suppliers.length})` : `Suppliers (${suppliers.length})`],
          ] as const
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          [lang === 'fr' ? 'Références (SKU)' : 'Total SKUs', String(inv.totalSkus)],
          [lang === 'fr' ? 'Unités disponibles' : 'Total Units', String(inv.totalUnits)],
          [lang === 'fr' ? 'Valeur du stock' : 'Stock Value', formatCurrency(inv.totalValue, ccy, lang)],
          [lang === 'fr' ? 'CA potentiel' : 'Potential Revenue', formatCurrency(inv.potentialRevenue, ccy, lang)],
          [lang === 'fr' ? 'Ruptures / Seuils' : 'Stockouts / Low', `${inv.outOfStockCount} / ${inv.lowStockCount}`],
          [lang === 'fr' ? 'Capital immobilisé (lent)' : 'Slow-Moving Capital', formatCurrency(inv.slowMovingValue, ccy, lang)],
        ].map(([k, v]) => (
          <div key={k} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">{k}</div>
            <div className="text-lg font-semibold font-mono tabular-nums mt-1 text-slate-900 dark:text-white">{v}</div>
          </div>
        ))}
      </div>

      {(inv.outOfStockCount > 0 || inv.lowStockCount > 0) && (
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-center gap-3 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {lang === 'fr'
              ? `${inv.outOfStockCount} produit(s) en rupture et ${inv.lowStockCount} produit(s) sous le seuil minimum. Utilisez l’onglet Entrées / Sorties pour enregistrer un réapprovisionnement.`
              : `${inv.outOfStockCount} product(s) out of stock and ${inv.lowStockCount} below minimum threshold.`}
          </span>
        </div>
      )}

      {tab === 'products' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleAddProduct} className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Nouveau produit' : 'Add Product'}</h3>
            <input required placeholder="SKU (ex. SBI-200)" value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input required placeholder={lang === 'fr' ? 'Nom du produit' : 'Product name'} value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input required placeholder={lang === 'fr' ? 'Catégorie' : 'Category'} value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-3">
              <input required type="number" min="0" step="0.01" placeholder={lang === 'fr' ? 'Prix vente' : 'Sale price'} value={prodForm.unitPrice} onChange={(e) => setProdForm({ ...prodForm, unitPrice: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input required type="number" min="0" step="0.01" placeholder={lang === 'fr' ? 'Coût achat' : 'Unit cost'} value={prodForm.unitCost} onChange={(e) => setProdForm({ ...prodForm, unitCost: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min="0" placeholder={lang === 'fr' ? 'Stock init.' : 'Initial qty'} value={prodForm.stockQty} onChange={(e) => setProdForm({ ...prodForm, stockQty: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min="0" placeholder={lang === 'fr' ? 'Seuil min.' : 'Min stock'} value={prodForm.minStockQty} onChange={(e) => setProdForm({ ...prodForm, minStockQty: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <select value={prodForm.supplierId} onChange={(e) => setProdForm({ ...prodForm, supplierId: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">{lang === 'fr' ? 'Fournisseur (optionnel)' : 'Supplier (optional)'}</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button type="submit" className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
              <Plus className="w-4 h-4" />
              {lang === 'fr' ? 'Ajouter au catalogue' : 'Add Product'}
            </button>
          </form>

          <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3 font-medium">{lang === 'fr' ? 'Produit' : 'Product'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Stock' : 'Qty'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Valeur' : 'Value'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Marge' : 'Margin'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'État' : 'State'}</th>
                  <th className="py-2 pl-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {products.map((p) => {
                  const margin = p.unitPrice > 0 ? ((p.unitPrice - p.unitCost) / p.unitPrice) * 100 : 0;
                  const state = p.stockQty <= 0 ? 'out' : p.stockQty <= p.minStockQty ? 'low' : 'ok';
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-white">{p.name}</div>
                        <div className="text-xs text-slate-500 font-mono">{p.sku} · {p.supplierName}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.stockQty} <span className="text-xs text-slate-400">/ {p.minStockQty}</span></td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatCurrency(p.stockQty * p.unitCost, ccy, lang)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatPercent(margin, lang)}</td>
                      <td className={`py-2.5 px-3 text-xs font-semibold ${state === 'out' ? 'text-red-700 dark:text-red-400' : state === 'low' ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {state === 'out' ? (lang === 'fr' ? 'Rupture' : 'Stockout') : state === 'low' ? (lang === 'fr' ? 'Seuil bas' : 'Low') : (lang === 'fr' ? 'Nominal' : 'Healthy')}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        {confirmDeleteProdId === p.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id)}
                              className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                            >
                              {lang === 'fr' ? 'OK' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProdId(null)}
                              className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {lang === 'fr' ? 'Non' : 'No'}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProdId(p.id)}
                              aria-label={lang === 'fr' ? 'Supprimer' : 'Delete'}
                              className="p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleAddMove} className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Mouvement de stock' : 'Stock Movement'}</h3>
            <select required value={moveForm.productId} onChange={(e) => setMoveForm({ ...moveForm, productId: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">{lang === 'fr' ? 'Sélectionner un produit' : 'Select product'}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.stockQty})</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select value={moveForm.direction} onChange={(e) => setMoveForm({ ...moveForm, direction: e.target.value as 'in' | 'out' })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="in">{lang === 'fr' ? 'Entrée (+)' : 'Inbound (+)'}</option>
                <option value="out">{lang === 'fr' ? 'Sortie (-)' : 'Outbound (-)'}</option>
              </select>
              <input required type="number" min="1" value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <input required value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })} placeholder={lang === 'fr' ? 'Motif' : 'Reason'} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="submit" className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
              {lang === 'fr' ? 'Mettre à jour le stock' : 'Apply Movement'}
            </button>
          </form>

          <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Produit' : 'Product'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Sens' : 'Type'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Qté' : 'Qty'}</th>
                  <th className="py-2 pl-3 font-medium">{lang === 'fr' ? 'Motif' : 'Reason'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-500">{m.movementDate}</td>
                    <td className="py-2 px-3 font-medium">{m.productName}</td>
                    <td className={`py-2 px-3 text-xs font-medium inline-flex items-center gap-1 ${m.direction === 'in' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {m.direction === 'in' ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                      {m.direction === 'in' ? (lang === 'fr' ? 'Entrée' : 'In') : (lang === 'fr' ? 'Sortie' : 'Out')}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{m.quantity}</td>
                    <td className="py-2 pl-3 text-xs text-slate-500">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form onSubmit={handleAddSupplier} className="xl:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{lang === 'fr' ? 'Nouveau fournisseur' : 'Add Supplier'}</h3>
            <input required placeholder={lang === 'fr' ? 'Nom' : 'Name'} value={suppForm.name} onChange={(e) => setSuppForm({ ...suppForm, name: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input required placeholder={lang === 'fr' ? 'Catégorie' : 'Category'} value={suppForm.category} onChange={(e) => setSuppForm({ ...suppForm, category: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input placeholder="Email" value={suppForm.email} onChange={(e) => setSuppForm({ ...suppForm, email: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min="1" placeholder={lang === 'fr' ? 'Délai (j)' : 'Lead days'} value={suppForm.leadTimeDays} onChange={(e) => setSuppForm({ ...suppForm, leadTimeDays: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min="1" max="5" step="0.1" placeholder={lang === 'fr' ? 'Note (/5)' : 'Rating'} value={suppForm.rating} onChange={(e) => setSuppForm({ ...suppForm, rating: e.target.value })} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <button type="submit" className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500">
              <Plus className="w-4 h-4" />
              {lang === 'fr' ? 'Enregistrer' : 'Save'}
            </button>
          </form>

          <div className="xl:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                  <th className="py-2 pr-3 font-medium">{lang === 'fr' ? 'Fournisseur' : 'Supplier'}</th>
                  <th className="py-2 px-3 font-medium">{lang === 'fr' ? 'Catégorie' : 'Category'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Délai moyen' : 'Lead Time'}</th>
                  <th className="py-2 px-3 font-medium text-right">{lang === 'fr' ? 'Évaluation' : 'Rating'}</th>
                  <th className="py-2 pl-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900 dark:text-white">{s.name}</div>
                      <div className="text-xs text-slate-500">{s.email}</div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400">{s.category}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.leadTimeDays} j</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.rating.toFixed(1)} / 5</td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      {confirmDeleteSuppId === s.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteSupplier(s.id)}
                            className="px-2 py-1 text-xs font-medium rounded bg-red-600 text-white hover:bg-red-500"
                          >
                            {lang === 'fr' ? 'OK' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSuppId(null)}
                            className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {lang === 'fr' ? 'Non' : 'No'}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditSupplier(s)}
                            aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSuppId(s.id)}
                            aria-label={lang === 'fr' ? 'Supprimer' : 'Delete'}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CrudModal
        open={editingProd !== null}
        title={lang === 'fr' ? 'Modifier le produit' : 'Edit Product'}
        onClose={() => setEditingProd(null)}
      >
        <form onSubmit={handleUpdateProduct} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">SKU</label>
              <input
                required
                value={editProdForm.sku}
                onChange={(e) => setEditProdForm({ ...editProdForm, sku: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Catégorie' : 'Category'}</label>
              <input
                required
                value={editProdForm.category}
                onChange={(e) => setEditProdForm({ ...editProdForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Nom du produit' : 'Product name'}</label>
            <input
              required
              value={editProdForm.name}
              onChange={(e) => setEditProdForm({ ...editProdForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Prix de vente' : 'Sale price'}</label>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={editProdForm.unitPrice}
                onChange={(e) => setEditProdForm({ ...editProdForm, unitPrice: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Coût unitaire' : 'Unit cost'}</label>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={editProdForm.unitCost}
                onChange={(e) => setEditProdForm({ ...editProdForm, unitCost: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Stock actuel' : 'Stock qty'}</label>
              <input
                required
                type="number"
                min="0"
                value={editProdForm.stockQty}
                onChange={(e) => setEditProdForm({ ...editProdForm, stockQty: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Seuil minimum' : 'Min stock'}</label>
              <input
                required
                type="number"
                min="0"
                value={editProdForm.minStockQty}
                onChange={(e) => setEditProdForm({ ...editProdForm, minStockQty: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Fournisseur' : 'Supplier'}</label>
            <select
              value={editProdForm.supplierId}
              onChange={(e) => setEditProdForm({ ...editProdForm, supplierId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">{lang === 'fr' ? 'Aucun fournisseur' : 'No supplier'}</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingProd(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {lang === 'fr' ? 'Enregistrer' : 'Save'}
            </button>
          </div>
        </form>
      </CrudModal>

      <CrudModal
        open={editingSupp !== null}
        title={lang === 'fr' ? 'Modifier le fournisseur' : 'Edit Supplier'}
        onClose={() => setEditingSupp(null)}
      >
        <form onSubmit={handleUpdateSupplier} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Nom' : 'Name'}</label>
            <input
              required
              value={editSuppForm.name}
              onChange={(e) => setEditSuppForm({ ...editSuppForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Catégorie' : 'Category'}</label>
              <input
                required
                value={editSuppForm.category}
                onChange={(e) => setEditSuppForm({ ...editSuppForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Email</label>
              <input
                value={editSuppForm.email}
                onChange={(e) => setEditSuppForm({ ...editSuppForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Délai moyen (j)' : 'Lead time (days)'}</label>
              <input
                required
                type="number"
                min="1"
                value={editSuppForm.leadTimeDays}
                onChange={(e) => setEditSuppForm({ ...editSuppForm, leadTimeDays: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">{lang === 'fr' ? 'Évaluation (/5)' : 'Rating (/5)'}</label>
              <input
                required
                type="number"
                min="1"
                max="5"
                step="0.1"
                value={editSuppForm.rating}
                onChange={(e) => setEditSuppForm({ ...editSuppForm, rating: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingSupp(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-60"
            >
              {lang === 'fr' ? 'Enregistrer' : 'Save'}
            </button>
          </div>
        </form>
      </CrudModal>
    </div>
  );
}
