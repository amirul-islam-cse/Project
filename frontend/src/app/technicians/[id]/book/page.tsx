'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import {
  Booking,
  SERVICE_TYPES,
  Technician,
  generateSlotsForDayOffset,
} from '@/lib/customer';

const DAY_TABS = [
  { offset: 0, label: 'Today' },
  { offset: 1, label: 'Tomorrow' },
  { offset: 2, label: '+2 Days' },
] as const;

export default function BookTechnicianPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const techId = params?.id ?? '';

  const [user, setUser] = useState<AuthUser | null>(null);
  const [tech, setTech] = useState<Technician | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dayOffset, setDayOffset] = useState<number>(0);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [serviceType, setServiceType] = useState<string>(SERVICE_TYPES[0]);
  const [issueDescription, setIssueDescription] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [landmark, setLandmark] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setUser(getUser());
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function fetchTech() {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await apiFetch<{ technicians: Technician[] }>('/api/technicians');
        if (cancelled) return;
        const found = (data.technicians || []).find((item) => item.tech_id === techId) || null;
        if (!found) {
          setLoadError('Technician not found or currently unavailable.');
        } else {
          setTech(found);
          if (Array.isArray(found.skills) && found.skills.length > 0) {
            setServiceType(found.skills[0]);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof ApiError ? err.message : 'Failed to load technician.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (techId) {
      void fetchTech();
    }
    return () => {
      cancelled = true;
    };
  }, [techId]);

  const slots = useMemo(() => {
    if (!tech) return [];
    return generateSlotsForDayOffset(tech, dayOffset);
  }, [tech, dayOffset]);

  useEffect(() => {
    const firstOpen = slots.find((s) => !s.disabled);
    setSelectedSlot(firstOpen ? firstOpen.iso : '');
  }, [slots]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!tech) return;
    if (!user) {
      setSubmitError('Please sign in as a customer before confirming a booking.');
      return;
    }
    if (user.role !== 'customer') {
      setSubmitError('Only customer accounts can create bookings.');
      return;
    }
    if (!selectedSlot) {
      setSubmitError('Please select an available 2-hour time slot.');
      return;
    }
    if (!issueDescription.trim() || !streetAddress.trim() || !landmark.trim()) {
      setSubmitError('Please fill in issue description, street address, and nearby landmark.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiFetch<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          tech_id: tech.tech_id,
          service_type: serviceType,
          issue_description: issueDescription.trim(),
          area: tech.operating_area,
          street_address: streetAddress.trim(),
          landmark: landmark.trim(),
          scheduled_slot: selectedSlot,
        }),
      });
      router.push(`/bookings/${result.booking.booking_id}`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : 'Could not confirm booking. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-8" />
      </div>
    );
  }

  if (loadError || !tech) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">
            {loadError || 'Technician not found'}
          </h1>
          <Link
            href="/technicians"
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Technicians</span>
          </Link>
        </div>
      </div>
    );
  }

  const ratingNum = Number(tech.rating_avg || 0);
  const serviceOptions = Array.from(
    new Set([...(Array.isArray(tech.skills) ? tech.skills : []), ...SERVICE_TYPES])
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/technicians"
        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Technician Directory</span>
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        {/* Left Column: Technician Summary & Fixed Working Hours */}
        <aside className="lg:col-span-4">
          <div className="rounded-xl border border-[#BFDBFE] bg-white p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Verified Tech</span>
              </span>
              <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A]">
                <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" aria-hidden="true" />
                <span>{ratingNum > 0 ? ratingNum.toFixed(1) : 'New'}</span>
              </span>
            </div>

            <h1 className="mt-4 text-xl font-bold text-[#1E3A8A]">{tech.full_name}</h1>
            <div className="mt-1.5 flex items-center gap-1.5 text-sm text-[#475569]">
              <MapPin className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
              <span>Operating Area: {tech.operating_area}</span>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {(tech.skills || []).map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-[#E9EEF6] px-2.5 py-1 text-xs font-medium text-[#1E3A8A]"
                >
                  {skill}
                </span>
              ))}
            </div>

            <div className="mt-6 border-t border-[#BFDBFE] pt-4">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]">
                <Clock className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                <span>Fixed Working Hours (UTC)</span>
              </h2>
              {tech.working_hours ? (
                <div className="mt-2 space-y-1 text-sm text-[#1E3A8A]">
                  <p className="font-medium">
                    {(tech.working_hours.days || []).join(', ')}
                  </p>
                  <p className="font-mono-tabular text-xs text-[#475569]">
                    {tech.working_hours.start} – {tech.working_hours.end} UTC
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-sm text-[#475569]">Schedule not configured.</p>
              )}
            </div>

            {tech.emergency_leave?.active && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-[#D97706]">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Emergency Leave Window Active</span>
                </div>
                {tech.emergency_leave.reason && (
                  <p className="mt-1">{tech.emergency_leave.reason}</p>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Right Column: Slot Picker & Issue Form */}
        <section className="lg:col-span-8">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[#BFDBFE] bg-white p-6 sm:p-8"
          >
            <h2 className="text-xl font-bold text-[#1E3A8A]">
              Book a Fixed 2-Hour Slot
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Select a date and available 2-hour arrival window, then enter your repair address and nearby landmark.
            </p>

            {!user && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-[#D97706]">
                <span>Sign in with your customer account to confirm this booking.</span>
                <Link
                  href="/login"
                  className="cursor-pointer rounded-md bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A]"
                >
                  Sign In
                </Link>
              </div>
            )}

            {/* Date Tabs */}
            <div className="mt-6">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]">
                <Calendar className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                <span>Select Date</span>
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {DAY_TABS.map((tab) => {
                  const active = dayOffset === tab.offset;
                  return (
                    <button
                      key={tab.offset}
                      type="button"
                      onClick={() => setDayOffset(tab.offset)}
                      className={`cursor-pointer rounded-md border px-3 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] ${
                        active
                          ? 'border-[#1E40AF] bg-[#1E40AF] text-white'
                          : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2-Hour Slot Pills */}
            <div className="mt-5">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]">
                <Clock className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                <span>2-Hour Time Slots (UTC)</span>
              </span>

              {slots.length === 0 ? (
                <p className="mt-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-sm text-[#475569]">
                  No slots available for this technician.
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {slots.map((slot) => {
                    const isSelected = selectedSlot === slot.iso;
                    return (
                      <button
                        key={slot.iso}
                        type="button"
                        disabled={slot.disabled}
                        onClick={() => setSelectedSlot(slot.iso)}
                        className={`font-mono-tabular flex items-center justify-between rounded-md border px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] ${
                          slot.disabled
                            ? 'cursor-not-allowed border-[#E2E8F0] bg-[#F1F5F9] text-[#94A3B8]'
                            : isSelected
                              ? 'cursor-pointer border-[#EA580C] bg-orange-50 text-[#EA580C]'
                              : 'cursor-pointer border-[#BFDBFE] bg-white text-[#1E3A8A] hover:border-[#1E40AF] hover:bg-[#EFF6FF]'
                        }`}
                      >
                        <span>{slot.label}</span>
                        {slot.disabled ? (
                          <span className="font-sans text-xs">{slot.reason}</span>
                        ) : isSelected ? (
                          <CheckCircle2 className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Issue & Address Fields */}
            <div className="mt-6 space-y-4 border-t border-[#BFDBFE] pt-6">
              <div>
                <label
                  htmlFor="service-type"
                  className="flex items-center gap-1.5 text-sm font-semibold text-[#1E3A8A]"
                >
                  <Wrench className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                  <span>Service Type</span>
                </label>
                <select
                  id="service-type"
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="mt-1.5 w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                >
                  {serviceOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="issue-description"
                  className="block text-sm font-semibold text-[#1E3A8A]"
                >
                  Issue Description
                </label>
                <textarea
                  id="issue-description"
                  rows={3}
                  required
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  placeholder="Describe the hardware issue (e.g., Laptop fails to boot, SSD not detected)"
                  className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="street-address"
                    className="block text-sm font-semibold text-[#1E3A8A]"
                  >
                    Street Address ({tech.operating_area})
                  </label>
                  <input
                    id="street-address"
                    type="text"
                    required
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="House 14, Road 2, Dhanmondi"
                    className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="landmark"
                    className="block text-sm font-semibold text-[#1E3A8A]"
                  >
                    Nearby Landmark <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="landmark"
                    type="text"
                    required
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Opposite Star Kabab, Dhanmondi 2"
                    className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#DC2626]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#BFDBFE] pt-5">
              <Link
                href="/technicians"
                className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2.5 text-sm font-medium text-[#475569] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting || !selectedSlot}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <span>{submitting ? 'Confirming...' : 'Confirm Booking'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
