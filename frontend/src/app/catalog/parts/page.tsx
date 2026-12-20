'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Package, RefreshCw, Search } from 'lucide-react';
import { apiFetch, getToken } from '@/lib/api';
import { formatBDT, PartItem } from '@/lib/customer';

interface PartsResponse {
  parts: PartItem[];
}

export default function CustomerPartsCatalogPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [parts, setParts] = useState<PartItem[]>([]);
  const [search, setSearch] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadParts = useCallback(async (searchQuery: string, maxPriceVal: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());
      if (maxPriceVal.trim()) qs.set('maxPrice', maxPriceVal.trim());
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const data = await apiFetch<PartsResponse>(`/api/inventory/parts${query}`);
      setParts(data.parts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load parts catalog');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setAuthChecked(true);
    loadParts('', '');
  }, [loadParts, router]);

  if (!authChecked) {
    return null;
  }

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    loadParts(search, maxPrice);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            Parts Catalog
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Transparent warehouse pricing for genuine replacement components.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadParts(search, maxPrice)}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <form
        onSubmit={handleSearch}
        className="mt-6 flex flex-col gap-3 rounded-xl border border-[#BFDBFE] bg-white p-4 sm:flex-row sm:items-center"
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
            placeholder="Search by part name or SKU..."
            className="w-full rounded-md border border-[#BFDBFE] bg-white py-2 pl-10 pr-3 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none"
          />
        </div>

        <input
          type="number"
          min="0"
          step="any"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder="Max Price (৳)"
          className="font-mono-tabular w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none sm:w-44"
        />

        <button
          type="submit"
          className="cursor-pointer rounded-md bg-[#1E40AF] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E3A8A]"
        >
          Filter
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-5"
            />
          ))}
        </div>
      ) : parts.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">No matching parts</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Try clearing your search filter to view all available parts.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {parts.map((part) => {
            const inStock = part.warehouse_stock_qty > 0;
            return (
              <div
                key={part.id}
                className="flex flex-col justify-between rounded-xl border border-[#BFDBFE] bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#1E40AF]">
                      {part.sku}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        inStock
                          ? 'border-green-200 bg-green-50 text-[#16A34A]'
                          : 'border-red-200 bg-red-50 text-[#DC2626]'
                      }`}
                    >
                      {inStock ? `${part.warehouse_stock_qty} in stock` : 'Out of stock'}
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-[#1E3A8A]">{part.name}</h2>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#BFDBFE] pt-3">
                  <span className="text-xs font-medium text-[#475569]">Unit Price</span>
                  <span className="font-mono-tabular text-base font-bold text-[#1E40AF]">
                    {formatBDT(part.unit_price)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
