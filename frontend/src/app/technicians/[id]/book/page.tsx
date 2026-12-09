'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Clock,
  MapPin,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import { apiFetch, getUser, User } from '@/lib/api';
import { formatBDT, ServiceCategory, TechnicianProfile } from '@/lib/customer';

interface TechniciansResponse {
  technicians: TechnicianProfile[];
}

interface CategoriesResponse {
  service_categories: ServiceCategory[];
}

interface CreateBookingResponse {
  booking: {
    id: string;
    booking_code: string;
  };
}

export default function BookTechnicianPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const technicianId = params?.id ?? '';

  const [user, setUser] = useState<User | null>(null);
  const [technician, setTechnician] = useState<TechnicianProfile | null>(null);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [serviceAddress, setServiceAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUser(getUser());
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [techRes, catRes] = await Promise.all([
          apiFetch<TechniciansResponse>('/api/technicians'),
          apiFetch<CategoriesResponse>('/api/service-categories'),
        ]);
        if (!active) return;

        const foundTech = (techRes.technicians || []).find(
          (t) => t.technician_id === technicianId
        );
        setTechnician(foundTech || null);
        const cats = catRes.service_categories || [];
        setCategories(cats);
        if (cats.length > 0) {
          setCategoryId(cats[0].id);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load booking options');
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [technicianId]);

  const selectedCategory = categories.find((c) => c.id === categoryId) || null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      router.push('/login');
      return;
    }

    const payload: Record<string, unknown> = {
      category_id: categoryId,
      technician_id: technicianId,
      issue_description: issueDescription.trim(),
      service_address: serviceAddress.trim(),
    };

    if (latitude.trim() !== '') {
      const latNum = Number(latitude);
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        setError('Latitude must be a valid number between -90 and 90.');
        return;
      }
      payload.latitude = latNum;
    }

    if (longitude.trim() !== '') {
      const lngNum = Number(longitude);
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        setError('Longitude must be a valid number between -180 and 180.');
        return;
      }
      payload.longitude = lngNum;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch<CreateBookingResponse>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      router.push(`/bookings/${data.booking.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create booking');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="h-80 animate-pulse rounded-xl border border-[#BFDBFE] bg-white p-6" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link
        href="/technicians"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E40AF] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Technicians</span>
      </Link>

      <div className="mt-4 rounded-xl border border-[#BFDBFE] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-3 border-b border-[#BFDBFE] pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#1E3A8A]">Book Hardware Repair</h1>
            <p className="mt-1 text-sm text-[#475569]">
              {technician
                ? `Assigning directly to ${technician.full_name}`
                : 'Technician selected'}
            </p>
          </div>

          {technician && (
            <div className="flex items-center gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs">
              <ShieldCheck className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
              <span className="font-semibold text-[#1E3A8A]">{technician.full_name}</span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-[#475569]">
                <Star className="h-3.5 w-3.5 fill-[#EA580C] text-[#EA580C]" aria-hidden="true" />
                {Number(technician.rating_avg || 0).toFixed(2)}
              </span>
            </div>
          )}
        </div>

        {!user && (
          <div className="mt-5 flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-[#D97706] sm:flex-row sm:items-center sm:justify-between">
            <span>Sign in as a customer to submit this booking.</span>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-md bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
            >
              Sign In
            </Link>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="book-category"
              className="block text-sm font-medium text-[#1E3A8A]"
            >
              Service Category
            </label>
            <div className="relative mt-1.5">
              <Wrench
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                aria-hidden="true"
              />
              <select
                id="book-category"
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} — {formatBDT(cat.base_price)} ({cat.estimated_duration_mins} mins)
                  </option>
                ))}
              </select>
            </div>
            {selectedCategory && (
              <div className="mt-2 flex flex-wrap items-center gap-4 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs text-[#475569]">
                <span className="font-mono-tabular font-semibold text-[#1E40AF]">
                  Base Labor: {formatBDT(selectedCategory.base_price)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                  Est. {selectedCategory.estimated_duration_mins} mins
                </span>
                {selectedCategory.description && <span>{selectedCategory.description}</span>}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="book-issue"
              className="block text-sm font-medium text-[#1E3A8A]"
            >
              Issue Description
            </label>
            <textarea
              id="book-issue"
              required
              rows={3}
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              placeholder="Describe the hardware issue, model, and symptoms..."
              className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2.5 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
            />
          </div>

          <div>
            <label
              htmlFor="book-address"
              className="block text-sm font-medium text-[#1E3A8A]"
            >
              Service Address
            </label>
            <div className="relative mt-1.5">
              <MapPin
                className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#475569]"
                aria-hidden="true"
              />
              <input
                id="book-address"
                type="text"
                required
                value={serviceAddress}
                onChange={(e) => setServiceAddress(e.target.value)}
                placeholder="House 14, Road 6, Dhanmondi, Dhaka"
                className="w-full rounded-md border border-[#BFDBFE] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="book-lat"
                className="block text-sm font-medium text-[#1E3A8A]"
              >
                Latitude (optional)
              </label>
              <input
                id="book-lat"
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="23.7465"
                className="font-mono-tabular mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2.5 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
              />
            </div>

            <div>
              <label
                htmlFor="book-lng"
                className="block text-sm font-medium text-[#1E3A8A]"
              >
                Longitude (optional)
              </label>
              <input
                id="book-lng"
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="90.3760"
                className="font-mono-tabular mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2.5 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !categoryId || (user !== null && user.role !== 'customer')}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{submitting ? 'Submitting Booking...' : 'Confirm Booking'}</span>
            {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </button>
        </form>
      </div>
    </div>
  );
}
