'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { apiFetch, getUser } from '@/lib/api';
import { formatBDT, PartItem } from '@/lib/customer';

interface PartsResponse {
  parts: PartItem[];
}

export default function InventoryCatalogPage() {
  const [parts, setParts] = useState<PartItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<PartItem | null>(null);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [stockQty, setStockQty] = useState('0');
  const [reorderThreshold, setReorderThreshold] = useState('5');
  const [saving, setSaving] = useState(false);

  const loadParts = useCallback(async (searchQuery: string = '') => {
    setLoading(true);
    setError(null);
    try {
      const qs = searchQuery.trim() ? `?search=${encodeURIComponent(searchQuery.trim())}` : '';
      const data = await apiFetch<PartsResponse>(`/api/inventory/parts${qs}`);
      setParts(data.parts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load parts inventory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadParts('');
  }, [loadParts]);

  const openAddModal = () => {
    setEditingPart(null);
    setSku('');
    setName('');
    setUnitPrice('');
    setStockQty('0');
    setReorderThreshold('5');
    setModalOpen(true);
  };

  const openEditModal = (part: PartItem) => {
    setEditingPart(part);
    setSku(part.sku);
    setName(part.name);
    setUnitPrice(String(part.unit_price));
    setStockQty(String(part.warehouse_stock_qty));
    setReorderThreshold(String(part.reorder_threshold));
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setActionMsg(null);

    const parsedPrice = Number(unitPrice);
    const parsedStock = Number(stockQty);
    const parsedThreshold = Number(reorderThreshold);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Unit price must be a non-negative number.');
      return;
    }
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      setError('Warehouse stock must be a non-negative integer.');
      return;
    }
    if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0) {
      setError('Reorder threshold must be a non-negative integer.');
      return;
    }

    const payload = {
      sku: sku.trim(),
      name: name.trim(),
      unit_price: parsedPrice,
      warehouse_stock_qty: parsedStock,
      reorder_threshold: parsedThreshold,
    };

    setSaving(true);
    try {
      if (editingPart) {
        await apiFetch(`/api/inventory/parts/${editingPart.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setActionMsg(`Updated ${payload.sku} (${payload.name}).`);
      } else {
        await apiFetch('/api/inventory/parts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setActionMsg(`Added ${payload.sku} (${payload.name}) to inventory.`);
      }
      setModalOpen(false);
      await loadParts(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save part');
    } finally {
      setSaving(false);
    }
  };

  const user = typeof window !== 'undefined' ? getUser() : null;
  const canEdit = user?.role === 'inventory_manager' || user?.role === 'admin';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            Warehouse Parts Inventory
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Manage SKUs, unit pricing, warehouse stock quantities, and reorder thresholds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => loadParts(search)}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C2410C]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Part</span>
            </button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadParts(search);
        }}
        className="mt-6 flex flex-col gap-3 rounded-xl border border-[#BFDBFE] bg-white p-4 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SKU or part name..."
            className="w-full rounded-md border border-[#BFDBFE] bg-white py-2 pl-10 pr-3 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="cursor-pointer rounded-md bg-[#1E40AF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E3A8A]"
        >
          Search
        </button>
      </form>

      {actionMsg && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3.5 text-sm text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionMsg}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
        {loading ? (
          <div className="h-40 animate-pulse rounded bg-[#EFF6FF]" />
        ) : parts.length === 0 ? (
          <div className="py-8 text-center">
            <Package className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
            <p className="mt-2 text-sm text-[#475569]">No parts found in inventory.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#BFDBFE] text-xs uppercase text-[#475569]">
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Part Name</th>
                  <th className="py-2 pr-4">Unit Price</th>
                  <th className="py-2 pr-4">Warehouse Stock</th>
                  <th className="py-2 pr-4">Reorder Threshold</th>
                  <th className="py-2 pr-4">Status</th>
                  {canEdit && <th className="py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE]">
                {parts.map((part) => {
                  const isLow = part.warehouse_stock_qty <= part.reorder_threshold;
                  return (
                    <tr key={part.id}>
                      <td className="font-mono-tabular py-3 pr-4 text-xs font-semibold text-[#1E40AF]">
                        {part.sku}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#1E3A8A]">{part.name}</td>
                      <td className="font-mono-tabular py-3 pr-4">
                        {formatBDT(part.unit_price)}
                      </td>
                      <td className="font-mono-tabular py-3 pr-4 font-semibold">
                        {part.warehouse_stock_qty}
                      </td>
                      <td className="font-mono-tabular py-3 pr-4 text-[#475569]">
                        {part.reorder_threshold}
                      </td>
                      <td className="py-3 pr-4">
                        {isLow ? (
                          <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#D97706]">
                            Low Stock
                          </span>
                        ) : (
                          <span className="rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                            Healthy
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditModal(part)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#BFDBFE] bg-white px-2.5 py-1 text-xs font-medium text-[#1E40AF] hover:bg-[#EFF6FF]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Part Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1E3A8A]">
                {editingPart ? 'Edit Part' : 'Add New Part'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close part modal"
                className="cursor-pointer rounded p-1 text-[#475569] hover:bg-[#EFF6FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label htmlFor="part-sku" className="block text-sm font-medium text-[#1E3A8A]">
                  SKU
                </label>
                <input
                  id="part-sku"
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="SSD-NVME-512"
                  className="font-mono-tabular mt-1 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="part-name" className="block text-sm font-medium text-[#1E3A8A]">
                  Part Name
                </label>
                <input
                  id="part-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="NVMe M.2 SSD 512GB"
                  className="mt-1 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="part-price"
                    className="block text-xs font-medium text-[#1E3A8A]"
                  >
                    Unit Price (৳)
                  </label>
                  <input
                    id="part-price"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="font-mono-tabular mt-1 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="part-stock"
                    className="block text-xs font-medium text-[#1E3A8A]"
                  >
                    Stock Qty
                  </label>
                  <input
                    id="part-stock"
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="font-mono-tabular mt-1 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="part-threshold"
                    className="block text-xs font-medium text-[#1E3A8A]"
                  >
                    Reorder At
                  </label>
                  <input
                    id="part-threshold"
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={reorderThreshold}
                    onChange={(e) => setReorderThreshold(e.target.value)}
                    className="font-mono-tabular mt-1 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="cursor-pointer rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingPart ? 'Save Changes' : 'Create Part'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
