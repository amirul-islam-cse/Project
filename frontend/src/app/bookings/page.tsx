'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Clock,
  FileText,
  MapPin,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import {
  Booking,
  formatBDT,
  formatSlotDateTime,
  getStatusBadgeMeta,
} from '@/lib/customer';

type FilterTab = 'all' | 'active' | 'action' | 'completed';

const ACTION_STATUSES = new Set(['emergency_reschedule', 'quote_sent', 'repair_completed']);
const COMPLETED_STATUSES = new Set(['paid', 'cancelled']);

export default function BookingsListPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>('all');

  const loadBookings = useCallback(async () => {
    const currentUser = getUser();
    setUser(currentUser);
    if (!currentUser) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ bookings: Booking[] }>('/api/bookings');
      setBookings(Array.isArray(data.bookings) ? data.bookings : []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const filteredBookings = useMemo(() => {
    switch (filter) {
      case 'action':
        return bookings.filter((b) => ACTION_STATUSES.has(b.status));
      case 'completed':
        return bookings.filter((b) => COMPLETED_STATUSES.has(b.status));
      case 'active':
        return bookings.filter((b) => !COMPLETED_STATUSES.has(b.status));
      default:
        return bookings;
    }
  }, [bookings, filter]);

  if (!loading && !user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-8 text-center">
          <Wrench className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">Sign in to view your bookings</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Track live technician arrival, approve itemized quotes, and view your 4-digit completion OTP.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <span>Sign In</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A]">My Bookings</h1>
            <p className="mt-1 text-sm text-[#475569]">
              Monitor repair progress, customize quotations, and complete OTP-verified payments.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadBookings()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <Link
              href="/technicians"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <span>New Booking</span>
            </Link>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-[#BFDBFE] pt-4">
          {(
            [
              { id: 'all', label: 'All Bookings' },
              { id: 'active', label: 'Active' },
              { id: 'action', label: 'Needs Action' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`cursor-pointer rounded-md border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] ${
                filter === tab.id
                  ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                  : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE]'
              }`}
            >
              {tab.label}
            </button>
          ))}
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
        <div className="mt-6 space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      )}

      {!loading && !error && filteredBookings.length === 0 && (
        <div className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-[#475569]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">No bookings found</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Book a verified technician in your area to get started.
          </p>
          <Link
            href="/technicians"
            className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C]"
          >
            <span>Browse Technicians</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {!loading && !error && filteredBookings.length > 0 && (
        <div className="mt-6 space-y-4">
          {filteredBookings.map((booking) => {
            const badge = getStatusBadgeMeta(booking.status);
            return (
              <article
                key={booking.booking_id}
                className="rounded-xl border border-[#BFDBFE] bg-white p-5 transition-colors duration-150 hover:border-[#1E40AF]"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#475569]">
                        #{booking.booking_id.slice(0, 8)}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-[#1E3A8A]">{booking.service_type}</h2>
                    <p className="line-clamp-2 text-sm text-[#475569]">
                      {booking.issue_description}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                        {booking.area} — {booking.landmark}
                      </span>
                      <span className="font-mono-tabular inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                        {formatSlotDateTime(booking.scheduled_slot)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    {booking.quotation && (
                      <div className="text-left sm:text-right">
                        <span className="text-xs font-medium text-[#475569]">Quote Total</span>
                        <p className="font-mono-tabular text-lg font-bold text-[#1E3A8A]">
                          {formatBDT(booking.quotation.total_amount)}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {booking.status === 'quote_sent' && (
                        <Link
                          href={`/bookings/${booking.booking_id}/quotation`}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#EA580C] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                        >
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Review Quote</span>
                        </Link>
                      )}
                      <Link
                        href={`/bookings/${booking.booking_id}`}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                      >
                        <span>Track Booking</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
