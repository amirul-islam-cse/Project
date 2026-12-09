'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Package, RefreshCw } from 'lucide-react';
import { apiFetch, getUser } from '@/lib/api';
import {
  FieldStockItem,
  formatBDT,
  formatDateTime,
  getRequisitionBadgeMeta,
  PartRequisition,
} from '@/lib/customer';

interface FieldStockResponse {
  field_stock: FieldStockItem[];
}

interface RequisitionsResponse {
  requisitions: PartRequisition[];
}

export default function TechnicianFieldStockPage() {
  const [fieldStock, setFieldStock] = useState<FieldStockItem[]>([]);
  const [requisitions, setRequisitions] = useState<PartRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const user = getUser();
    if (!user || user.role !== 'technician') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [stockRes, reqRes] = await Promise.all([
        apiFetch<FieldStockResponse>('/api/inventory/field-stock'),
        apiFetch<RequisitionsResponse>('/api/inventory/requisitions'),
      ]);
      setFieldStock(stockRes.field_stock || []);
      setRequisitions(reqRes.requisitions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load field stock');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/technician/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E40AF] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-[#1E3A8A] sm:text-3xl">
            My Field Stock &amp; Requisitions
          </h1>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Field Stock Table */}
      <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#1E3A8A]">Assigned Field Stock</h2>
        </div>

        {loading ? (
          <div className="mt-4 h-32 animate-pulse rounded bg-[#EFF6FF]" />
        ) : fieldStock.length === 0 ? (
          <p className="mt-4 text-sm text-[#475569]">
            No field stock assigned yet. Approved part requisitions will appear here.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#BFDBFE] text-xs uppercase text-[#475569]">
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Part Name</th>
                  <th className="py-2 pr-4">Unit Price</th>
                  <th className="py-2 pr-4">Assigned</th>
                  <th className="py-2 pr-4">Consumed</th>
                  <th className="py-2">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE]">
                {fieldStock.map((item) => (
                  <tr key={item.part_id}>
                    <td className="font-mono-tabular py-3 pr-4 text-xs font-semibold text-[#1E40AF]">
                      {item.sku}
                    </td>
                    <td className="py-3 pr-4 font-medium text-[#1E3A8A]">{item.part_name}</td>
                    <td className="font-mono-tabular py-3 pr-4">{formatBDT(item.unit_price)}</td>
                    <td className="font-mono-tabular py-3 pr-4">{item.assigned_qty}</td>
                    <td className="font-mono-tabular py-3 pr-4">{item.consumed_qty}</td>
                    <td className="font-mono-tabular py-3 font-semibold text-[#16A34A]">
                      {item.available_qty}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Requisitions History */}
      <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <h2 className="text-lg font-bold text-[#1E3A8A]">My Part Requisitions</h2>

        {loading ? (
          <div className="mt-4 h-32 animate-pulse rounded bg-[#EFF6FF]" />
        ) : requisitions.length === 0 ? (
          <p className="mt-4 text-sm text-[#475569]">You have not submitted any requisitions.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#BFDBFE] text-xs uppercase text-[#475569]">
                  <th className="py-2 pr-4">Booking</th>
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Part</th>
                  <th className="py-2 pr-4">Qty</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Requested</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE]">
                {requisitions.map((req) => {
                  const badge = getRequisitionBadgeMeta(req.status);
                  return (
                    <tr key={req.id}>
                      <td className="font-mono-tabular py-3 pr-4 text-xs font-semibold text-[#1E40AF]">
                        <Link href={`/technician/job/${req.booking_id}`} className="hover:underline">
                          {req.booking_code || req.booking_id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="font-mono-tabular py-3 pr-4 text-xs">{req.sku}</td>
                      <td className="py-3 pr-4 font-medium text-[#1E3A8A]">{req.part_name}</td>
                      <td className="font-mono-tabular py-3 pr-4">{req.quantity}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="font-mono-tabular py-3 text-xs text-[#475569]">
                        {formatDateTime(req.requested_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
