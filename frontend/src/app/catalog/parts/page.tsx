'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Package,
  RefreshCw,
  Search,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import {
  Booking,
  InventoryPart,
  PART_CATEGORIES,
  formatBDT,
} from '@/lib/customer';

function CatalogPartsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const bookingId = searchParams.get('bookingId') || '';
  const swapIndexRaw = searchParams.get('swapIndex');
  const swapIndex = swapIndexRaw !== null ? Number(swapIndexRaw) : -1;
  const isSwapMode = Boolean(bookingId) && Number.isInteger(swapIndex) && swapIndex >= 0;

  const [category, setCategory] = useState<string>(searchParams.get('category') || '');
  const [brand, setBrand] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');

  const [parts, setParts] = useState<InventoryPart[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectingPartId, setSelectingPartId] = useState<string | null>(null);

  const loadParts = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (category) params.set('category', category);
        if (brand.trim()) params.set('brand', brand.trim());
        if (search.trim()) params.set('search', search.trim());
        if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());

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
    [category, brand, search, maxPrice]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadParts(controller.signal);
    return () => controller.abort();
  }, [loadParts]);

  const handleSelectReplacement = async (part: InventoryPart) => {
    if (!isSwapMode || selectingPartId) return;
    setSelectingPartId(part.part_id);
    setError(null);
    try {
      const bookingRes = await apiFetch<{ booking: Booking }>(`/api/bookings/${bookingId}`);
      const currentParts = bookingRes.booking.quotation?.parts || [];
      const updatedParts = currentParts.map((item, idx) =>
        idx === swapIndex ? { part_id: part.part_id } : { part_id: item.part_id }
      );
      if (swapIndex >= currentParts.length) {
        updatedParts.push({ part_id: part.part_id });
      }

      await apiFetch(`/api/bookings/${bookingId}/quotation/customize`, {
        method: 'PATCH',
        body: JSON.stringify({ parts: updatedParts, approve: false }),
      });

      router.push(`/bookings/${bookingId}/quotation`);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not update quotation with selected part.'
      );
      setSelectingPartId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {isSwapMode && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E40AF] bg-[#EFF6FF] px-5 py-3.5 text-sm text-[#1E3A8A]">
          <div className="flex items-center gap-2 font-medium">
            <Package className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
            <span>
              Selecting replacement part for Booking{' '}
              <span className="font-mono-tabular font-semibold">#{bookingId.slice(0, 8)}</span>
            </span>
          </div>
          <Link
            href={`/bookings/${bookingId}/quotation`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md text-xs font-semibold text-[#1E40AF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Quotation</span>
          </Link>
        </div>
      )}

      {/* Header & Filters */}
      <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A]">
              Verified Parts Catalog
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Browse genuine replacement components from FixitNow partner shops.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadParts()}
            className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="mt-5 grid gap-4 border-t border-[#BFDBFE] pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="part-search"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              <Search className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
              <span>Search Part or SKU</span>
            </label>
            <input
              id="part-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. NVMe, Samsung, 16GB"
              className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            />
          </div>

          <div>
            <label
              htmlFor="part-category"
              className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              Category
            </label>
            <select
              id="part-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <option value="">All Categories</option>
              {PART_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="part-brand"
              className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              Brand
            </label>
            <input
              id="part-brand"
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Samsung, Kingston"
              className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            />
          </div>

          <div>
            <label
              htmlFor="part-max-price"
              className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              Max Price (BDT)
            </label>
            <input
              id="part-max-price"
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="e.g. 5000"
              className="font-mono-tabular mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            />
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      )}

      {!loading && !error && parts.length === 0 && (
        <div className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-[#475569]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">No parts match your filters</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Adjust your category, brand, or maximum price filter to see more parts.
          </p>
        </div>
      )}

      {!loading && !error && parts.length > 0 && (
        <section className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {parts.map((part) => {
            const inStock = part.stock_quantity > 0;
            const isLow = part.stock_quantity > 0 && part.stock_quantity <= part.reorder_threshold;

            return (
              <article
                key={part.part_id}
                className="flex flex-col justify-between rounded-xl border border-[#BFDBFE] bg-white p-5 transition-colors duration-150 hover:border-[#1E40AF]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[#E9EEF6] px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A]">
                      {part.category}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        !inStock
                          ? 'border-red-200 bg-red-50 text-[#DC2626]'
                          : isLow
                            ? 'border-amber-300 bg-amber-50 text-[#D97706]'
                            : 'border-green-200 bg-green-50 text-[#16A34A]'
                      }`}
                    >
                      {!inStock ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-[#1E3A8A]">{part.part_name}</h2>
                  <p className="mt-1 text-xs text-[#475569]">
                    Brand: <span className="font-medium text-[#1E3A8A]">{part.brand}</span>
                  </p>
                  <p className="font-mono-tabular mt-1 text-xs text-[#475569]">
                    SKU: {part.sku_code}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#BFDBFE] pt-4">
                  <span className="font-mono-tabular text-lg font-bold text-[#1E40AF]">
                    {formatBDT(part.unit_price_standard)}
                  </span>

                  {isSwapMode && (
                    <button
                      type="button"
                      disabled={!inStock || selectingPartId === part.part_id}
                      onClick={() => void handleSelectReplacement(part)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {selectingPartId === part.part_id ? 'Updating...' : 'Select Replacement'}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default function CatalogPartsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="h-64 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-8" />
        </div>
      }
    >
      <CatalogPartsContent />
    </Suspense>
  );
}
