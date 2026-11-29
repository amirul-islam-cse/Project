'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { Booking, formatBDT } from '@/lib/customer';

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return '00:00';
  const totalSeconds = Math.floor(msRemaining / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function QuotationCustomizerPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const bookingId = params?.id ?? '';

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadBooking = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ booking: Booking }>(`/api/bookings/${bookingId}`);
      setBooking(data.booking);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load quotation.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const msRemaining = useMemo(() => {
    if (!booking?.quote_expires_at) return 0;
    return new Date(booking.quote_expires_at).getTime() - nowMs;
  }, [booking?.quote_expires_at, nowMs]);

  const isExpired = Boolean(booking?.quote_expires_at && msRemaining <= 0);
  const quote = booking?.quotation ?? null;
  const parts = useMemo(() => quote?.parts ?? [], [quote]);

  const handleRemovePart = async (removeIdx: number) => {
    if (!booking || !quote || mutating) return;
    setMutating(true);
    setError(null);
    try {
      const nextParts = parts
        .filter((_, idx) => idx !== removeIdx)
        .map((p) => ({ part_id: p.part_id }));
      const data = await apiFetch<{ booking: Booking }>(
        `/api/bookings/${booking.booking_id}/quotation/customize`,
        {
          method: 'PATCH',
          body: JSON.stringify({ parts: nextParts, approve: false }),
        }
      );
      setBooking(data.booking);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove part.');
    } finally {
      setMutating(false);
    }
  };

  const handleApproveQuote = async () => {
    if (!booking || !quote || mutating) return;
    setMutating(true);
    setError(null);
    try {
      await apiFetch<{ booking: Booking }>(
        `/api/bookings/${booking.booking_id}/quotation/customize`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            parts: parts.map((p) => ({ part_id: p.part_id })),
            approve: true,
          }),
        }
      );
      router.push(`/bookings/${booking.booking_id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not approve quotation.');
    } finally {
      setMutating(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-80 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-8" />
      </div>
    );
  }

  if (!booking || !quote) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-8 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#D97706]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">
            {error || 'No quotation available for this booking yet'}
          </h1>
          <Link
            href={`/bookings/${bookingId}`}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Booking Tracker</span>
          </Link>
        </div>
      </div>
    );
  }

  const effectiveProcurement = parts.length > 0 ? Number(quote.procurement_fee || 0) : 0;
  const partsTotal = parts.reduce((sum, p) => sum + Number(p.unit_price_standard || 0), 0);
  const grandTotal = Number(quote.service_fee || 0) + effectiveProcurement + partsTotal;
  const canCustomize = booking.status === 'quote_sent' && !isExpired;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-28 pt-8 sm:px-6 lg:px-8">
      <Link
        href={`/bookings/${booking.booking_id}`}
        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Booking Tracker</span>
      </Link>

      {/* Countdown Banner */}
      <section
        className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-4 ${
          booking.status !== 'quote_sent'
            ? 'border-green-200 bg-green-50 text-[#16A34A]'
            : isExpired
              ? 'border-red-200 bg-red-50 text-[#DC2626]'
              : 'border-amber-300 bg-amber-50 text-[#92400E]'
        }`}
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          {booking.status !== 'quote_sent' ? (
            <>
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <span>Quotation Approved — Parts Locked</span>
            </>
          ) : isExpired ? (
            <>
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <span>Quotation expired. Ask your technician to resend an updated quote.</span>
            </>
          ) : (
            <>
              <Clock className="h-5 w-5 text-[#D97706]" aria-hidden="true" />
              <span>
                Approve within{' '}
                <span className="font-mono-tabular text-base font-bold">
                  {formatCountdown(msRemaining)}
                </span>{' '}
                to lock parts &amp; technician
              </span>
            </>
          )}
        </div>

        <span className="font-mono-tabular text-xs font-medium">
          Booking #{booking.booking_id.slice(0, 8)}
        </span>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Itemized Quotation Table */}
      <section className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-6">
        <h1 className="text-xl font-bold text-[#1E3A8A]">Interactive Quotation Customizer</h1>
        <p className="mt-1 text-sm text-[#475569]">
          Swap any replacement part from the verified catalog or remove optional parts before approving.
        </p>

        <div className="mt-6 divide-y divide-[#BFDBFE] rounded-lg border border-[#BFDBFE]">
          {/* Service Fee */}
          <div className="flex items-center justify-between px-4 py-3.5 text-sm">
            <div>
              <p className="font-semibold text-[#1E3A8A]">Service &amp; Diagnostic Fee</p>
              <p className="text-xs text-[#475569]">Fixed technician labor &amp; inspection</p>
            </div>
            <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
              {formatBDT(quote.service_fee)}
            </span>
          </div>

          {/* Procurement Fee */}
          <div className="flex items-center justify-between px-4 py-3.5 text-sm">
            <div>
              <p className="font-semibold text-[#1E3A8A]">Partner Shop Procurement Fee</p>
              <p className="text-xs text-[#475569]">
                {parts.length > 0
                  ? 'Fixed pickup fee for verified partner shop parts'
                  : 'Waived automatically when no parts are selected'}
              </p>
            </div>
            <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
              {formatBDT(effectiveProcurement)}
            </span>
          </div>

          {/* Parts Rows */}
          {parts.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-[#475569]">
              No replacement parts included in this quotation.
            </div>
          ) : (
            parts.map((part, index) => (
              <div
                key={`${part.part_id}-${index}`}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-[#1E3A8A]">{part.part_name}</p>
                  <p className="text-xs text-[#475569]">Brand: {part.brand}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono-tabular mr-2 text-sm font-bold text-[#1E3A8A]">
                    {formatBDT(part.unit_price_standard)}
                  </span>

                  {canCustomize && (
                    <>
                      <Link
                        href={`/catalog/parts?bookingId=${encodeURIComponent(
                          booking.booking_id
                        )}&swapIndex=${index}`}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#1E40AF] bg-white px-3 py-1.5 text-xs font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Change</span>
                      </Link>
                      <button
                        type="button"
                        disabled={mutating}
                        onClick={() => void handleRemovePart(index)}
                        aria-label={`Remove ${part.part_name}`}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] transition-colors duration-150 hover:bg-red-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Sticky Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#BFDBFE] bg-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Grand Total
            </span>
            <p className="font-mono-tabular text-2xl font-bold text-[#1E3A8A]">
              {formatBDT(grandTotal)}
            </p>
          </div>

          {canCustomize ? (
            <button
              type="button"
              disabled={mutating}
              onClick={() => void handleApproveQuote()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{mutating ? 'Approving...' : 'Approve & Send to Technician'}</span>
            </button>
          ) : (
            <Link
              href={`/bookings/${booking.booking_id}`}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#1E40AF] px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A]"
            >
              <span>Return to Booking Tracker</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
