'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import { InventoryPart, PART_CATEGORIES, formatBDT } from '@/lib/customer';

interface PartFormState {
  part_name: string;
  sku_code: string;
  category: string;
  brand: string;
  unit_price_standard: string;
  stock_quantity: string;
  reorder_threshold: string;
  is_active: boolean;
}

const EMPTY_FORM: PartFormState = {
  part_name: '',
  sku_code: '',
  category: PART_CATEGORIES[0],
  brand: '',
  unit_price_standard: '',
  stock_quantity: '0',
  reorder_threshold: '5',
  is_active: true,
};

export default function InventoryCatalogPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [includeInactive, setIncludeInactive] = useState(true);

  const [parts, setParts] = useState<InventoryPart[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<InventoryPart | null>(null);
  const [form, setForm] = useState<PartFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const isAuthorized =
    user !== null && (user.role === 'inventory_manager' || user.role === 'admin');

  const loadParts = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (includeInactive) params.set('includeInactive', 'true');
        if (category) params.set('category', category);
        if (search.trim()) params.set('search', search.trim());

        const qs = params.toString();
        const data = await apiFetch<{ parts: InventoryPart[] }>(
          `/api/inventory/parts${qs ? `?${qs}` : ''}`,
          { signal }
        );
        if (signal?.aborted) return;
        setParts(Array.isArray(data.parts) ? data.parts : []);
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setError(err instanceof ApiError ? err.message : 'Failed to load parts catalog.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [category, includeInactive, search]
  );

  useEffect(() => {
    const currentUser = getUser();
    setUser(currentUser);
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (!authChecked || !isAuthorized) {
      if (authChecked) setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadParts(controller.signal);
    return () => controller.abort();
  }, [authChecked, isAuthorized, loadParts]);

  const openCreateModal = () => {
    setEditingPart(null);
    setForm(EMPTY_FORM);
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (part: InventoryPart) => {
    setEditingPart(part);
    setForm({
      part_name: part.part_name,
      sku_code: part.sku_code,
      category: part.category,
      brand: part.brand,
      unit_price_standard: String(part.unit_price_standard),
      stock_quantity: String(part.stock_quantity),
      reorder_threshold: String(part.reorder_threshold),
      is_active: part.is_active,
    });
    setModalError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setModalError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const price = Number(form.unit_price_standard);
    const stock = Number(form.stock_quantity);
    const threshold = Number(form.reorder_threshold);

    if (!form.part_name.trim() || !form.sku_code.trim() || !form.brand.trim()) {
      setModalError('Part name, SKU code, and brand are required.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setModalError('Unit price must be a non-negative number.');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setModalError('Stock quantity must be a non-negative integer.');
      return;
    }
    if (!Number.isInteger(threshold) || threshold < 0) {
      setModalError('Reorder threshold must be a non-negative integer.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingPart) {
        await apiFetch<{ part: InventoryPart }>(
          `/api/inventory/parts/${editingPart.part_id}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              part_name: form.part_name.trim(),
              sku_code: form.sku_code.trim(),
              category: form.category.trim(),
              brand: form.brand.trim(),
              unit_price_standard: price,
              stock_quantity: stock,
              reorder_threshold: threshold,
              is_active: form.is_active,
            }),
          }
        );
      } else {
        await apiFetch<{ part: InventoryPart }>('/api/inventory/parts', {
          method: 'POST',
          body: JSON.stringify({
            part_name: form.part_name.trim(),
            sku_code: form.sku_code.trim(),
            category: form.category.trim(),
            brand: form.brand.trim(),
            unit_price_standard: price,
            stock_quantity: stock,
            reorder_threshold: threshold,
          }),
        });
      }

      setModalOpen(false);
      await loadParts();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Failed to save part.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (part: InventoryPart) => {
    setTogglingId(part.part_id);
    setError(null);
    try {
      const res = await apiFetch<{ part: InventoryPart }>(
        `/api/inventory/parts/${part.part_id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ is_active: !part.is_active }),
        }
      );
      setParts((prev) =>
        prev.map((item) => (item.part_id === part.part_id ? res.part : item))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update part status.');
    } finally {
      setTogglingId(null);
    }
  };

  if (authChecked && !isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-[#BFDBFE] bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#D97706]" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-[#1E3A8A]">
            Inventory Manager Access Required
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            Please sign in with an Inventory Manager or Admin account to manage the parts catalog.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex cursor-pointer items-center rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  const lowStockCount = parts.filter(
    (p) => p.is_active && p.stock_quantity <= p.reorder_threshold
  ).length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A]">
            Parts Inventory Catalog
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Manage standardized hardware SKUs, unit pricing, and stock reorder thresholds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {lowStockCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#DC2626]">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-mono-tabular">{lowStockCount}</span> Low Stock
            </span>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add New Part</span>
          </button>
        </div>
      </div>

      <section className="mt-6 rounded-lg border border-[#BFDBFE] bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by part name, SKU, or brand..."
              aria-label="Search parts"
              className="w-full rounded-md border border-[#BFDBFE] bg-white py-2 pl-9 pr-3 text-sm text-[#1E3A8A] placeholder:text-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <option value="">All Categories</option>
              {PART_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-[#475569] md:col-span-2">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="h-4 w-4 cursor-pointer rounded border-[#BFDBFE] text-[#1E40AF] focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            />
            <span>Show inactive</span>
          </label>

          <div className="flex justify-end md:col-span-2">
            <button
              type="button"
              onClick={() => void loadParts()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section className="mt-6 overflow-hidden rounded-lg border border-[#BFDBFE] bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#475569]">
            Loading parts catalog...
          </div>
        ) : parts.length === 0 ? (
          <div className="p-10 text-center">
            <Package className="mx-auto h-10 w-10 text-[#475569]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#1E3A8A]">
              No parts match the current filters.
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Try clearing your search or add a new SKU to the catalog.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#BFDBFE] text-left text-sm">
              <thead className="bg-[#EFF6FF] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Part &amp; Brand</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Threshold</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE] bg-white">
                {parts.map((part) => {
                  const isLowStock = part.stock_quantity <= part.reorder_threshold;
                  return (
                    <tr
                      key={part.part_id}
                      className={`transition-colors duration-150 hover:bg-[#EFF6FF]/60 ${
                        !part.is_active ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono-tabular text-xs font-semibold text-[#1E3A8A]">
                        {part.sku_code}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1E3A8A]">{part.part_name}</div>
                        <div className="text-xs text-[#475569]">{part.brand}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#475569]">
                        <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#1E40AF]">
                          {part.category}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono-tabular font-semibold text-[#1E3A8A]">
                        {formatBDT(part.unit_price_standard)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span
                            className={`font-mono-tabular font-semibold ${
                              isLowStock ? 'text-[#DC2626]' : 'text-[#1E3A8A]'
                            }`}
                          >
                            {part.stock_quantity}
                          </span>
                          {isLowStock && (
                            <span className="inline-flex items-center gap-1 rounded border border-[#FCA5A5] bg-[#FEF2F2] px-1.5 py-0.5 text-[11px] font-semibold text-[#DC2626]">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Low Stock
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono-tabular text-[#475569]">
                        {part.reorder_threshold}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {part.is_active ? (
                          <span className="inline-flex items-center gap-1 rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-xs font-semibold text-[#16A34A]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#475569]">
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(part)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#BFDBFE] bg-white px-2.5 py-1 text-xs font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === part.part_id}
                            onClick={() => void handleToggleActive(part)}
                            className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50 ${
                              part.is_active
                                ? 'border-[#FCA5A5] bg-white text-[#DC2626] hover:bg-[#FEF2F2]'
                                : 'border-[#BBF7D0] bg-white text-[#16A34A] hover:bg-[#F0FDF4]'
                            }`}
                          >
                            {part.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="part-modal-title"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#BFDBFE] pb-3">
              <h2 id="part-modal-title" className="text-lg font-bold text-[#1E3A8A]">
                {editingPart ? 'Edit Inventory Part' : 'Add New Part'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="cursor-pointer rounded-md p-1 text-[#475569] transition-colors duration-150 hover:bg-[#EFF6FF] hover:text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
              {modalError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-sm text-[#DC2626]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Part Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.part_name}
                    onChange={(e) => setForm((f) => ({ ...f, part_name: e.target.value }))}
                    placeholder="e.g. Samsung 980 500GB NVMe SSD"
                    className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    SKU Code
                  </label>
                  <input
                    type="text"
                    required
                    value={form.sku_code}
                    onChange={(e) => setForm((f) => ({ ...f, sku_code: e.target.value }))}
                    placeholder="e.g. SSD-SAM-500"
                    className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 font-mono-tabular text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Brand
                  </label>
                  <input
                    type="text"
                    required
                    value={form.brand}
                    onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                    placeholder="e.g. Samsung"
                    className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="mt-1 w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    {PART_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Unit Price (BDT)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.unit_price_standard}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, unit_price_standard: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 font-mono-tabular text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Stock Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.stock_quantity}
                    onChange={(e) => setForm((f) => ({ ...f, stock_quantity: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 font-mono-tabular text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Reorder Threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.reorder_threshold}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, reorder_threshold: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 font-mono-tabular text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                {editingPart && (
                  <div className="flex items-center sm:col-span-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-[#1E3A8A]">
                      <input
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, is_active: e.target.checked }))
                        }
                        className="h-4 w-4 cursor-pointer rounded border-[#BFDBFE] text-[#1E40AF] focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                      />
                      <span>Part is active in customer/technician catalog</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#BFDBFE] pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#475569] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving...'
                    : editingPart
                      ? 'Save Changes'
                      : 'Create Part'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
