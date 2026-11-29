'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MapPin,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';

interface PendingTechnician {
  tech_id: string;
  full_name: string;
  email: string;
  phone: string;
  operating_area: string;
  skills: string[];
  nid_number: string;
  document_url: string | null;
  is_verified: boolean;
  created_at: string;
}

export default function PendingTechniciansPage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [technicians, setTechnicians] = useState<PendingTechnician[]>([]);
  const [rejectedIds, setRejectedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const isAuthorized = user !== null && user.role === 'admin';

  const loadPending = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ technicians: PendingTechnician[] }>(
        '/api/admin/technicians/pending'
      );
      setTechnicians(Array.isArray(data.technicians) ? data.technicians : []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load pending technicians.');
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
    void loadPending();
  }, [authChecked, isAuthorized, loadPending]);

  const handleVerify = async (tech: PendingTechnician, approve: boolean) => {
    setProcessingId(tech.tech_id);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/admin/technicians/${tech.tech_id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ is_verified: approve }),
      });

      if (approve) {
        setTechnicians((prev) => prev.filter((item) => item.tech_id !== tech.tech_id));
        setFeedback(`Approved ${tech.full_name}. They can now accept bookings.`);
      } else {
        setRejectedIds((prev) => ({ ...prev, [tech.tech_id]: true }));
        setFeedback(`Marked ${tech.full_name} as unverified / rejected.`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update verification status.');
    } finally {
      setProcessingId(null);
    }
  };

  if (authChecked && !isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-[#BFDBFE] bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#D97706]" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-[#1E3A8A]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Please sign in with an Admin account to review pending technician applications.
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
            Pending Technician Verification
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Inspect NID numbers and verification documents before granting technician access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPending()}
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

      {feedback && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#16A34A]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      <section className="mt-6 overflow-hidden rounded-lg border border-[#BFDBFE] bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#475569]">
            Loading pending applicants...
          </div>
        ) : technicians.length === 0 ? (
          <div className="p-10 text-center">
            <UserCheck className="mx-auto h-10 w-10 text-[#16A34A]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#1E3A8A]">
              No pending technician applications.
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              All submitted technician profiles have been reviewed.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#BFDBFE] text-left text-sm">
              <thead className="bg-[#EFF6FF] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Area &amp; Skills</th>
                  <th className="px-4 py-3">NID Number</th>
                  <th className="px-4 py-3">Document</th>
                  <th className="px-4 py-3">Applied</th>
                  <th className="px-4 py-3 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE] bg-white">
                {technicians.map((tech) => {
                  const isBusy = processingId === tech.tech_id;
                  const isRejected = Boolean(rejectedIds[tech.tech_id]);
                  const skillsList = Array.isArray(tech.skills) ? tech.skills : [];

                  return (
                    <tr
                      key={tech.tech_id}
                      className="transition-colors duration-150 hover:bg-[#EFF6FF]/60"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#1E3A8A]">
                            {tech.full_name}
                          </span>
                          {isRejected && (
                            <span className="rounded border border-[#FCA5A5] bg-[#FEF2F2] px-1.5 py-0.5 text-[11px] font-semibold text-[#DC2626]">
                              Rejected
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#475569]">{tech.email}</div>
                        <div className="font-mono-tabular text-xs text-[#475569]">
                          {tech.phone}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#1E40AF]">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {tech.operating_area}
                        </span>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {skillsList.map((skill) => (
                            <span
                              key={skill}
                              className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] text-[#475569]"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 font-mono-tabular text-xs font-semibold text-[#1E3A8A]">
                        {tech.nid_number}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        {tech.document_url ? (
                          <a
                            href={tech.document_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#BFDBFE] bg-white px-2.5 py-1 text-xs font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                          >
                            <span>Preview Doc</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-xs text-[#475569]">No document</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 font-mono-tabular text-xs text-[#475569]">
                        {new Date(tech.created_at).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleVerify(tech, true)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleVerify(tech, false)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#B91C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
