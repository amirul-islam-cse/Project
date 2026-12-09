'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatBDT } from '@/lib/customer';

interface RevenueAnalytics {
  total_bookings: number;
  paid_bookings: number;
  completed_bookings: number;
  pending_dispatch_count: number;
  total_revenue: number;
  total_labor: number;
  total_parts: number;
  total_tax: number;
  active_technicians: number;
  open_disputes: number;
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<RevenueAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<RevenueAnalytics>('/api/admin/analytics/revenue');
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load revenue analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            Admin Overview
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Platform revenue, booking throughput, active technicians, and open disputes.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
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

      {loading || !stats ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Primary KPI Cards */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#BFDBFE] bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-[#475569]">
                  Total Revenue
                </span>
                <DollarSign className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
              </div>
              <div className="font-mono-tabular mt-3 text-2xl font-bold text-[#1E3A8A]">
                {formatBDT(stats.total_revenue)}
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                From {stats.paid_bookings} paid bookings
              </p>
            </div>

            <div className="rounded-xl border border-[#BFDBFE] bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-[#475569]">
                  Total Bookings
                </span>
                <ClipboardList className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
              </div>
              <div className="font-mono-tabular mt-3 text-2xl font-bold text-[#1E3A8A]">
                {stats.total_bookings}
              </div>
              <p className="mt-1 text-xs text-[#475569]">
                {stats.completed_bookings} completed · {stats.pending_dispatch_count} pending
                dispatch
              </p>
            </div>

            <div className="rounded-xl border border-[#BFDBFE] bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-[#475569]">
                  Active Technicians
                </span>
                <Users className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
              </div>
              <div className="font-mono-tabular mt-3 text-2xl font-bold text-[#1E3A8A]">
                {stats.active_technicians}
              </div>
              <p className="mt-1 text-xs text-[#475569]">Verified &amp; active accounts</p>
            </div>

            <div className="rounded-xl border border-[#BFDBFE] bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-[#475569]">
                  Open Disputes
                </span>
                <ShieldAlert className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />
              </div>
              <div className="font-mono-tabular mt-3 text-2xl font-bold text-[#DC2626]">
                {stats.open_disputes}
              </div>
              <p className="mt-1 text-xs text-[#475569]">Requires admin resolution</p>
            </div>
          </div>

          {/* Revenue Breakdown */}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
              <h2 className="text-lg font-bold text-[#1E3A8A]">Revenue Breakdown</h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#475569]">Labor Fees</span>
                  <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                    {formatBDT(stats.total_labor)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Consumed Parts</span>
                  <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                    {formatBDT(stats.total_parts)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Tax Collected (5%)</span>
                  <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                    {formatBDT(stats.total_tax)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#BFDBFE] pt-3 text-base font-bold text-[#1E3A8A]">
                  <span>Total Collected</span>
                  <span className="font-mono-tabular text-[#16A34A]">
                    {formatBDT(stats.total_revenue)}
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
              <h2 className="text-lg font-bold text-[#1E3A8A]">Admin Queues</h2>
              <div className="mt-4 space-y-3">
                <Link
                  href="/admin/technicians/pending"
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 transition-colors hover:border-[#1E40AF]"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-bold text-[#1E3A8A]">
                        Pending Technician Verifications
                      </div>
                      <div className="text-xs text-[#475569]">
                        Approve or reject newly registered field technicians
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                </Link>

                <Link
                  href="/admin/disputes"
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 transition-colors hover:border-[#1E40AF]"
                >
                  <div className="flex items-center gap-3">
                    <ShieldAlert className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />
                    <div>
                      <div className="text-sm font-bold text-[#1E3A8A]">
                        Dispute Resolution Queue
                      </div>
                      <div className="text-xs text-[#475569]">
                        {stats.open_disputes} open disputes awaiting review
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                </Link>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
