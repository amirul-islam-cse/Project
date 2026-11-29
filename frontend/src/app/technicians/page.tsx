'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Filter,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import {
  SERVICE_AREAS,
  SERVICE_TYPES,
  Technician,
  getNextAvailableSlotLabel,
} from '@/lib/customer';

export default function TechniciansPage() {
  const [area, setArea] = useState<string>('');
  const [service, setService] = useState<string>('');
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadTechnicians = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (area) params.set('area', area);
      if (service) params.set('service', service);
      const query = params.toString();
      const data = await apiFetch<{ technicians: Technician[] }>(
        `/api/technicians${query ? `?${query}` : ''}`
      );
      setTechnicians(Array.isArray(data.technicians) ? data.technicians : []);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Failed to load technicians. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [area, service]);

  useEffect(() => {
    void loadTechnicians();
  }, [loadTechnicians]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header & Filters */}
      <section className="rounded-xl border border-[#BFDBFE] bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1E40AF]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
              <span>NID-Verified Hardware Specialists</span>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
              Find a Technician
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Browse verified local technicians by Dhaka area and repair specialty, then lock in a fixed 2-hour slot.
            </p>
          </div>

          <Link
            href="/bookings"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2 text-sm font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>My Bookings</span>
          </Link>
        </div>

        <div className="mt-6 grid gap-4 border-t border-[#BFDBFE] pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="area-filter"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
              <span>Operating Area</span>
            </label>
            <select
              id="area-filter"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="mt-1.5 w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] transition-colors duration-150 focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <option value="">All Areas</option>
              {SERVICE_AREAS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="service-filter"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#475569]"
            >
              <Wrench className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
              <span>Service Specialty</span>
            </label>
            <select
              id="service-filter"
              value={service}
              onChange={(e) => setService(e.target.value)}
              className="mt-1.5 w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] transition-colors duration-150 focus:border-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <option value="">All Services</option>
              {SERVICE_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            {(area || service) && (
              <button
                type="button"
                onClick={() => {
                  setArea('');
                  setService('');
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#475569] transition-colors duration-150 hover:bg-[#EFF6FF] hover:text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <Filter className="h-4 w-4" aria-hidden="true" />
                <span>Clear Filters</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadTechnicians()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-[#DC2626]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadTechnicians()}
            className="cursor-pointer rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] transition-colors duration-150 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            >
              <div className="h-5 w-28 rounded bg-[#E9EEF6]" />
              <div className="mt-4 h-6 w-44 rounded bg-[#E9EEF6]" />
              <div className="mt-3 h-4 w-32 rounded bg-[#E9EEF6]" />
              <div className="mt-6 flex gap-2">
                <div className="h-6 w-20 rounded bg-[#E9EEF6]" />
                <div className="h-6 w-24 rounded bg-[#E9EEF6]" />
              </div>
              <div className="mt-8 h-10 w-full rounded bg-[#E9EEF6]" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && technicians.length === 0 && (
        <div className="mt-6 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <Wrench className="mx-auto h-10 w-10 text-[#475569]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">
            No verified technicians match your filters
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Try clearing the area or service filter to view all available specialists.
          </p>
          {(area || service) && (
            <button
              type="button"
              onClick={() => {
                setArea('');
                setService('');
              }}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              Show All Technicians
            </button>
          )}
        </div>
      )}

      {/* Technician Grid */}
      {!loading && !error && technicians.length > 0 && (
        <section
          aria-label="Available technicians"
          className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {technicians.map((tech) => {
            const nextSlot = getNextAvailableSlotLabel(tech);
            const ratingNum = Number(tech.rating_avg || 0);
            const onLeave = Boolean(tech.emergency_leave?.active);

            return (
              <article
                key={tech.tech_id}
                className="flex flex-col justify-between rounded-xl border border-[#BFDBFE] bg-white p-6 transition-colors duration-150 hover:border-[#1E40AF]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Verified Tech</span>
                    </span>

                    <span className="font-mono-tabular inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A]">
                      <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" aria-hidden="true" />
                      <span>{ratingNum > 0 ? ratingNum.toFixed(1) : 'New'}</span>
                    </span>
                  </div>

                  <h2 className="mt-4 text-lg font-bold text-[#1E3A8A]">{tech.full_name}</h2>

                  <div className="mt-1.5 flex items-center gap-1.5 text-sm text-[#475569]">
                    <MapPin className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                    <span>{tech.operating_area}</span>
                  </div>

                  {/* Skills Tags */}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {(Array.isArray(tech.skills) ? tech.skills : []).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md bg-[#E9EEF6] px-2.5 py-1 text-xs font-medium text-[#1E3A8A]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>

                  {/* Next Slot Pill */}
                  <div className="mt-4">
                    {onLeave ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-[#D97706]">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Emergency Leave Active</span>
                      </span>
                    ) : nextSlot ? (
                      <span className="font-mono-tabular inline-flex items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1E40AF]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Next: {nextSlot}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#E9EEF6] px-2.5 py-1 text-xs font-medium text-[#475569]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Check Schedule</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-6 border-t border-[#BFDBFE] pt-4">
                  <Link
                    href={`/technicians/${tech.tech_id}/book`}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    <span>Select &amp; Book</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
