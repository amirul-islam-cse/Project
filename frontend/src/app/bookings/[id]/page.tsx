'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Package,
  RefreshCw,
  ShieldAlert,
  Star,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  BookingDetail,
  formatBDT,
  formatDateTime,
  getDisputeBadgeMeta,
  getRequisitionBadgeMeta,
  getStatusBadgeMeta,
} from '@/lib/customer';

interface BookingDetailResponse {
  booking: BookingDetail;
}

export default function BookingDetailPage() {
  const params = useParams<{ id: string }>();
  const bookingId = params?.id ?? '';

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [paying, setPaying] = useState(false);

  // Review modal state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Dispute modal state
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const loadBooking = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<BookingDetailResponse>(`/api/bookings/${bookingId}`);
      setBooking(data.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load booking details');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  const handlePayNow = async () => {
    if (!booking) return;
    setPaying(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch(`/api/bookings/${booking.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ payment_method: 'stripe_sandbox' }),
      });
      setActionMsg('Payment completed and invoice generated.');
      await loadBooking();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setPaying(false);
    }
  };

  const handleSubmitReview = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!booking) return;
    setSubmittingReview(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch(`/api/bookings/${booking.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: comment.trim() || null }),
      });
      setReviewOpen(false);
      setComment('');
      setActionMsg('Thank you! Your review has been submitted.');
      await loadBooking();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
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
      setActionMsg('Dispute raised. Our admin team will review this booking.');
      await loadBooking();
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
          <h1 className="mt-3 text-lg font-bold text-[#1E3A8A]">Booking unavailable</h1>
          <p className="mt-1 text-sm text-[#475569]">{error || 'Booking not found.'}</p>
          <Link
            href="/bookings"
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to My Bookings</span>
          </Link>
        </div>
      </div>
    );
  }

  const badge = getStatusBadgeMeta(booking.status);
  const canPay = booking.status === 'completed';
  const canReview = booking.status === 'paid' && !booking.review && Boolean(booking.technician_id);
  const canDispute = !['disputed', 'cancelled'].includes(booking.status);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/bookings"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E40AF] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My Bookings</span>
        </Link>

        <button
          type="button"
          onClick={loadBooking}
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

      {/* Header Summary Card */}
      <section className="mt-4 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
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

          <div className="flex flex-wrap gap-2">
            {canPay && (
              <button
                type="button"
                onClick={handlePayNow}
                disabled={paying}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                <span>{paying ? 'Processing...' : 'Pay Now'}</span>
              </button>
            )}

            {canReview && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A]"
              >
                <Star className="h-4 w-4" aria-hidden="true" />
                <span>Submit Review</span>
              </button>
            )}

            {canDispute && (
              <button
                type="button"
                onClick={() => setDisputeOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-[#DC2626] transition-colors duration-150 hover:bg-red-50"
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <span>Raise Dispute</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-t border-[#BFDBFE] pt-4 text-sm text-[#475569] sm:grid-cols-3">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <div className="text-xs font-medium uppercase text-[#475569]">Service Address</div>
              <div className="font-medium text-[#1E3A8A]">{booking.service_address}</div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <div className="text-xs font-medium uppercase text-[#475569]">Technician</div>
              <div className="font-medium text-[#1E3A8A]">
                {booking.technician_name || 'Pending Dispatch'}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
            <div>
              <div className="text-xs font-medium uppercase text-[#475569]">Base Labor Fee</div>
              <div className="font-mono-tabular font-semibold text-[#1E3A8A]">
                {formatBDT(booking.base_price)}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Status History Timeline */}
        <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
          <h2 className="text-lg font-bold text-[#1E3A8A]">Status Timeline</h2>
          {booking.status_history.length === 0 ? (
            <p className="mt-3 text-sm text-[#475569]">No status history recorded.</p>
          ) : (
            <ol className="mt-4 space-y-4">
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
          )}
        </section>

        {/* Invoice Summary */}
        <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
          <h2 className="text-lg font-bold text-[#1E3A8A]">Invoice &amp; Payment</h2>
          {booking.invoice ? (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#475569]">Labor Fee</span>
                <span className="font-mono-tabular font-medium text-[#1E3A8A]">
                  {formatBDT(booking.invoice.labor_fee)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Consumed Parts Total</span>
                <span className="font-mono-tabular font-medium text-[#1E3A8A]">
                  {formatBDT(booking.invoice.parts_total)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#475569]">Tax (5%)</span>
                <span className="font-mono-tabular font-medium text-[#1E3A8A]">
                  {formatBDT(booking.invoice.tax_amount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#BFDBFE] pt-3 text-base font-bold text-[#1E3A8A]">
                <span>Total Paid</span>
                <span className="font-mono-tabular text-[#16A34A]">
                  {formatBDT(booking.invoice.total_amount)}
                </span>
              </div>
              {booking.invoice.payment_reference && (
                <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-2.5 text-xs text-[#475569]">
                  Reference:{' '}
                  <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                    {booking.invoice.payment_reference}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-sm text-[#475569]">
              {booking.status === 'completed'
                ? 'Repair is complete. Click "Pay Now" above to settle the invoice.'
                : 'Invoice will be generated once the technician marks the repair completed and you pay.'}
            </div>
          )}

          {booking.review && (
            <div className="mt-5 border-t border-[#BFDBFE] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#1E3A8A]">Your Review</span>
                <span className="inline-flex items-center gap-1 font-mono-tabular text-sm font-semibold text-[#EA580C]">
                  <Star className="h-4 w-4 fill-[#EA580C]" aria-hidden="true" />
                  {booking.review.rating}/5
                </span>
              </div>
              {booking.review.comment && (
                <p className="mt-1 text-sm text-[#475569]">{booking.review.comment}</p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Part Requisitions */}
      <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#1E3A8A]">Part Requisitions</h2>
        </div>

        {booking.requisitions.length === 0 ? (
          <p className="mt-3 text-sm text-[#475569]">
            No replacement parts requested for this booking.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#BFDBFE] text-xs uppercase text-[#475569]">
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Part</th>
                  <th className="py-2 pr-4">Qty</th>
                  <th className="py-2 pr-4">Unit Price</th>
                  <th className="py-2">Status</th>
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
                      <td className="py-3">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${reqBadge.className}`}
                        >
                          {reqBadge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Disputes */}
      {booking.disputes.length > 0 && (
        <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
          <h2 className="text-lg font-bold text-[#1E3A8A]">Disputes</h2>
          <div className="mt-4 space-y-3">
            {booking.disputes.map((d) => {
              const dBadge = getDisputeBadgeMeta(d.status);
              return (
                <div
                  key={d.id}
                  className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${dBadge.className}`}
                    >
                      {dBadge.label}
                    </span>
                    <span className="font-mono-tabular text-xs text-[#475569]">
                      {formatDateTime(d.created_at)}
                    </span>
                  </div>
                  <p className="mt-2 font-medium text-[#1E3A8A]">{d.reason}</p>
                  {d.resolution_notes && (
                    <p className="mt-1 text-xs text-[#475569]">
                      Resolution: {d.resolution_notes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Submit Review Modal */}
      {reviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1E3A8A]">Rate Your Technician</h2>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                aria-label="Close review modal"
                className="cursor-pointer rounded p-1 text-[#475569] hover:bg-[#EFF6FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <span className="block text-sm font-medium text-[#1E3A8A]">Rating</span>
                <div className="mt-2 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors ${
                        rating >= star
                          ? 'border-[#EA580C] bg-orange-50 text-[#EA580C]'
                          : 'border-[#BFDBFE] bg-white text-[#475569]'
                      }`}
                    >
                      {star}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="review-comment"
                  className="block text-sm font-medium text-[#1E3A8A]"
                >
                  Comment (optional)
                </label>
                <textarea
                  id="review-comment"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your experience with the repair..."
                  className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewOpen(false)}
                  className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="cursor-pointer rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-60"
                >
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Raise Dispute Modal */}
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
                  htmlFor="dispute-reason"
                  className="block text-sm font-medium text-[#1E3A8A]"
                >
                  Reason for Dispute
                </label>
                <textarea
                  id="dispute-reason"
                  required
                  rows={3}
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Describe the issue with the repair or billing..."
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
