'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import {
  Booking,
  BookingStatus,
  Technician,
  formatSlotDateTime,
  getStatusBadgeMeta,
} from '@/lib/customer';

const ACTIVE_PRIORITY_STATUSES = new Set<BookingStatus>([
  'en_route',
  'diagnosing',
  'quote_sent',
  'quote_approved',
  'parts_pickup',
]);

const TERMINAL_STATUSES = new Set<BookingStatus>([
  'repair_completed',
  'paid',
  'disputed',
  'cancelled',
  'emergency_reschedule',
  'admin_queue',
]);

export default function TechnicianDashboardPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [techProfile, setTechProfile] = useState<Technician | null>(null);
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
      const [bookingsRes, techsRes] = await Promise.all([
        apiFetch<{ bookings: Booking[] }>('/api/bookings'),
        apiFetch<{ technicians: Technician[] }>('/api/technicians').catch(() => ({
          technicians: [] as Technician[],
        })),
      ]);

      setBookings(Array.isArray(bookingsRes.bookings) ? bookingsRes.bookings : []);
      const found = (techsRes.technicians || []).find(
        (t) => String(t.tech_id) === String(currentUser.user_id)
      );
      setTechProfile(found ?? null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load technician dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const { activeJob, upcomingJobs, pastJobs } = useMemo(() => {
    const sorted = [...bookings].sort(
      (a, b) => new Date(a.scheduled_slot).getTime() - new Date(b.scheduled_slot).getTime()
    );

    const inProgress = sorted.find((b) => ACTIVE_PRIORITY_STATUSES.has(b.status));
    const assigned = sorted.filter((b) => b.status === 'assigned');
    const primary = inProgress ?? assigned[0] ?? null;

    const upcoming = sorted.filter(
      (b) =>
        b.booking_id !== primary?.booking_id &&
        !TERMINAL_STATUSES.has(b.status)
    );

    const past = sorted
      .filter((b) => TERMINAL_STATUSES.has(b.status))
      .sort((a, b) => new Date(b.scheduled_slot).getTime() - new Date(a.scheduled_slot).getTime());

    return { activeJob: primary, upcomingJobs: upcoming, pastJobs: past };
  }, [bookings]);

  if (!loading && (!user || user.role !== 'technician')) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-6 text-center">
          <Wrench className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">Technician Access Required</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Sign in with your technician account to view active jobs, manage your schedule, and complete repairs.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <span>Sign In</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  const isOnLeave = Boolean(techProfile?.emergency_leave?.active);

  return (
    <div className="mx-auto max-w-lg px-4 py-5 pb-12">
      {/* Header Card */}
      <section className="rounded-xl border border-[#BFDBFE] bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Technician PWA
            </p>
            <h1 className="mt-0.5 truncate text-xl font-bold text-[#1E3A8A]">
              {user?.full_name || 'Technician Dashboard'}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {techProfile?.is_verified ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#D97706]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Verification Pending
                </span>
              )}

              {isOnLeave && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#EA580C]/40 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-[#EA580C]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  On Emergency Leave
                </span>
              )}

              {techProfile?.operating_area && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-medium text-[#1E40AF]">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {techProfile.operating_area}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            aria-label="Refresh jobs"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#BFDBFE] bg-white text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>

        {/* Quick link to schedule */}
        <div className="mt-4 border-t border-[#BFDBFE]/60 pt-3">
          <Link
            href="/technician/schedule"
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-sm font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <span className="inline-flex items-center gap-2">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              Weekly Schedule &amp; Emergency Leave
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Active Job Card */}
      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#1E3A8A]">
            Active Job
          </h2>
          {activeJob && (
            <span className="font-mono-tabular text-xs font-semibold text-[#475569]">
              #{activeJob.booking_id.slice(0, 8).toUpperCase()}
            </span>
          )}
        </div>

        {loading ? (
          <div className="rounded-xl border border-[#BFDBFE] bg-white p-5">
            <div className="h-5 w-1/2 animate-pulse rounded bg-[#E9EEF6]" />
            <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-[#E9EEF6]" />
            <div className="mt-5 h-11 w-full animate-pulse rounded-lg bg-[#E9EEF6]" />
          </div>
        ) : activeJob ? (
          <div className="rounded-xl border-2 border-[#1E40AF] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[#1E3A8A]">{activeJob.service_type}</h3>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                  <Clock className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                  <span className="font-mono-tabular">{formatSlotDateTime(activeJob.scheduled_slot)}</span>
                </p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${
                  getStatusBadgeMeta(activeJob.status).className
                }`}
              >
                {getStatusBadgeMeta(activeJob.status).label}
              </span>
            </div>

            <div className="mt-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-sm">
              <div className="flex items-start gap-2 text-[#1E3A8A]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {activeJob.area} — {activeJob.landmark}
                  </p>
                  <p className="text-xs text-[#475569]">{activeJob.street_address}</p>
                </div>
              </div>
              <p className="mt-2 border-t border-[#BFDBFE]/70 pt-2 text-xs text-[#475569]">
                {activeJob.issue_description}
              </p>
            </div>

            <Link
              href={`/technician/job/${activeJob.booking_id}`}
              className="mt-4 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <span>
                {activeJob.status === 'assigned' ? 'Open Job & Start Trip' : 'Continue Active Job'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="rounded-xl border border-[#BFDBFE] bg-white p-6 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[#16A34A]" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-[#1E3A8A]">No active jobs right now</p>
            <p className="mt-1 text-xs text-[#475569]">
              Keep your weekly working hours up to date so customers in your area can book your open slots.
            </p>
          </div>
        )}
      </section>

      {/* Upcoming Slots List */}
      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#1E3A8A]">
            Upcoming Slots ({upcomingJobs.length})
          </h2>
        </div>

        {upcomingJobs.length === 0 ? (
          <div className="rounded-xl border border-[#BFDBFE] bg-white p-4 text-center text-sm text-[#475569]">
            No other upcoming bookings scheduled.
          </div>
        ) : (
          <ul className="space-y-3">
            {upcomingJobs.map((job) => {
              const badge = getStatusBadgeMeta(job.status);
              return (
                <li key={job.booking_id}>
                  <Link
                    href={`/technician/job/${job.booking_id}`}
                    className="block min-h-[44px] cursor-pointer rounded-xl border border-[#BFDBFE] bg-white p-4 transition-colors duration-150 hover:border-[#1E40AF] hover:bg-[#EFF6FF]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1E3A8A]">{job.service_type}</p>
                        <p className="mt-0.5 font-mono-tabular text-xs text-[#475569]">
                          {formatSlotDateTime(job.scheduled_slot)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[#475569]">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
                        {job.area} — {job.landmark}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Recent / Past Jobs */}
      {pastJobs.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-[#475569]">
            Recent &amp; Closed ({pastJobs.length})
          </h2>
          <ul className="space-y-2.5">
            {pastJobs.slice(0, 6).map((job) => {
              const badge = getStatusBadgeMeta(job.status);
              return (
                <li key={job.booking_id}>
                  <Link
                    href={`/technician/job/${job.booking_id}`}
                    className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#BFDBFE] bg-white px-4 py-3 transition-colors duration-150 hover:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1E3A8A]">
                        {job.service_type}
                      </p>
                      <p className="font-mono-tabular text-xs text-[#475569]">
                        {formatSlotDateTime(job.scheduled_slot)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
