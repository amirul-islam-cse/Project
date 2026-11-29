'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import { Booking, Technician, formatSlotDateTime } from '@/lib/customer';

interface EmergencyBooking extends Booking {
  sla_minutes: number;
  sla_deadline: string | null;
  minutes_in_queue: number | null;
  is_sla_breached: boolean;
}

function formatElapsedSla(createdAt: string, slaMinutes: number, nowMs: number): {
  label: string;
  breached: boolean;
} {
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) {
    return { label: `--:-- / ${String(slaMinutes).padStart(2, '0')}:00`, breached: false };
  }
  const elapsedSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const breached = elapsedSec > slaMinutes * 60;
  return {
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} / ${String(
      slaMinutes
    ).padStart(2, '0')}:00`,
    breached,
  };
}

export default function EmergencyQueuePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [bookings, setBookings] = useState<EmergencyBooking[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [selectedTechs, setSelectedTechs] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  const isAuthorized = user !== null && user.role === 'admin';

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [queueRes, techsRes] = await Promise.all([
        apiFetch<{ bookings: EmergencyBooking[] }>('/api/admin/emergency-queue'),
        apiFetch<{ technicians: Technician[] }>('/api/technicians'),
      ]);
      const queueList = Array.isArray(queueRes.bookings) ? queueRes.bookings : [];
      const techList = Array.isArray(techsRes.technicians) ? techsRes.technicians : [];
      setBookings(queueList);
      setTechnicians(techList);

      setSelectedTechs((prev) => {
        const next = { ...prev };
        for (const booking of queueList) {
          if (!next[booking.booking_id]) {
            const areaMatch = techList.find(
              (t) =>
                t.operating_area.toLowerCase() === booking.area.toLowerCase() &&
                String(t.tech_id) !== String(booking.tech_id)
            );
            const fallback = techList.find(
              (t) => String(t.tech_id) !== String(booking.tech_id)
            );
            if (areaMatch) next[booking.booking_id] = areaMatch.tech_id;
            else if (fallback) next[booking.booking_id] = fallback.tech_id;
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load emergency queue.');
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
    void loadQueue();
  }, [authChecked, isAuthorized, loadQueue]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleAssign = async (bookingId: string) => {
    const newTechId = selectedTechs[bookingId];
    if (!newTechId) {
      setError('Please select a technician before assigning.');
      return;
    }

    setAssigningId(bookingId);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/reassign-booking', {
        method: 'POST',
        body: JSON.stringify({ booking_id: bookingId, new_tech_id: newTechId }),
      });
      setBookings((prev) => prev.filter((b) => b.booking_id !== bookingId));
      const tech = technicians.find((t) => t.tech_id === newTechId);
      setFeedback(
        `Reassigned booking ${bookingId.slice(0, 8)} to ${tech?.full_name || 'technician'}.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to reassign booking.');
    } finally {
      setAssigningId(null);
    }
  };

  if (authChecked && !isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-[#BFDBFE] bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#D97706]" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-[#1E3A8A]">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Please sign in with an Admin account to manage the emergency reassignment queue.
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
            Emergency Reassignment Queue
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Orphaned bookings escalated from technician emergency leave. Target SLA: 15 minutes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadQueue()}
          className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Refresh Queue</span>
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
            Loading emergency queue...
          </div>
        ) : bookings.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#16A34A]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#1E3A8A]">
              Emergency queue is clear.
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              No bookings are currently waiting for emergency technician reassignment.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#BFDBFE] text-left text-sm">
              <thead className="bg-[#EFF6FF] text-xs font-semibold uppercase tracking-wide text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Booking</th>
                  <th className="px-4 py-3">Area &amp; Slot</th>
                  <th className="px-4 py-3">SLA Elapsed</th>
                  <th className="px-4 py-3">Assign Technician</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFDBFE] bg-white">
                {bookings.map((booking) => {
                  const sla = formatElapsedSla(
                    booking.created_at,
                    booking.sla_minutes || 15,
                    nowMs
                  );
                  const breached = booking.is_sla_breached || sla.breached;
                  const isBusy = assigningId === booking.booking_id;

                  return (
                    <tr
                      key={booking.booking_id}
                      className="transition-colors duration-150 hover:bg-[#EFF6FF]/60"
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono-tabular text-xs font-semibold text-[#1E40AF]">
                          #{booking.booking_id.slice(0, 8)}
                        </div>
                        <div className="mt-0.5 font-semibold text-[#1E3A8A]">
                          {booking.service_type}
                        </div>
                        <p className="mt-0.5 max-w-xs truncate text-xs text-[#475569]">
                          {booking.issue_description}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-medium text-[#1E40AF]">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {booking.area}
                        </span>
                        <div className="mt-1 font-mono-tabular text-xs text-[#475569]">
                          {formatSlotDateTime(booking.scheduled_slot)}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        <div
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono-tabular text-xs font-semibold ${
                            breached
                              ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#DC2626]'
                              : 'border-[#FCD34D] bg-[#FFFBEB] text-[#D97706]'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{sla.label}</span>
                        </div>
                        <div className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                          {breached ? 'SLA Breached' : 'Within SLA'}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <select
                            aria-label={`Select technician for booking ${booking.booking_id}`}
                            value={selectedTechs[booking.booking_id] || ''}
                            onChange={(e) =>
                              setSelectedTechs((prev) => ({
                                ...prev,
                                [booking.booking_id]: e.target.value,
                              }))
                            }
                            className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-2.5 py-1.5 text-xs text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                          >
                            <option value="">Select technician...</option>
                            {technicians.map((tech) => (
                              <option key={tech.tech_id} value={tech.tech_id}>
                                {tech.full_name} ({tech.operating_area})
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={isBusy || !selectedTechs[booking.booking_id]}
                            onClick={() => void handleAssign(booking.booking_id)}
                            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isBusy ? 'Assigning...' : 'Assign'}</span>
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
