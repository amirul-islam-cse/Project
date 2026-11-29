'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Star,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import {
  Booking,
  BookingStatus,
  Technician,
  formatBDT,
  formatSlotDateTime,
  getStatusBadgeMeta,
} from '@/lib/customer';

const STEPPER_STEPS = [
  { key: 'assigned', label: 'Assigned' },
  { key: 'en_route', label: 'En Route' },
  { key: 'diagnosing', label: 'Diagnosing' },
  { key: 'quote_sent', label: 'Quote Sent' },
  { key: 'parts_pickup', label: 'Parts Pickup' },
  { key: 'completed', label: 'Completed' },
] as const;

function getStepperIndex(status: BookingStatus): number {
  switch (status) {
    case 'assigned':
      return 0;
    case 'en_route':
      return 1;
    case 'diagnosing':
      return 2;
    case 'quote_sent':
    case 'quote_approved':
      return 3;
    case 'parts_pickup':
      return 4;
    case 'repair_completed':
    case 'paid':
      return 5;
    default:
      return -1;
  }
}

export default function BookingTrackerPage() {
  const params = useParams<{ id: string }>();
  const bookingId = params?.id ?? '';

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Emergency reassign modal state
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [availableTechs, setAvailableTechs] = useState<Technician[]>([]);
  const [loadingTechs, setLoadingTechs] = useState(false);
  const [reassigning, setReassigning] = useState(false);
  const [reassignModalError, setReassignModalError] = useState<string | null>(null);

  // Payment state
  const [paying, setPaying] = useState(false);
  const [invoiceRef, setInvoiceRef] = useState<string | null>(null);

  // Review modal state
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewModalError, setReviewModalError] = useState<string | null>(null);

  const fetchBooking = useCallback(
    async (silent = false) => {
      if (!bookingId) return;
      if (!silent) setLoading(true);
      try {
        const data = await apiFetch<{ booking: Booking }>(`/api/bookings/${bookingId}`);
        setBooking(data.booking);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Failed to load booking details.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [bookingId]
  );

  useEffect(() => {
    void fetchBooking(false);
  }, [fetchBooking]);

  const isTerminalStatus = booking?.status === 'paid' || booking?.status === 'cancelled';

  useEffect(() => {
    if (isTerminalStatus) return;
    const interval = setInterval(() => {
      void fetchBooking(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchBooking, isTerminalStatus]);

  const openPickTechnicianModal = async () => {
    if (!booking) return;
    setReassignModalOpen(true);
    setLoadingTechs(true);
    setReassignModalError(null);
    setActionError(null);
    try {
      const data = await apiFetch<{ technicians: Technician[] }>(
        `/api/technicians?area=${encodeURIComponent(booking.area)}`
      );
      const filtered = (data.technicians || []).filter(
        (t) => t.tech_id !== booking.tech_id && !t.emergency_leave?.active
      );
      setAvailableTechs(filtered);
    } catch (err) {
      setReassignModalError(err instanceof ApiError ? err.message : 'Failed to load technicians.');
    } finally {
      setLoadingTechs(false);
    }
  };

  const handleReassignToTech = async (newTechId: string) => {
    if (!booking) return;
    setReassigning(true);
    setReassignModalError(null);
    setActionError(null);
    setActionMessage(null);
    try {
      const data = await apiFetch<{ booking: Booking }>(
        `/api/bookings/${booking.booking_id}/reassign`,
        {
          method: 'PATCH',
          body: JSON.stringify({ new_tech_id: newTechId }),
        }
      );
      setBooking(data.booking);
      setReassignModalOpen(false);
      setActionMessage('Booking reassigned to your newly selected technician.');
    } catch (err) {
      setReassignModalError(
        err instanceof ApiError ? err.message : 'Could not reassign technician.'
      );
    } finally {
      setReassigning(false);
    }
  };

  const handleSendToAdminQueue = async () => {
    if (!booking) return;
    setReassigning(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const data = await apiFetch<{ booking: Booking }>(
        `/api/bookings/${booking.booking_id}/reassign`,
        {
          method: 'PATCH',
          body: JSON.stringify({ mode: 'admin_queue' }),
        }
      );
      setBooking(data.booking);
      setActionMessage('Booking moved to Admin Emergency Queue (15-min SLA).');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not move to Admin Queue.');
    } finally {
      setReassigning(false);
    }
  };

  const handlePayNow = async () => {
    if (!booking) return;
    setPaying(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const data = await apiFetch<{
        booking: Booking;
        invoice: { transaction_ref: string; total_amount: number };
      }>(`/api/bookings/${booking.booking_id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ payment_method: 'stripe_sandbox' }),
      });
      setBooking(data.booking);
      setInvoiceRef(data.invoice?.transaction_ref ?? null);
      setActionMessage('Payment confirmed via Stripe Sandbox.');
      setReviewModalOpen(true);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Payment failed.');
    } finally {
      setPaying(false);
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setSubmittingReview(true);
    setReviewModalError(null);
    setActionError(null);
    try {
      await apiFetch(`/api/bookings/${booking.booking_id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: comment.trim() || undefined }),
      });
      setReviewSubmitted(true);
      setReviewModalOpen(false);
      setActionMessage('Thank you! Your review has been recorded.');
    } catch (err) {
      setReviewModalError(err instanceof ApiError ? err.message : 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const stepIndex = useMemo(
    () => (booking ? getStepperIndex(booking.status) : -1),
    [booking]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-80 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-8" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">
            {error || 'Booking not found'}
          </h1>
          <Link
            href="/bookings"
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to My Bookings</span>
          </Link>
        </div>
      </div>
    );
  }

  const badge = getStatusBadgeMeta(booking.status);
  const otpChars = (booking.completion_otp || '').split('').join(' ');

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/bookings"
          className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to My Bookings</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-white px-3 py-1 text-xs font-medium text-[#475569]">
          <RefreshCw className="h-3 w-3 text-[#1E40AF]" aria-hidden="true" />
          <span>Live updates every 5s</span>
        </span>
      </div>

      {/* Feedback Alerts */}
      {actionMessage && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionMessage}</span>
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Emergency Leave Alert Banner */}
      {booking.status === 'emergency_reschedule' && (
        <section
          aria-label="Emergency reschedule alert"
          className="mt-4 rounded-xl border border-[#D97706] bg-amber-50 p-6"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-[#D97706]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#92400E]">
                  Technician Unavailable — Emergency Leave
                </h2>
                <p className="mt-1 text-sm text-[#92400E]">
                  Your assigned technician had to take emergency leave for this time window. Choose another verified technician or escalate to the Admin Emergency Queue (15-min SLA).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={reassigning}
                onClick={() => void openPickTechnicianModal()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Pick Another Technician</span>
              </button>
              <button
                type="button"
                disabled={reassigning}
                onClick={() => void handleSendToAdminQueue()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D97706] bg-white px-4 py-2 text-sm font-semibold text-[#92400E] transition-colors duration-150 hover:bg-amber-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>Let Admin Assign</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Quote Sent Action Banner */}
      {booking.status === 'quote_sent' && (
        <section className="mt-4 rounded-xl border border-[#EA580C] bg-orange-50 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#9A3412]">
                Itemized Quotation Ready for Review
              </h2>
              <p className="mt-0.5 text-sm text-[#9A3412]">
                Inspect parts, swap or remove items from the catalog, and approve before the 10-minute timer expires.
              </p>
            </div>
            <Link
              href={`/bookings/${booking.booking_id}/quotation`}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <span>Customize &amp; Approve Quote</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* Main Tracker Card */}
      <section className="mt-4 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
              <span className="font-mono-tabular text-xs text-[#475569]">
                Booking #{booking.booking_id}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[#1E3A8A]">{booking.service_type}</h1>
            <p className="mt-1 text-sm text-[#475569]">{booking.issue_description}</p>
          </div>

          <div className="space-y-1 text-sm text-[#475569] sm:text-right">
            <p className="font-mono-tabular inline-flex items-center gap-1.5 font-medium text-[#1E3A8A]">
              <Calendar className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
              {formatSlotDateTime(booking.scheduled_slot)}
            </p>
            <p className="flex items-center gap-1.5 sm:justify-end">
              <MapPin className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
              <span>
                {booking.area} · {booking.street_address} ({booking.landmark})
              </span>
            </p>
          </div>
        </div>

        {/* Horizontal Stepper */}
        <div className="mt-8 border-t border-[#BFDBFE] pt-6">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
            Live Repair Progress
          </h2>
          <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {STEPPER_STEPS.map((step, idx) => {
              const isDone = stepIndex > idx;
              const isCurrent = stepIndex === idx;
              return (
                <li
                  key={step.key}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                    isCurrent
                      ? 'border-[#1E40AF] bg-[#EFF6FF] text-[#1E40AF]'
                      : isDone
                        ? 'border-green-200 bg-green-50 text-[#16A34A]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
                  ) : (
                    <span
                      className={`font-mono-tabular flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${
                        isCurrent
                          ? 'bg-[#1E40AF] text-white'
                          : 'bg-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  )}
                  <span>{step.label}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Completion OTP + Payment + Review Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Disputed / Locked Banner */}
        {booking.status === 'disputed' && (
          <section className="rounded-xl border border-red-200 bg-red-50 p-6">
            <div className="flex items-center gap-2 text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-lg font-bold">Booking Locked for Admin Review</h2>
            </div>
            <p className="mt-2 text-sm text-[#991B1B]">
              This booking has been locked after exceeding the maximum OTP verification attempts or being flagged for dispute. Our Admin team is reviewing the audit log and will contact you shortly.
            </p>
          </section>
        )}

        {/* Completion OTP Card */}
        {booking.completion_otp &&
          booking.status !== 'cancelled' &&
          booking.status !== 'disputed' && (
          <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center gap-2 text-[#1E40AF]">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[#1E3A8A]">Completion OTP</h2>
            </div>
            <p className="mt-1 text-sm text-[#475569]">
              Share this code ONLY after testing your repaired device. Technicians have a maximum of 3 attempts.
            </p>

            <div className="mt-5 flex justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] py-5">
              <span className="font-mono-tabular text-4xl font-semibold tracking-widest text-[#1E40AF]">
                {otpChars}
              </span>
            </div>

            {booking.status === 'repair_completed' && (
              <div className="mt-5 border-t border-[#BFDBFE] pt-5">
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => void handlePayNow()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#16A34A] px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#15803D] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>{paying ? 'Processing...' : 'Pay Now (Stripe Sandbox)'}</span>
                </button>
              </div>
            )}

            {booking.status === 'paid' && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-[#16A34A]">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Payment Completed</span>
                  {invoiceRef && (
                    <span className="font-mono-tabular text-xs font-normal">
                      ({invoiceRef})
                    </span>
                  )}
                </div>
                {!reviewSubmitted && (
                  <button
                    type="button"
                    onClick={() => {
                      setReviewModalError(null);
                      setReviewModalOpen(true);
                    }}
                    className="cursor-pointer rounded-md bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    Leave a Review
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Transparent Pricing Breakdown */}
        <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
          <div className="flex items-center gap-2 text-[#1E40AF]">
            <Wrench className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#1E3A8A]">Pricing &amp; Quotation Breakdown</h2>
          </div>

          {!booking.quotation ? (
            <p className="mt-3 text-sm text-[#475569]">
              Your technician will submit an itemized quotation after completing diagnosis.
            </p>
          ) : (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between text-[#475569]">
                <span>Service &amp; Diagnostic Fee</span>
                <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                  {formatBDT(booking.quotation.service_fee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#475569]">
                <span>Partner Shop Procurement Fee</span>
                <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                  {formatBDT(booking.quotation.procurement_fee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#475569]">
                <span>Replacement Parts ({booking.quotation.parts?.length || 0})</span>
                <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                  {formatBDT(booking.quotation.parts_total)}
                </span>
              </div>

              {Array.isArray(booking.quotation.parts) && booking.quotation.parts.length > 0 && (
                <ul className="space-y-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3">
                  {booking.quotation.parts.map((part, idx) => (
                    <li
                      key={`${part.part_id}-${idx}`}
                      className="flex items-center justify-between text-xs text-[#1E3A8A]"
                    >
                      <span>
                        {part.part_name} <span className="text-[#475569]">({part.brand})</span>
                      </span>
                      <span className="font-mono-tabular font-semibold">
                        {formatBDT(part.unit_price_standard)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex items-center justify-between border-t border-[#BFDBFE] pt-3 text-base font-bold text-[#1E3A8A]">
                <span>Total Amount</span>
                <span className="font-mono-tabular text-lg text-[#1E40AF]">
                  {formatBDT(booking.quotation.total_amount)}
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Pick Another Technician Modal */}
      {reassignModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pick-tech-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 id="pick-tech-title" className="text-lg font-bold text-[#1E3A8A]">
                Pick Another Technician ({booking.area})
              </h2>
              <button
                type="button"
                onClick={() => setReassignModalOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer rounded-md p-1 text-[#475569] hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {reassignModalError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#DC2626]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{reassignModalError}</span>
              </div>
            )}

            {loadingTechs ? (
              <p className="mt-4 text-sm text-[#475569]">Loading available technicians...</p>
            ) : availableTechs.length === 0 ? (
              <div className="mt-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-sm text-[#475569]">
                No other technicians are currently available in {booking.area}. You can escalate to the Admin Emergency Queue instead.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {availableTechs.map((t) => (
                  <div
                    key={t.tech_id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#BFDBFE] p-3.5"
                  >
                    <div>
                      <p className="font-semibold text-[#1E3A8A]">{t.full_name}</p>
                      <p className="text-xs text-[#475569]">
                        {(t.skills || []).join(', ')} · Rating {Number(t.rating_avg || 0).toFixed(1)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={reassigning}
                      onClick={() => void handleReassignToTech(t.tech_id)}
                      className="cursor-pointer rounded-md bg-[#EA580C] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                    >
                      Assign
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Review Modal */}
      {reviewModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-xl border border-[#BFDBFE] bg-white p-6"
          >
            <div className="flex items-center justify-between">
              <h2 id="review-modal-title" className="text-lg font-bold text-[#1E3A8A]">
                Rate Your Repair Experience
              </h2>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                aria-label="Close review modal"
                className="cursor-pointer rounded-md p-1 text-[#475569] hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {reviewModalError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#DC2626]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{reviewModalError}</span>
              </div>
            )}

            <div className="mt-4">
              <span className="text-sm font-semibold text-[#1E3A8A]">Star Rating</span>
              <div className="mt-2 flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="cursor-pointer rounded-md p-1.5 transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    <Star
                      className={`h-7 w-7 ${
                        star <= rating
                          ? 'fill-[#D97706] text-[#D97706]'
                          : 'text-[#CBD5E1]'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="review-comment" className="block text-sm font-semibold text-[#1E3A8A]">
                Comment (Optional)
              </label>
              <textarea
                id="review-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share feedback on timeliness, communication, and repair quality..."
                className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#475569] hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                Skip
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="cursor-pointer rounded-md bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
