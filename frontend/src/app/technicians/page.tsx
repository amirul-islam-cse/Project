'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Star,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { apiFetch, getToken } from '@/lib/api';
import { TechnicianProfile } from '@/lib/customer';

interface TechniciansResponse {
  technicians: TechnicianProfile[];
}

export default function TechniciansPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [technicians, setTechnicians] = useState<TechnicianProfile[]>([]);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTechnicians = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = onlineOnly ? '?online=true' : '';
      const data = await apiFetch<TechniciansResponse>(`/api/technicians${query}`);
      setTechnicians(data.technicians || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load technicians');
    } finally {
      setLoading(false);
    }
  }, [onlineOnly]);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setAuthChecked(true);
    fetchTechnicians();
  }, [fetchTechnicians, router]);

  if (!authChecked) {
    return null;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
            Verified Hardware Technicians
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Choose a verified technician and book a repair service directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={onlineOnly}
            onClick={() => setOnlineOnly((prev) => !prev)}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-3.5 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] ${
              onlineOnly
                ? 'border-[#16A34A] bg-green-50 text-[#16A34A]'
                : 'border-[#BFDBFE] bg-white text-[#475569] hover:bg-[#EFF6FF]'
            }`}
          >
            <Wifi className="h-4 w-4" aria-hidden="true" />
            <span>Online Only</span>
            <span
              className={`ml-1 inline-block h-2.5 w-2.5 rounded-full ${
                onlineOnly ? 'bg-[#16A34A]' : 'bg-slate-300'
              }`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={fetchTechnicians}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-3.5 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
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

      {loading ? (
        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6"
            />
          ))}
        </div>
      ) : technicians.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#BFDBFE] bg-white p-10 text-center">
          <Wrench className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-[#1E3A8A]">
            No technicians found
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            {onlineOnly
              ? 'No verified technicians are currently online. Try turning off the Online Only filter.'
              : 'No verified technicians are currently available.'}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {technicians.map((tech) => {
            const ratingNum = Number(tech.rating_avg || 0);
            const hasCoords = tech.current_lat !== null && tech.current_lng !== null;
            return (
              <article
                key={tech.technician_id}
                className="flex flex-col justify-between rounded-xl border border-[#BFDBFE] bg-white p-6 transition-colors duration-150 hover:border-[#1E40AF]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-[#1E3A8A]">{tech.full_name}</h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Verified</span>
                        </span>

                        {tech.is_online ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                            <Wifi className="h-3 w-3" aria-hidden="true" />
                            <span>Online</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-medium text-[#475569]">
                            <WifiOff className="h-3 w-3" aria-hidden="true" />
                            <span>Offline</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-1 text-xs font-semibold text-[#1E3A8A]">
                      <Star className="h-3.5 w-3.5 fill-[#EA580C] text-[#EA580C]" aria-hidden="true" />
                      <span className="font-mono-tabular">
                        {ratingNum.toFixed(2)} ({tech.rating_count})
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-[#BFDBFE] pt-4 text-sm text-[#475569]">
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-[#1E40AF]" aria-hidden="true" />
                      <span className="font-mono-tabular text-[#1E3A8A]">{tech.phone}</span>
                    </div>
                    {hasCoords && (
                      <div className="flex items-center gap-2 text-xs">
                        <MapPin className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                        <span className="font-mono-tabular">
                          GPS: {Number(tech.current_lat).toFixed(4)},{' '}
                          {Number(tech.current_lng).toFixed(4)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <Link
                  href={`/technicians/${tech.technician_id}/book`}
                  className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                >
                  <span>Book Service</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
