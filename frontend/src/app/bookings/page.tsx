'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  MapPin,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { apiFetch, getUser } from '@/lib/api';
import { Booking, formatBDT, formatDateTime, getStatusBadgeMeta } from '@/lib/customer';

interface BookingsResponse {
  bookings: Booking[];
}

export default function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasAuth, setHasAuth] = useState(true);

  const loadBookings = useCallback(async () => {
    const user = getUser();
    if (!user) {
      setHasAuth(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<BookingsResponse>('/api/bookings');
      setBookings(data.bookings || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  if (!hasAuth) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-[#1E3A8A]">Sign in to view your bookings</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Track repair status, approve parts, pay invoices, and submit reviews.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#1E40AF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E3A8A]"
          >
            <span>Sign In</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Monitor live service progress, part requisitions, and invoices.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadBookings}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>

          <Link
            href="/technicians"
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C]"
          >
            <span>New Booking</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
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

      {loading ? (
        <div className="mt-6 space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <Wrench className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">No bookings yet</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Browse verified technicians to schedule your first repair.
          </p>
          <Link
            href="/technicians"
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#C2410C]"
          >
            <span>Find Technicians</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {bookings.map((booking) => {
            const badge = getStatusBadgeMeta(booking.status);
            return (
              <Link
                key={booking.id}
                href={`/bookings/${booking.id}`}
                className="block cursor-pointer rounded-xl border border-[#BFDBFE] bg-white p-5 transition-colors duration-150 hover:border-[#1E40AF]"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono-tabular rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#1E40AF]">
                        {booking.booking_code}
                      </span>
                      <h2 className="text-base font-bold text-[#1E3A8A]">
                        {booking.category_name || 'Hardware Service'}
                      </h2>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-1 text-sm text-[#475569]">
                      {booking.issue_description}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                        {booking.service_address}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                        <span className="font-mono-tabular">{formatDateTime(booking.created_at)}</span>
                      </span>
                      {booking.technician_name && (
                        <span>Technician: {booking.technician_name}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    {booking.base_price !== undefined && (
                      <span className="font-mono-tabular text-sm font-semibold text-[#1E3A8A]">
                        Base: {formatBDT(booking.base_price)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E40AF]">
                      <span>View Details</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
