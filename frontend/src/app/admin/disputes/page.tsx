'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import { Booking, formatBDT, formatSlotDateTime } from '@/lib/customer';

export default function AdminDisputesPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [disputes, setDisputes] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized = user !== null && user.role === 'admin';

  const loadDisputes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ bookings: Booking[] }>('/api/admin/disputes');
      setDisputes(Array.isArray(data.bookings) ? data.bookings : []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load disputed bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUser(getUser());
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (!isAuthorized) {
      setLoading(false);
      return;
    }
    void loadDisputes();
  }, [authChecked, isAuthorized, loadDisputes]);

  if (authChecked && !isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-[#BFDBFE] bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#D97706]" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-[#1E3A8A]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Please sign in with an Admin account to audit disputed and OTP-locked bookings.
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
            Disputes &amp; OTP-Locked Bookings
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Audit bookings locked after 3 failed completion OTP attempts or escalated disputes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDisputes()}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section className="mt-6 space-y-4">
        {loading ? (
          <div className="rounded-lg border border-[#BFDBFE] bg-white p-8 text-center text-sm text-[#475569]">
            Loading disputed bookings...
          </div>
        ) : disputes.length === 0 ? (
          <div className="rounded-lg border border-[#BFDBFE] bg-white p-10 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#16A34A]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#1E3A8A]">
              No active disputed bookings.
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              All repairs and OTP verifications are currently clear.
            </p>
          </div>
        ) : (
          disputes.map((booking) => {
            const quotation = booking.quotation;
            const parts = quotation?.parts || [];
            const otpAttempts = booking.otp_attempts ?? 0;

            return (
              <article
                key={booking.booking_id}
                className="rounded-lg border border-[#FCA5A5] bg-white p-5"
              >
                <div className="flex flex-col gap-3 border-b border-[#BFDBFE] pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-[#1E40AF]">
                        #{booking.booking_id}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#DC2626]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Disputed (OTP Attempts:{' '}
                        <span className="font-mono-tabular">{otpAttempts}/3</span>)
                      </span>
                      <span className="inline-flex items-center gap-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#1E40AF]">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        {booking.area}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#1E3A8A]">
                      {booking.service_type}
                    </h2>
                    <p className="mt-1 text-sm text-[#475569]">{booking.issue_description}</p>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                      Scheduled Slot
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-xs font-medium text-[#1E3A8A]">
                      {formatSlotDateTime(booking.scheduled_slot)}
                    </div>
                    <div className="mt-2 text-xs text-[#475569]">
                      Created:{' '}
                      <span className="font-mono-tabular">
                        {new Date(booking.created_at).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF]/60 p-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#1E3A8A]">
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Quotation Breakdown</span>
                    </div>

                    {quotation ? (
                      <div className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between text-[#475569]">
                          <span>Service Fee</span>
                          <span className="font-mono-tabular font-medium text-[#1E3A8A]">
                            {formatBDT(quotation.service_fee)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#475569]">
                          <span>Procurement Fee</span>
                          <span className="font-mono-tabular font-medium text-[#1E3A8A]">
                            {formatBDT(quotation.procurement_fee)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#475569]">
                          <span>Parts Total ({parts.length})</span>
                          <span className="font-mono-tabular font-medium text-[#1E3A8A]">
                            {formatBDT(quotation.parts_total)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-[#BFDBFE] pt-2 font-bold text-[#1E3A8A]">
                          <span>Total Amount</span>
                          <span className="font-mono-tabular">
                            {formatBDT(quotation.total_amount)}
                          </span>
                        </div>
                        <div className="pt-1 text-xs text-[#475569]">
                          Customer Approved:{' '}
                          <span className="font-semibold text-[#1E3A8A]">
                            {quotation.approved ? 'Yes' : 'No'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-[#475569]">
                        No quotation was submitted for this booking.
                      </p>
                    )}
                  </div>

                  <div className="rounded-md border border-[#BFDBFE] bg-white p-4">
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#1E3A8A]">
                      Audit &amp; Parts Log
                    </div>
                    <dl className="mt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#475569]">Customer ID</dt>
                        <dd className="font-mono-tabular text-[#1E3A8A]">
                          {booking.customer_id}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#475569]">Technician ID</dt>
                        <dd className="font-mono-tabular text-[#1E3A8A]">
                          {booking.tech_id || 'Unassigned'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#475569]">Address</dt>
                        <dd className="text-right text-[#1E3A8A]">
                          {booking.street_address}
                          {booking.landmark ? ` (${booking.landmark})` : ''}
                        </dd>
                      </div>
                    </dl>

                    {parts.length > 0 && (
                      <div className="mt-3 border-t border-[#BFDBFE] pt-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                          Parts Attached
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs">
                          {parts.map((part, idx) => (
                            <li
                              key={`${part.part_id}-${idx}`}
                              className="flex items-center justify-between text-[#1E3A8A]"
                            >
                              <span>
                                {part.part_name} ({part.brand})
                              </span>
                              <span className="font-mono-tabular text-[#475569]">
                                {formatBDT(part.unit_price_standard)} ·{' '}
                                {part.pickup_status || 'pending'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
