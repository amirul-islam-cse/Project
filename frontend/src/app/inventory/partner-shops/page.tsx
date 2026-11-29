'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';

interface PartnerShop {
  shop_id: string;
  shop_name: string;
  area: string;
  location_address: string;
  contact_phone: string;
  is_active: boolean;
  created_at?: string;
}

interface ShopFormState {
  shop_name: string;
  area: string;
  location_address: string;
  contact_phone: string;
}

const EMPTY_SHOP_FORM: ShopFormState = {
  shop_name: '',
  area: '',
  location_address: '',
  contact_phone: '',
};

const DHAKA_HUBS = ['Multiplan', 'IDB', 'Uttara', 'Dhanmondi', 'Mirpur', 'Banani'];

export default function PartnerShopsPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [areaFilter, setAreaFilter] = useState('');
  const [shops, setShops] = useState<PartnerShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ShopFormState>(EMPTY_SHOP_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const isAuthorized =
    user !== null && (user.role === 'inventory_manager' || user.role === 'admin');

  const loadShops = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (areaFilter.trim()) params.set('area', areaFilter.trim());
        const qs = params.toString();

        const data = await apiFetch<{ partner_shops: PartnerShop[] }>(
          `/api/inventory/partner-shops${qs ? `?${qs}` : ''}`,
          { signal }
        );
        if (signal?.aborted) return;
        setShops(Array.isArray(data.partner_shops) ? data.partner_shops : []);
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setError(err instanceof ApiError ? err.message : 'Failed to load partner shops.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [areaFilter]
  );

  useEffect(() => {
    setUser(getUser());
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (!authChecked || !isAuthorized) {
      if (authChecked) setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadShops(controller.signal);
    return () => controller.abort();
  }, [authChecked, isAuthorized, loadShops]);

  const openModal = () => {
    setForm(EMPTY_SHOP_FORM);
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

    if (
      !form.shop_name.trim() ||
      !form.area.trim() ||
      !form.location_address.trim() ||
      !form.contact_phone.trim()
    ) {
      setModalError('All partner shop fields are required.');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch<{ partner_shop: PartnerShop }>('/api/inventory/partner-shops', {
        method: 'POST',
        body: JSON.stringify({
          shop_name: form.shop_name.trim(),
          area: form.area.trim(),
          location_address: form.location_address.trim(),
          contact_phone: form.contact_phone.trim(),
        }),
      });
      setModalOpen(false);
      await loadShops();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Failed to add partner shop.');
    } finally {
      setSubmitting(false);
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
            Please sign in with an Inventory Manager or Admin account to manage partner shops.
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

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A]">
            Verified Partner Shops
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Authorized Dhaka hardware pickup hubs for technician parts collection.
          </p>
        </div>

        <button
          type="button"
          onClick={openModal}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Partner Shop</span>
        </button>
      </div>

      <section className="mt-6 rounded-lg border border-[#BFDBFE] bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="area-filter"
              className="text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              Filter by Area
            </label>
            <select
              id="area-filter"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <option value="">All Dhaka Areas</option>
              {DHAKA_HUBS.map((hub) => (
                <option key={hub} value={hub}>
                  {hub}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void loadShops()}
            className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] sm:self-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </button>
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
            Loading partner shops...
          </div>
        ) : shops.length === 0 ? (
          <div className="p-10 text-center">
            <Store className="mx-auto h-10 w-10 text-[#475569]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#1E3A8A]">
              No active partner shops found.
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Add a verified vendor hub or clear the area filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#BFDBFE] text-left text-sm">
              <thead className="bg-[#EFF6FF] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Shop Name</th>
                  <th className="px-4 py-3">Area</th>
                  <th className="px-4 py-3">Address</th>
                  <th className="px-4 py-3">Contact Phone</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE] bg-white">
                {shops.map((shop) => (
                  <tr
                    key={shop.shop_id}
                    className="transition-colors duration-150 hover:bg-[#EFF6FF]/60"
                  >
                    <td className="px-4 py-3 font-semibold text-[#1E3A8A]">
                      {shop.shop_name}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#1E40AF]">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        {shop.area}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#475569]">{shop.location_address}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono-tabular text-[#1E3A8A]">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
                        {shop.contact_phone}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-xs font-semibold text-[#16A34A]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Active
                      </span>
                    </td>
                  </tr>
                ))}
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
          aria-labelledby="shop-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#BFDBFE] pb-3">
              <h2 id="shop-modal-title" className="text-lg font-bold text-[#1E3A8A]">
                Add Partner Shop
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

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Shop Name
                </label>
                <input
                  type="text"
                  required
                  value={form.shop_name}
                  onChange={(e) => setForm((f) => ({ ...f, shop_name: e.target.value }))}
                  placeholder="e.g. Star Tech Multiplan"
                  className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Area
                </label>
                <input
                  type="text"
                  required
                  value={form.area}
                  onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                  placeholder="e.g. Multiplan, IDB, Uttara"
                  className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Location Address
                </label>
                <input
                  type="text"
                  required
                  value={form.location_address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, location_address: e.target.value }))
                  }
                  placeholder="e.g. Level 4, Multiplan Center, New Elephant Road"
                  className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Contact Phone
                </label>
                <input
                  type="text"
                  required
                  value={form.contact_phone}
                  onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))}
                  placeholder="e.g. +8801711000000"
                  className="mt-1 w-full rounded-md border border-[#BFDBFE] px-3 py-2 font-mono-tabular text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />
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
                  {submitting ? 'Adding...' : 'Add Partner Shop'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
