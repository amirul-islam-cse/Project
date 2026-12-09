'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  formatBDT,
  formatDateTime,
  getRequisitionBadgeMeta,
  PartRequisition,
} from '@/lib/customer';

interface RequisitionsResponse {
  requisitions: PartRequisition[];
}

export default function InventoryRequisitionsPage() {
  const [requisitions, setRequisitions] = useState<PartRequisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const loadRequisitions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<RequisitionsResponse>('/api/inventory/requisitions');
      setRequisitions(data.requisitions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load requisitions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequisitions();
  }, [loadRequisitions]);

  const handleResolve = async (id: string, action: 'approved' | 'rejected') => {
    setResolvingId(id);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch(`/api/inventory/requisitions/${id}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      setActionMsg(
        action === 'approved'
          ? 'Requisition approved and warehouse stock allocated to technician.'
          : 'Requisition rejected.'
      );
      await loadRequisitions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve requisition');
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            Part Requisitions
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Approve or reject technician part requests. Approvals deduct warehouse stock
            atomically.
          </p>
        </div>

        <button
          type="button"
          onClick={loadRequisitions}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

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
        ) : requisitions.length === 0 ? (
          <div className="py-8 text-center">
            <Package className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
            <p className="mt-2 text-sm text-[#475569]">No part requisitions found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#BFDBFE] text-xs uppercase text-[#475569]">
                  <th className="py-2 pr-4">Booking</th>
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Part</th>
                  <th className="py-2 pr-4">Qty</th>
                  <th className="py-2 pr-4">Unit Price</th>
                  <th className="py-2 pr-4">Requested</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE]">
                {requisitions.map((req) => {
                  const badge = getRequisitionBadgeMeta(req.status);
                  const isPending = req.status === 'pending';
                  const busy = resolvingId === req.id;
                  return (
                    <tr key={req.id}>
                      <td className="font-mono-tabular py-3 pr-4 text-xs font-semibold text-[#1E40AF]">
                        {req.booking_code || req.booking_id.slice(0, 8)}
                      </td>
                      <td className="font-mono-tabular py-3 pr-4 text-xs">{req.sku}</td>
                      <td className="py-3 pr-4 font-medium text-[#1E3A8A]">{req.part_name}</td>
                      <td className="font-mono-tabular py-3 pr-4 font-semibold">
                        {req.quantity}
                      </td>
                      <td className="font-mono-tabular py-3 pr-4">
                        {formatBDT(req.unit_price)}
                      </td>
                      <td className="font-mono-tabular py-3 pr-4 text-xs text-[#475569]">
                        {formatDateTime(req.requested_at)}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {isPending ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleResolve(req.id, 'approved')}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleResolve(req.id, 'rejected')}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-60"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#475569]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
