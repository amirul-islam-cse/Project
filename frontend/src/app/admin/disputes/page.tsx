'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Dispute, formatDateTime, getDisputeBadgeMeta } from '@/lib/customer';

interface DisputesResponse {
  disputes: Dispute[];
}

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Modal state
  const [activeDispute, setActiveDispute] = useState<Dispute | null>(null);
  const [decision, setDecision] = useState<'resolved' | 'rejected'>('resolved');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDisputes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DisputesResponse>('/api/admin/disputes');
      setDisputes(data.disputes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load disputes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDisputes();
  }, [loadDisputes]);

  const openModal = (dispute: Dispute, initialDecision: 'resolved' | 'rejected') => {
    setActiveDispute(dispute);
    setDecision(initialDecision);
    setResolutionNotes('');
  };

  const handleResolveSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeDispute) return;
    setSubmitting(true);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch(`/api/admin/disputes/${activeDispute.id}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: decision,
          resolution_notes: resolutionNotes.trim() || null,
        }),
      });
      setActiveDispute(null);
      setResolutionNotes('');
      setActionMsg(`Dispute ${decision}.`);
      await loadDisputes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve dispute');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            Dispute Resolution
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Review customer and technician disputes and record resolution outcomes.
          </p>
        </div>

        <button
          type="button"
          onClick={loadDisputes}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] hover:bg-[#EFF6FF] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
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

      {loading ? (
        <div className="mt-6 space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      ) : disputes.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">No disputes</h2>
          <p className="mt-1 text-sm text-[#475569]">No booking disputes have been filed.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {disputes.map((d) => {
            const badge = getDisputeBadgeMeta(d.status);
            const isOpen = d.status === 'open' || d.status === 'under_review';
            return (
              <div
                key={d.id}
                className="rounded-xl border border-[#BFDBFE] bg-white p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono-tabular rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#1E40AF]">
                        {d.booking_code || d.booking_id.slice(0, 8)}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#475569]">
                        {formatDateTime(d.created_at)}
                      </span>
                    </div>

                    <p className="mt-3 text-sm font-semibold text-[#1E3A8A]">{d.reason}</p>

                    <p className="mt-1 text-xs text-[#475569]">
                      Raised by: {d.raised_by_name || d.raised_by}{' '}
                      {d.raised_by_email ? `(${d.raised_by_email})` : ''}
                    </p>

                    {d.resolution_notes && (
                      <div className="mt-3 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#1E3A8A]">
                        <strong>Resolution Notes:</strong> {d.resolution_notes}
                      </div>
                    )}
                  </div>

                  {isOpen && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openModal(d, 'resolved')}
                        className="cursor-pointer rounded-md bg-[#16A34A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-green-700"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal(d, 'rejected')}
                        className="cursor-pointer rounded-md border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Resolve / Reject Modal */}
      {activeDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1E3A8A]">
                {decision === 'resolved' ? 'Resolve Dispute' : 'Reject Dispute'}
              </h2>
              <button
                type="button"
                onClick={() => setActiveDispute(null)}
                aria-label="Close dispute modal"
                className="cursor-pointer rounded p-1 text-[#475569] hover:bg-[#EFF6FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} className="mt-4 space-y-4">
              <div>
                <span className="block text-xs font-medium uppercase text-[#475569]">
                  Decision
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDecision('resolved')}
                    className={`cursor-pointer rounded-md border px-3 py-2 text-sm font-semibold ${
                      decision === 'resolved'
                        ? 'border-[#16A34A] bg-green-50 text-[#16A34A]'
                        : 'border-[#BFDBFE] bg-white text-[#475569]'
                    }`}
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecision('rejected')}
                    className={`cursor-pointer rounded-md border px-3 py-2 text-sm font-semibold ${
                      decision === 'rejected'
                        ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                        : 'border-[#BFDBFE] bg-white text-[#475569]'
                    }`}
                  >
                    Reject
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-resolution-notes"
                  className="block text-sm font-medium text-[#1E3A8A]"
                >
                  Resolution Notes
                </label>
                <textarea
                  id="admin-resolution-notes"
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Enter admin resolution summary..."
                  className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveDispute(null)}
                  className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`cursor-pointer rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                    decision === 'resolved'
                      ? 'bg-[#16A34A] hover:bg-green-700'
                      : 'bg-[#DC2626] hover:bg-red-700'
                  }`}
                >
                  {submitting ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
