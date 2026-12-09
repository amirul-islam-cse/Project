'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  BookingDetail,
  formatBDT,
  formatDateTime,
  getRequisitionBadgeMeta,
  getStatusBadgeMeta,
  PartItem,
} from '@/lib/customer';

interface BookingDetailResponse {
  booking: BookingDetail;
}

interface PartsResponse {
  parts: PartItem[];
}

export default function TechnicianJobPage() {
  const params = useParams<{ id: string }>();
  const bookingId = params?.id ?? '';

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [parts, setParts] = useState<PartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Status update
  const [statusNotes, setStatusNotes] = useState('');
  const [etaMinutes, setEtaMinutes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Part requisition form
  const [selectedPartId, setSelectedPartId] = useState('');
  const [reqQty, setReqQty] = useState('1');
  const [requestingPart, setRequestingPart] = useState(false);
  const [consumingId, setConsumingId] = useState<string | null>(null);

  // Dispute modal
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const loadJob = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setError(null);
    try {
      const [bookingRes, partsRes] = await Promise.all([
        apiFetch<BookingDetailResponse>(`/api/bookings/${bookingId}`),
        apiFetch<PartsResponse>('/api/inventory/parts'),
      ]);
      setBooking(bookingRes.booking);
      const catalogParts = partsRes.parts || [];
      setParts(catalogParts);
      if (catalogParts.length > 0 && !selectedPartId) {
        setSelectedPartId(catalogParts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load job details');
    } finally {
      setLoading(false);
    }
  }, [bookingId, selectedPartId]);

  useEffect(() => {
    loadJob();
  }, [loadJob]);

  const handleStatusTransition = async (nextStatus: string) => {
    if (!booking) return;
    setUpdatingStatus(true);
    setError(null);
    setActionMsg(null);
    try {
      const body: Record<string, unknown> = { status: nextStatus };
      if (statusNotes.trim()) body.notes = statusNotes.trim();
      if (nextStatus === 'en_route' && etaMinutes.trim() !== '') {
        const parsedEta = Number(etaMinutes);
        if (Number.isInteger(parsedEta) && parsedEta >= 0) {
          body.eta_minutes = parsedEta;
        }
      }
      await apiFetch(`/api/bookings/${booking.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setStatusNotes('');
      setEtaMinutes('');
      setActionMsg(`Job status updated to ${nextStatus.replace('_', ' ')}.`);
      await loadJob();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRequestPart = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!booking || !selectedPartId) return;
    const qty = Number(reqQty);
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Quantity must be a positive integer.');
      return;
    }

    setRequestingPart(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch('/api/inventory/requisitions', {
        method: 'POST',
        body: JSON.stringify({
          booking_id: booking.id,
          part_id: selectedPartId,
          quantity: qty,
        }),
      });
      setReqQty('1');
      setActionMsg('Part requisition submitted for inventory approval.');
      await loadJob();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create part requisition');
    } finally {
      setRequestingPart(false);
    }
  };

  const handleConsumeRequisition = async (reqId: string) => {
    setConsumingId(reqId);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch(`/api/inventory/requisitions/${reqId}/consume`, {
        method: 'POST',
      });
      setActionMsg('Part marked as consumed and added to booking invoice.');
      await loadJob();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to consume part');
    } finally {
      setConsumingId(null);
    }
  };

  const handleRaiseDispute = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!booking) return;
    setSubmittingDispute(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch(`/api/bookings/${booking.id}/dispute`, {
        method: 'POST',
        body: JSON.stringify({ reason: disputeReason.trim() }),
      });
      setDisputeOpen(false);
      setDisputeReason('');
      setActionMsg('Dispute raised for admin review.');
      await loadJob();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to raise dispute');
    } finally {
      setSubmittingDispute(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="h-96 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-[#DC2626]" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-[#1E3A8A]">Job not found</h1>
          <p className="mt-1 text-sm text-[#475569]">{error || 'Unable to load job.'}</p>
          <Link
            href="/technician/dashboard"
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  const badge = getStatusBadgeMeta(booking.status);
  const canDispute = !['disputed', 'cancelled'].includes(booking.status);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/technician/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E40AF] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Link>

        <button
          type="button"
          onClick={loadJob}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-[#EFF6FF]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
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

      {/* Job Summary */}
      <section className="mt-4 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-tabular rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1E40AF]">
                {booking.booking_code}
              </span>
              <span
                className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[#1E3A8A]">
              {booking.category_name || 'Hardware Service'}
            </h1>
            <p className="mt-2 text-sm text-[#475569]">{booking.issue_description}</p>
          </div>

          {canDispute && (
            <button
              type="button"
              onClick={() => setDisputeOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-red-200 bg-white px-4 py-2 text-sm font-medium text-[#DC2626] hover:bg-red-50"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>Raise Dispute</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-4 border-t border-[#BFDBFE] pt-4 text-sm sm:grid-cols-3">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <div className="text-xs uppercase text-[#475569]">Address</div>
              <div className="font-medium text-[#1E3A8A]">{booking.service_address}</div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <div className="text-xs uppercase text-[#475569]">Customer</div>
              <div className="font-medium text-[#1E3A8A]">
                {booking.customer_name || 'Customer'}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs uppercase text-[#475569]">Base Labor Fee</div>
            <div className="font-mono-tabular font-semibold text-[#1E3A8A]">
              {formatBDT(booking.base_price)}
            </div>
          </div>
        </div>
      </section>

      {/* Status Progression Controls */}
      {['assigned', 'en_route', 'in_progress'].includes(booking.status) && (
        <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
          <h2 className="text-lg font-bold text-[#1E3A8A]">Update Job Progress</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="status-notes"
                className="block text-xs font-medium uppercase text-[#475569]"
              >
                Progress Notes (optional)
              </label>
              <input
                id="status-notes"
                type="text"
                value={statusNotes}
                onChange={(e) => setStatusNotes(e.target.value)}
                placeholder="e.g. On the way, diagnosed power rail..."
                className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
              />
            </div>

            {booking.status === 'assigned' && (
              <div>
                <label
                  htmlFor="status-eta"
                  className="block text-xs font-medium uppercase text-[#475569]"
                >
                  ETA Minutes (for En Route)
                </label>
                <input
                  id="status-eta"
                  type="number"
                  min="0"
                  value={etaMinutes}
                  onChange={(e) => setEtaMinutes(e.target.value)}
                  placeholder="25"
                  className="font-mono-tabular mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {booking.status === 'assigned' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusTransition('en_route')}
                className="cursor-pointer rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-60"
              >
                Mark En Route
              </button>
            )}

            {(booking.status === 'assigned' || booking.status === 'en_route') && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusTransition('in_progress')}
                className="cursor-pointer rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C2410C] disabled:opacity-60"
              >
                Start Repair (In Progress)
              </button>
            )}

            {booking.status === 'in_progress' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusTransition('completed')}
                className="cursor-pointer rounded-md bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
              >
                Mark Completed
              </button>
            )}
          </div>
        </section>
      )}

      {/* Part Requisitions */}
      <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#1E3A8A]">Part Requisitions</h2>
        </div>

        {['assigned', 'en_route', 'in_progress'].includes(booking.status) && (
          <form
            onSubmit={handleRequestPart}
            className="mt-4 flex flex-col gap-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor="req-part"
                className="block text-xs font-medium uppercase text-[#475569]"
              >
                Select Part
              </label>
              <select
                id="req-part"
                value={selectedPartId}
                onChange={(e) => setSelectedPartId(e.target.value)}
                className="mt-1 w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
              >
                {parts.map((part) => (
                  <option key={part.id} value={part.id}>
                    [{part.sku}] {part.name} — {formatBDT(part.unit_price)} (Stock:{' '}
                    {part.warehouse_stock_qty})
                  </option>
                ))}
              </select>
            </div>

            <div className="w-full sm:w-28">
              <label
                htmlFor="req-qty"
                className="block text-xs font-medium uppercase text-[#475569]"
              >
                Qty
              </label>
              <input
                id="req-qty"
                type="number"
                min="1"
                required
                value={reqQty}
                onChange={(e) => setReqQty(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={requestingPart || !selectedPartId}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{requestingPart ? 'Requesting...' : 'Request Part'}</span>
            </button>
          </form>
        )}

        {booking.requisitions.length === 0 ? (
          <p className="mt-4 text-sm text-[#475569]">No part requisitions for this job.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#BFDBFE] text-xs uppercase text-[#475569]">
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Part</th>
                  <th className="py-2 pr-4">Qty</th>
                  <th className="py-2 pr-4">Unit Price</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE]">
                {booking.requisitions.map((req) => {
                  const reqBadge = getRequisitionBadgeMeta(req.status);
                  return (
                    <tr key={req.id}>
                      <td className="font-mono-tabular py-3 pr-4 text-xs font-semibold text-[#1E40AF]">
                        {req.sku}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#1E3A8A]">{req.part_name}</td>
                      <td className="font-mono-tabular py-3 pr-4">{req.quantity}</td>
                      <td className="font-mono-tabular py-3 pr-4">{formatBDT(req.unit_price)}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${reqBadge.className}`}
                        >
                          {reqBadge.label}
                        </span>
                      </td>
                      <td className="py-3">
                        {req.status === 'approved' ? (
                          <button
                            type="button"
                            disabled={consumingId === req.id}
                            onClick={() => handleConsumeRequisition(req.id)}
                            className="cursor-pointer rounded-md bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                          >
                            {consumingId === req.id ? 'Updating...' : 'Mark Consumed'}
                          </button>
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
      </section>

      {/* Status History */}
      <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <h2 className="text-lg font-bold text-[#1E3A8A]">Status History</h2>
        <ol className="mt-4 space-y-3">
          {booking.status_history.map((entry) => {
            const meta = getStatusBadgeMeta(entry.to_status);
            return (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-3 border-l-2 border-[#BFDBFE] pl-4"
              >
                <div>
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.className}`}
                  >
                    {meta.label}
                  </span>
                  {entry.notes && (
                    <p className="mt-1 text-xs text-[#475569]">{entry.notes}</p>
                  )}
                </div>
                <span className="font-mono-tabular shrink-0 text-xs text-[#475569]">
                  {formatDateTime(entry.changed_at)}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Dispute Modal */}
      {disputeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1E3A8A]">Raise a Dispute</h2>
              <button
                type="button"
                onClick={() => setDisputeOpen(false)}
                aria-label="Close dispute modal"
                className="cursor-pointer rounded p-1 text-[#475569] hover:bg-[#EFF6FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRaiseDispute} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="tech-dispute-reason"
                  className="block text-sm font-medium text-[#1E3A8A]"
                >
                  Reason
                </label>
                <textarea
                  id="tech-dispute-reason"
                  required
                  rows={3}
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Describe the dispute reason..."
                  className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeOpen(false)}
                  className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingDispute}
                  className="cursor-pointer rounded-md bg-[#DC2626] px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {submittingDispute ? 'Submitting...' : 'Submit Dispute'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
