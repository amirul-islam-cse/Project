'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  MapPin,
  Package,
  RefreshCw,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { apiFetch, getUser, User } from '@/lib/api';
import {
  Booking,
  formatBDT,
  formatDateTime,
  getStatusBadgeMeta,
  TechnicianProfile,
} from '@/lib/customer';

interface BookingsResponse {
  bookings: Booking[];
}

interface UpdateStatusResponse {
  technician: TechnicianProfile;
}

export default function TechnicianDashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isOnline, setIsOnline] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    const currentUser = getUser();
    setUser(currentUser);
    if (!currentUser || currentUser.role !== 'technician') {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [bookingsRes, techRes] = await Promise.all([
        apiFetch<BookingsResponse>('/api/bookings'),
        apiFetch<{ technicians: TechnicianProfile[] }>('/api/technicians'),
      ]);
      setBookings(bookingsRes.bookings || []);
      const me = (techRes.technicians || []).find(
        (t) => t.technician_id === currentUser.id
      );
      if (me) {
        setIsOnline(Boolean(me.is_online));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load technician dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleToggleOnline = async () => {
    setToggling(true);
    setError(null);
    try {
      const nextState = !isOnline;
      const data = await apiFetch<UpdateStatusResponse>('/api/technicians/status', {
        method: 'PATCH',
        body: JSON.stringify({ is_online: nextState }),
      });
      setIsOnline(Boolean(data.technician.is_online));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update online status');
    } finally {
      setToggling(false);
    }
  };

  if (!loading && (!user || user.role !== 'technician')) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-[#1E3A8A]">Technician Portal</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Please sign in with a technician account to access your jobs.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#1E40AF] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <span>Sign In</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  const activeBookings = bookings.filter(
    (b) => !['paid', 'cancelled'].includes(b.status)
  );
  const completedBookings = bookings.filter((b) => ['paid', 'cancelled'].includes(b.status));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 rounded-xl border border-[#BFDBFE] bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1E3A8A]">Technician Dashboard</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Manage your online availability, active repair jobs, and field parts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleToggleOnline}
            disabled={toggling}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold transition-colors duration-150 disabled:opacity-60 ${
              isOnline
                ? 'border-[#16A34A] bg-green-50 text-[#16A34A] hover:bg-green-100'
                : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#475569] hover:bg-slate-100'
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="h-4 w-4" aria-hidden="true" />
                <span>Online (Accepting Jobs)</span>
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4" aria-hidden="true" />
                <span>Offline</span>
              </>
            )}
          </button>

          <Link
            href="/technician/field-stock"
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF]"
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>Field Stock</span>
          </Link>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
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
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          <section>
            <h2 className="text-lg font-bold text-[#1E3A8A]">
              Active Jobs ({activeBookings.length})
            </h2>
            {activeBookings.length === 0 ? (
              <div className="mt-3 rounded-xl border border-[#BFDBFE] bg-white p-8 text-center">
                <Wrench className="mx-auto h-8 w-8 text-[#1E40AF]" aria-hidden="true" />
                <p className="mt-2 text-sm text-[#475569]">
                  No active jobs assigned right now.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {activeBookings.map((job) => {
                  const badge = getStatusBadgeMeta(job.status);
                  return (
                    <Link
                      key={job.id}
                      href={`/technician/job/${job.id}`}
                      className="block cursor-pointer rounded-xl border border-[#BFDBFE] bg-white p-5 transition-colors hover:border-[#1E40AF]"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-tabular rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#1E40AF]">
                              {job.booking_code}
                            </span>
                            <span className="text-base font-bold text-[#1E3A8A]">
                              {job.category_name || 'Hardware Service'}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm text-[#475569]">{job.issue_description}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                              {job.service_address}
                            </span>
                            {job.customer_name && <span>Customer: {job.customer_name}</span>}
                            <span className="inline-flex items-center gap-1 font-mono-tabular">
                              <Calendar className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                              {formatDateTime(job.created_at)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                          <span className="font-mono-tabular text-sm font-semibold text-[#1E3A8A]">
                            {formatBDT(job.base_price)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#EA580C]">
                            <span>Manage Job</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {completedBookings.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-[#1E3A8A]">
                Past Jobs ({completedBookings.length})
              </h2>
              <div className="mt-3 space-y-3">
                {completedBookings.map((job) => {
                  const badge = getStatusBadgeMeta(job.status);
                  return (
                    <Link
                      key={job.id}
                      href={`/technician/job/${job.id}`}
                      className="block cursor-pointer rounded-xl border border-[#BFDBFE] bg-white p-4 transition-colors hover:border-[#1E40AF]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#1E40AF]">
                            {job.booking_code}
                          </span>
                          <span className="font-semibold text-[#1E3A8A]">
                            {job.category_name || 'Service'}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-xs text-[#475569]">
                          {formatDateTime(job.created_at)}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
