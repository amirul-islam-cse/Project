'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import {
  Booking,
  EmergencyLeave,
  Technician,
  WorkingHours,
  formatSlotDateTime,
} from '@/lib/customer';

const DAY_OPTIONS = [
  { key: 'Sun', label: 'Sunday' },
  { key: 'Mon', label: 'Monday' },
  { key: 'Tue', label: 'Tuesday' },
  { key: 'Wed', label: 'Wednesday' },
  { key: 'Thu', label: 'Thursday' },
  { key: 'Fri', label: 'Friday' },
  { key: 'Sat', label: 'Saturday' },
] as const;

const LEAVE_REASONS = [
  'Medical Emergency',
  'Family Emergency',
  'Vehicle / Transport Breakdown',
  'Equipment Failure',
  'Other',
] as const;

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function toLocalDateTimeInputValue(isoOrNull: string | null | undefined, fallbackOffsetHours = 0): string {
  const date = isoOrNull ? new Date(isoOrNull) : new Date(Date.now() + fallbackOffsetHours * 3600 * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

interface EmergencyLeaveResponse {
  tech_id: string;
  emergency_leave: EmergencyLeave;
  late_leave_count: number;
  affected_bookings_count?: number;
  late_leave_incremented?: boolean;
}

export default function TechnicianSchedulePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<Booking[]>([]);

  // Weekly working hours state
  const [days, setDays] = useState<string[]>(['Sun', 'Mon', 'Tue', 'Wed', 'Thu']);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('18:00');
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleSuccess, setScheduleSuccess] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  // Emergency leave state
  const [leaveActive, setLeaveActive] = useState(false);
  const [leaveStart, setLeaveStart] = useState(() => toLocalDateTimeInputValue(null, 0));
  const [leaveEnd, setLeaveEnd] = useState(() => toLocalDateTimeInputValue(null, 4));
  const [leaveReason, setLeaveReason] = useState<string>(LEAVE_REASONS[0]);
  const [savingLeave, setSavingLeave] = useState(false);
  const [leaveSuccess, setLeaveSuccess] = useState<string | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const loadScheduleData = useCallback(async () => {
    const currentUser = getUser();
    setUser(currentUser);
    if (!currentUser || currentUser.role !== 'technician') {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [techsRes, bookingsRes] = await Promise.all([
        apiFetch<{ technicians: Technician[] }>('/api/technicians').catch(() => ({
          technicians: [] as Technician[],
        })),
        apiFetch<{ bookings: Booking[] }>('/api/bookings').catch(() => ({
          bookings: [] as Booking[],
        })),
      ]);

      setBookings(Array.isArray(bookingsRes.bookings) ? bookingsRes.bookings : []);

      const profile = (techsRes.technicians || []).find(
        (t) => String(t.tech_id) === String(currentUser.user_id)
      );
      if (profile?.working_hours) {
        if (Array.isArray(profile.working_hours.days) && profile.working_hours.days.length > 0) {
          setDays(profile.working_hours.days);
        }
        if (profile.working_hours.start) setStartTime(profile.working_hours.start);
        if (profile.working_hours.end) setEndTime(profile.working_hours.end);
      }

      if (profile?.emergency_leave) {
        setLeaveActive(Boolean(profile.emergency_leave.active));
        if (profile.emergency_leave.start) {
          setLeaveStart(toLocalDateTimeInputValue(profile.emergency_leave.start));
        }
        if (profile.emergency_leave.end) {
          setLeaveEnd(toLocalDateTimeInputValue(profile.emergency_leave.end));
        }
        if (profile.emergency_leave.reason) {
          setLeaveReason(profile.emergency_leave.reason);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadScheduleData();
  }, [loadScheduleData]);

  const impactedBookings = useMemo(() => {
    if (!leaveActive || !leaveStart || !leaveEnd) return [];
    const startMs = new Date(leaveStart).getTime();
    const endMs = new Date(leaveEnd).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) return [];

    return bookings.filter((b) => {
      if (b.status !== 'assigned') return false;
      const slotMs = new Date(b.scheduled_slot).getTime();
      return !Number.isNaN(slotMs) && slotMs >= startMs && slotMs <= endMs;
    });
  }, [bookings, leaveActive, leaveStart, leaveEnd]);

  const hasLateOverlap = useMemo(() => {
    const nowMs = Date.now();
    return impactedBookings.some((b) => {
      const slotMs = new Date(b.scheduled_slot).getTime();
      return !Number.isNaN(slotMs) && Math.abs(slotMs - nowMs) <= TWO_HOURS_MS;
    });
  }, [impactedBookings]);

  const toggleDay = (dayKey: string) => {
    setScheduleSuccess(null);
    setScheduleError(null);
    setDays((prev) =>
      prev.includes(dayKey) ? prev.filter((d) => d !== dayKey) : [...prev, dayKey]
    );
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setScheduleSuccess(null);
    setScheduleError(null);

    if (days.length === 0) {
      setScheduleError('Select at least one working day.');
      return;
    }
    if (!startTime || !endTime || startTime >= endTime) {
      setScheduleError('End time must be later than start time.');
      return;
    }

    setSavingSchedule(true);
    try {
      const res = await apiFetch<{ tech_id: string; working_hours: WorkingHours }>(
        '/api/technicians/schedule',
        {
          method: 'POST',
          body: JSON.stringify({
            days,
            start: startTime,
            end: endTime,
          }),
        }
      );
      if (res.working_hours) {
        setDays(res.working_hours.days);
        setStartTime(res.working_hours.start);
        setEndTime(res.working_hours.end);
      }
      setScheduleSuccess('Weekly working hours saved.');
    } catch (err) {
      setScheduleError(err instanceof ApiError ? err.message : 'Failed to save schedule.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleSaveEmergencyLeave = async (e: FormEvent) => {
    e.preventDefault();
    setLeaveSuccess(null);
    setLeaveError(null);

    if (leaveActive) {
      if (!leaveStart || !leaveEnd) {
        setLeaveError('Start and end date/time are required when Emergency Leave is active.');
        return;
      }
      const startMs = new Date(leaveStart).getTime();
      const endMs = new Date(leaveEnd).getTime();
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
        setLeaveError('Leave end time must be after or equal to start time.');
        return;
      }
    }

    setSavingLeave(true);
    try {
      const payload = leaveActive
        ? {
            active: true,
            start: new Date(leaveStart).toISOString(),
            end: new Date(leaveEnd).toISOString(),
            reason: leaveReason,
          }
        : {
            active: false,
            start: null,
            end: null,
            reason: null,
          };

      const res = await apiFetch<EmergencyLeaveResponse>('/api/technicians/emergency-leave', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (leaveActive) {
        const affected = res.affected_bookings_count ?? 0;
        const lateMsg = res.late_leave_incremented
          ? ' Late leave count incremented (booking within 2h).'
          : '';
        setLeaveSuccess(
          `Emergency leave activated. ${affected} overlapping booking${
            affected === 1 ? '' : 's'
          } moved to emergency reschedule.${lateMsg}`
        );
      } else {
        setLeaveSuccess('Emergency leave turned off. You are available for bookings.');
      }
      await loadScheduleData();
    } catch (err) {
      setLeaveError(err instanceof ApiError ? err.message : 'Failed to update emergency leave.');
    } finally {
      setSavingLeave(false);
    }
  };

  if (!loading && (!user || user.role !== 'technician')) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-6 text-center">
          <Wrench className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">Technician Access Required</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Sign in with your technician account to configure working hours and emergency leave.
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

  return (
    <div className="mx-auto max-w-lg px-4 py-5 pb-12">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/technician/dashboard"
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      {/* Weekly Working Hours */}
      <section className="rounded-xl border border-[#BFDBFE] bg-white p-5">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
          <h1 className="text-lg font-bold text-[#1E3A8A]">Weekly Working Hours</h1>
        </div>
        <p className="mt-1 text-xs text-[#475569]">
          Customers can only book 2-hour slots inside your active working days and hours.
        </p>

        <form onSubmit={handleSaveSchedule} className="mt-4 space-y-4">
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wide text-[#475569]">
              Working Days
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DAY_OPTIONS.map((day) => {
                const checked = days.includes(day.key);
                return (
                  <label
                    key={day.key}
                    className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors duration-150 focus-within:ring-2 focus-within:ring-[#1E40AF] ${
                      checked
                        ? 'border-[#1E40AF] bg-[#EFF6FF] text-[#1E40AF]'
                        : 'border-[#BFDBFE] bg-white text-[#475569] hover:bg-[#EFF6FF]/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDay(day.key)}
                      className="h-4 w-4 accent-[#1E40AF]"
                    />
                    <span>{day.key}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="schedule-start"
                className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
              >
                Start Time
              </label>
              <div className="relative mt-1">
                <input
                  id="schedule-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setScheduleSuccess(null);
                    setScheduleError(null);
                  }}
                  className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="schedule-end"
                className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
              >
                End Time
              </label>
              <div className="relative mt-1">
                <input
                  id="schedule-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    setScheduleSuccess(null);
                    setScheduleError(null);
                  }}
                  className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />
              </div>
            </div>
          </div>

          {scheduleError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{scheduleError}</span>
            </div>
          )}

          {scheduleSuccess && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-[#16A34A]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{scheduleSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingSchedule || loading}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>{savingSchedule ? 'Saving Schedule...' : 'Save Working Hours'}</span>
          </button>
        </form>
      </section>

      {/* Emergency Leave Card */}
      <section className="mt-6 rounded-xl border-2 border-[#EA580C] bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#EA580C]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[#1E3A8A]">Emergency Leave</h2>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Toggle emergency leave to block new bookings and notify assigned customers to reschedule.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveEmergencyLeave} className="mt-4 space-y-4">
          {/* Toggle switch */}
          <div className="flex min-h-[48px] items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5">
            <div>
              <p className="text-sm font-semibold text-[#1E3A8A]">Emergency Leave Active</p>
              <p className="text-xs text-[#475569]">
                {leaveActive ? 'Leave window is enabled' : 'Currently accepting bookings'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={leaveActive}
              aria-label="Toggle emergency leave"
              onClick={() => {
                setLeaveActive((v) => !v);
                setLeaveSuccess(null);
                setLeaveError(null);
              }}
              className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] ${
                leaveActive
                  ? 'border-[#EA580C] bg-[#EA580C]'
                  : 'border-[#BFDBFE] bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform duration-150 ${
                  leaveActive ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {leaveActive && (
            <>
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="leave-start"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
                  >
                    Start Date &amp; Time
                  </label>
                  <input
                    id="leave-start"
                    type="datetime-local"
                    value={leaveStart}
                    onChange={(e) => {
                      setLeaveStart(e.target.value);
                      setLeaveSuccess(null);
                      setLeaveError(null);
                    }}
                    className="font-mono-tabular mt-1 min-h-[44px] w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="leave-end"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
                  >
                    End Date &amp; Time
                  </label>
                  <input
                    id="leave-end"
                    type="datetime-local"
                    value={leaveEnd}
                    onChange={(e) => {
                      setLeaveEnd(e.target.value);
                      setLeaveSuccess(null);
                      setLeaveError(null);
                    }}
                    className="font-mono-tabular mt-1 min-h-[44px] w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="leave-reason"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
                  >
                    Reason
                  </label>
                  <select
                    id="leave-reason"
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    className="mt-1 min-h-[44px] w-full cursor-pointer rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    {LEAVE_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {impactedBookings.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-[#D97706]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-bold">
                        {impactedBookings.length} assigned booking
                        {impactedBookings.length === 1 ? '' : 's'} will be impacted!
                      </p>
                      <p className="mt-0.5">
                        Affected customers will be moved to Emergency Reschedule.
                        {hasLateOverlap
                          ? ' Because a slot is within 2 hours, your late-leave counter will increase.'
                          : ''}
                      </p>
                      <ul className="mt-2 space-y-1 font-mono-tabular">
                        {impactedBookings.map((b) => (
                          <li key={b.booking_id}>
                            • {b.service_type} ({formatSlotDateTime(b.scheduled_slot)})
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {leaveError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{leaveError}</span>
            </div>
          )}

          {leaveSuccess && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-xs text-[#16A34A]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{leaveSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingLeave || loading}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <span>
              {savingLeave
                ? 'Updating Leave Status...'
                : leaveActive
                  ? 'Confirm Emergency Leave'
                  : 'Save (Leave Inactive)'}
            </span>
          </button>
        </form>
      </section>
    </div>
  );
}
