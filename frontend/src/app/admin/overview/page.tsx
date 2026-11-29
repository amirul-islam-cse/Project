'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CalendarCheck,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import { formatBDT } from '@/lib/customer';

interface RevenueAnalytics {
  total_bookings: number;
  paid_bookings: number;
  total_revenue: number;
  total_commission: number;
  active_technicians: number;
  emergency_queue_count: number;
}

export default function AdminOverviewPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [analytics, setAnalytics] = useState<RevenueAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized = user !== null && user.role === 'admin';

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<RevenueAnalytics>('/api/admin/analytics/revenue');
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load platform analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const currentUser = getUser();
    setUser(currentUser);
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (!isAuthorized) {
      setLoading(false);
      return;
    }
    void loadAnalytics();
  }, [authChecked, isAuthorized, loadAnalytics]);

  if (authChecked && !isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-[#BFDBFE] bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#D97706]" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-[#1E3A8A]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Please sign in with an Admin account to view platform KPIs and operations.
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

  const queueCount = analytics?.emergency_queue_count ?? 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A]">
            Admin Operations Overview
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Platform-wide booking volume, verified technicians, revenue, and emergency SLA queue.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAnalytics()}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Refresh KPIs</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-2 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <section
        aria-label="Key Performance Indicators"
        className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-lg border border-[#BFDBFE] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Total Bookings
            </span>
            <CalendarCheck className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#1E3A8A]">
            {loading ? '—' : analytics?.total_bookings ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            <span className="font-mono-tabular font-semibold text-[#16A34A]">
              {loading ? '—' : analytics?.paid_bookings ?? 0}
            </span>{' '}
            paid &amp; completed
          </p>
        </div>

        <div className="rounded-lg border border-[#BFDBFE] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Active Technicians
            </span>
            <Users className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#1E3A8A]">
            {loading ? '—' : analytics?.active_technicians ?? 0}
          </p>
          <p className="mt-1 text-xs text-[#475569]">Verified &amp; active on roster</p>
        </div>

        <div className="rounded-lg border border-[#BFDBFE] bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Platform Revenue
            </span>
            <Banknote className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-tabular text-3xl font-bold text-[#1E3A8A]">
            {loading ? '—' : formatBDT(analytics?.total_revenue ?? 0)}
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Commission:{' '}
            <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
              {loading ? '—' : formatBDT(analytics?.total_commission ?? 0)}
            </span>
          </p>
        </div>

        <div
          className={`rounded-lg border p-5 ${
            queueCount > 0
              ? 'border-[#FCD34D] bg-[#FFFBEB]'
              : 'border-[#BFDBFE] bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Pending Emergency Queue
            </span>
            <Clock
              className={`h-5 w-5 ${queueCount > 0 ? 'text-[#EA580C]' : 'text-[#1E40AF]'}`}
              aria-hidden="true"
            />
          </div>
          <p
            className={`mt-3 font-mono-tabular text-3xl font-bold ${
              queueCount > 0 ? 'text-[#EA580C]' : 'text-[#1E3A8A]'
            }`}
          >
            {loading ? '—' : queueCount}
          </p>
          <p className="mt-1 text-xs text-[#475569]">15-minute reassignment SLA</p>
        </div>
      </section>

      <section className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          href="/admin/emergency-queue"
          className="group flex cursor-pointer flex-col justify-between rounded-lg border border-[#BFDBFE] bg-white p-5 transition-colors duration-150 hover:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
        >
          <div>
            <div className="flex items-center gap-2 text-[#EA580C]">
              <Clock className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#1E3A8A]">Emergency Queue</h2>
            </div>
            <p className="mt-2 text-sm text-[#475569]">
              Reassign orphaned bookings from technician emergency leave within the 15-minute SLA.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#1E40AF] group-hover:underline">
            Open Queue <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </Link>

        <Link
          href="/admin/technicians/pending"
          className="group flex cursor-pointer flex-col justify-between rounded-lg border border-[#BFDBFE] bg-white p-5 transition-colors duration-150 hover:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
        >
          <div>
            <div className="flex items-center gap-2 text-[#1E40AF]">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#1E3A8A]">Pending Technicians</h2>
            </div>
            <p className="mt-2 text-sm text-[#475569]">
              Review NID numbers and verification documents to approve or reject technician applicants.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#1E40AF] group-hover:underline">
            Review Applicants <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </Link>

        <Link
          href="/admin/disputes"
          className="group flex cursor-pointer flex-col justify-between rounded-lg border border-[#BFDBFE] bg-white p-5 transition-colors duration-150 hover:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
        >
          <div>
            <div className="flex items-center gap-2 text-[#DC2626]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#1E3A8A]">Disputes &amp; OTP Locks</h2>
            </div>
            <p className="mt-2 text-sm text-[#475569]">
              Audit bookings locked after 3 failed completion OTP attempts and review quotations.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#1E40AF] group-hover:underline">
            Inspect Disputes <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </Link>
      </section>
    </main>
  );
}
