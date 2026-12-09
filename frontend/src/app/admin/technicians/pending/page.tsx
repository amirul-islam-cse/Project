'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatDateTime, TechnicianProfile } from '@/lib/customer';

interface PendingTechniciansResponse {
  technicians: TechnicianProfile[];
}

export default function AdminPendingTechniciansPage() {
  const [technicians, setTechnicians] = useState<TechnicianProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadPending = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<PendingTechniciansResponse>(
        '/api/admin/technicians/pending'
      );
      setTechnicians(data.technicians || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pending technicians');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const handleVerify = async (
    technicianId: string,
    verificationStatus: 'verified' | 'rejected'
  ) => {
    setUpdatingId(technicianId);
    setError(null);
    setActionMsg(null);
    try {
      await apiFetch(`/api/admin/technicians/${technicianId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status: verificationStatus }),
      });
      setActionMsg(
        verificationStatus === 'verified'
          ? 'Technician verified and enabled for bookings.'
          : 'Technician application rejected.'
      );
      await loadPending();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update verification status');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            Pending Technician Verifications
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Review and verify newly registered technicians before they appear in customer search.
          </p>
        </div>

        <button
          type="button"
          onClick={loadPending}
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
              className="h-28 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      ) : technicians.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#16A34A]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">All caught up</h2>
          <p className="mt-1 text-sm text-[#475569]">
            There are no pending technician applications right now.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {technicians.map((tech) => {
            const busy = updatingId === tech.technician_id;
            return (
              <div
                key={tech.technician_id}
                className="flex flex-col gap-4 rounded-xl border border-[#BFDBFE] bg-white p-6 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-bold text-[#1E3A8A]">{tech.full_name}</h2>
                    <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-[#D97706]">
                      Pending Verification
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-[#475569]">
                    {tech.email && (
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                        {tech.email}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                      <Phone className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                      {tech.phone}
                    </span>
                    {tech.created_at && (
                      <span className="font-mono-tabular text-xs">
                        Applied: {formatDateTime(tech.created_at)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerify(tech.technician_id, 'verified')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Verify</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleVerify(tech.technician_id, 'rejected')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-[#DC2626] hover:bg-red-50 disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
