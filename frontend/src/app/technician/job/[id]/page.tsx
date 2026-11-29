'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  KeyRound,
  MapPin,
  Navigation,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Store,
  Trash2,
  Wrench,
} from 'lucide-react';
import { ApiError, AuthUser, apiFetch, getUser } from '@/lib/api';
import {
  Booking,
  InventoryPart,
  QuotationPart,
  formatBDT,
  formatSlotDateTime,
  getStatusBadgeMeta,
} from '@/lib/customer';

interface PartnerShop {
  shop_id: string;
  shop_name: string;
  area: string;
  location_address: string;
  contact_phone: string;
  is_active: boolean;
}

interface BookingWithOptionalPhone extends Booking {
  customer_phone?: string;
  partner_shop_id?: string | null;
}

const DEFAULT_PROCUREMENT_FEE = 150;
const OTP_ELIGIBLE_STATUSES = new Set(['quote_approved', 'parts_pickup', 'diagnosing']);

export default function TechnicianJobPage() {
  const params = useParams<{ id: string }>();
  const bookingId = params?.id ?? '';

  const [user, setUser] = useState<AuthUser | null>(null);
  const [booking, setBooking] = useState<BookingWithOptionalPhone | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Quote builder state
  const [serviceFeeInput, setServiceFeeInput] = useState('500');
  const [includeProcurementFee, setIncludeProcurementFee] = useState(false);
  const [procurementFeeInput, setProcurementFeeInput] = useState(String(DEFAULT_PROCUREMENT_FEE));
  const [partsCatalog, setPartsCatalog] = useState<InventoryPart[]>([]);
  const [partsSearch, setPartsSearch] = useState('');
  const [loadingParts, setLoadingParts] = useState(false);
  const [selectedParts, setSelectedParts] = useState<QuotationPart[]>([]);
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Partner shop pickup voucher state
  const [partnerShops, setPartnerShops] = useState<PartnerShop[]>([]);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [loadingShops, setLoadingShops] = useState(false);
  const [verifyingVoucher, setVerifyingVoucher] = useState(false);

  // OTP completion state
  const [otpInput, setOtpInput] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [attemptsRemainingOverride, setAttemptsRemainingOverride] = useState<number | null>(null);

  const loadBooking = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      const currentUser = getUser();
      setUser(currentUser);
      if (!currentUser || currentUser.role !== 'technician') {
        setLoading(false);
        return;
      }
      if (!bookingId) {
        setLoading(false);
        return;
      }

      if (!silent) {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await apiFetch<{ booking: BookingWithOptionalPhone }>(
          `/api/bookings/${bookingId}`
        );
        setBooking(res.booking);
        setAttemptsRemainingOverride(null);
        setSelectedShopId((prev) => prev || res.booking.partner_shop_id || '');

        if (!silent && res.booking.status === 'quote_sent' && res.booking.quotation) {
          const quote = res.booking.quotation;
          setServiceFeeInput(String(quote.service_fee ?? 0));
          const procFee = Number(quote.procurement_fee ?? 0);
          setIncludeProcurementFee(procFee > 0);
          setProcurementFeeInput(String(procFee > 0 ? procFee : DEFAULT_PROCUREMENT_FEE));
          setSelectedParts(Array.isArray(quote.parts) ? quote.parts : []);
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Failed to load job details.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [bookingId]
  );

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  const isWaitingForApproval = booking?.status === 'quote_sent';

  // Poll every 5s when waiting on customer quotation approval
  useEffect(() => {
    if (!isWaitingForApproval) return;
    const timer = window.setInterval(() => {
      void loadBooking({ silent: true });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isWaitingForApproval, loadBooking]);

  // Load inventory parts when quote builder is visible
  const showQuoteBuilder =
    booking?.status === 'diagnosing' || booking?.status === 'quote_sent';

  useEffect(() => {
    if (!showQuoteBuilder) return;
    let cancelled = false;
    const fetchParts = async () => {
      setLoadingParts(true);
      try {
        const qs = partsSearch.trim()
          ? `?search=${encodeURIComponent(partsSearch.trim())}`
          : '';
        const res = await apiFetch<{ parts: InventoryPart[] }>(`/api/inventory/parts${qs}`);
        if (!cancelled) {
          setPartsCatalog(Array.isArray(res.parts) ? res.parts : []);
        }
      } catch {
        if (!cancelled) setPartsCatalog([]);
      } finally {
        if (!cancelled) setLoadingParts(false);
      }
    };
    void fetchParts();
    return () => {
      cancelled = true;
    };
  }, [showQuoteBuilder, partsSearch]);

  // Load partner shops when in quote_approved or parts_pickup
  const showPickupSection =
    booking?.status === 'quote_approved' || booking?.status === 'parts_pickup';

  useEffect(() => {
    if (!showPickupSection) return;
    let cancelled = false;
    const fetchShops = async () => {
      setLoadingShops(true);
      try {
        const res = await apiFetch<{ partner_shops: PartnerShop[] }>(
          '/api/inventory/partner-shops'
        );
        if (!cancelled) {
          const shops = Array.isArray(res.partner_shops) ? res.partner_shops : [];
          setPartnerShops(shops);
          if (!selectedShopId && shops.length > 0) {
            const areaMatch = shops.find(
              (s) => s.area.toLowerCase() === (booking?.area || '').toLowerCase()
            );
            setSelectedShopId((areaMatch ?? shops[0]).shop_id);
          }
        }
      } catch {
        if (!cancelled) setPartnerShops([]);
      } finally {
        if (!cancelled) setLoadingShops(false);
      }
    };
    void fetchShops();
    return () => {
      cancelled = true;
    };
  }, [showPickupSection, booking?.area, selectedShopId]);

  const handleAdvanceStatus = async (nextStatus: 'en_route' | 'diagnosing' | 'parts_pickup') => {
    if (!booking) return;
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStatus(true);
    try {
      const res = await apiFetch<{ booking: BookingWithOptionalPhone }>(
        `/api/bookings/${booking.booking_id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setBooking(res.booking);
      setActionSuccess(`Status updated to ${getStatusBadgeMeta(res.booking.status).label}.`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to update job status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddPart = (part: InventoryPart) => {
    const unitPrice = Number(part.unit_price_standard);
    setSelectedParts((prev) => [
      ...prev,
      {
        part_id: part.part_id,
        part_name: part.part_name,
        brand: part.brand,
        unit_price_standard: Number.isFinite(unitPrice) ? unitPrice : 0,
      },
    ]);
    if (!includeProcurementFee) {
      setIncludeProcurementFee(true);
    }
  };

  const handleRemovePart = (indexToRemove: number) => {
    setSelectedParts((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (next.length === 0) {
        setIncludeProcurementFee(false);
      }
      return next;
    });
  };

  const partsTotal = useMemo(
    () =>
      selectedParts.reduce((sum, p) => {
        const price = Number(p.unit_price_standard);
        return sum + (Number.isFinite(price) ? price : 0);
      }, 0),
    [selectedParts]
  );

  const parsedServiceFee = useMemo(() => {
    const num = Number(serviceFeeInput);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [serviceFeeInput]);

  const parsedProcurementFee = useMemo(() => {
    if (!includeProcurementFee) return 0;
    const num = Number(procurementFeeInput);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [includeProcurementFee, procurementFeeInput]);

  const quoteGrandTotal = parsedServiceFee + parsedProcurementFee + partsTotal;

  const handleSubmitQuotation = async (e: FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setActionError(null);
    setActionSuccess(null);

    const serviceNum = Number(serviceFeeInput);
    if (!Number.isFinite(serviceNum) || serviceNum < 0) {
      setActionError('Enter a valid non-negative service fee.');
      return;
    }

    const procurementNum = includeProcurementFee ? Number(procurementFeeInput) : 0;
    if (!Number.isFinite(procurementNum) || procurementNum < 0) {
      setActionError('Enter a valid non-negative procurement fee.');
      return;
    }

    setSubmittingQuote(true);
    try {
      const res = await apiFetch<{ booking: BookingWithOptionalPhone }>(
        `/api/bookings/${booking.booking_id}/quotation`,
        {
          method: 'POST',
          body: JSON.stringify({
            service_fee: serviceNum,
            procurement_fee: procurementNum,
            parts: selectedParts.map((p) => ({ part_id: p.part_id })),
          }),
        }
      );
      setBooking(res.booking);
      setActionSuccess('Quotation sent to customer. Waiting for approval.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to send quotation.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleConfirmPartsCollected = async () => {
    if (!booking) return;
    if (!selectedShopId) {
      setActionError('Select a partner shop before confirming parts collection.');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setVerifyingVoucher(true);
    try {
      const res = await apiFetch<{ booking: BookingWithOptionalPhone }>(
        '/api/inventory/partner-shops/voucher/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            booking_id: booking.booking_id,
            partner_shop_id: selectedShopId,
            pickup_status: 'collected',
          }),
        }
      );
      setBooking(res.booking);
      setActionSuccess('Parts pickup verified as collected.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to verify pickup voucher.');
    } finally {
      setVerifyingVoucher(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    const cleaned = otpInput.replace(/\D/g, '');
    if (cleaned.length !== 4) {
      setActionError('Enter the 4-digit completion OTP from the customer.');
      return;
    }

    setActionError(null);
    setActionSuccess(null);
    setVerifyingOtp(true);
    try {
      const res = await apiFetch<{ booking: BookingWithOptionalPhone }>(
        `/api/bookings/${booking.booking_id}/verify-otp`,
        {
          method: 'POST',
          body: JSON.stringify({ otp: cleaned }),
        }
      );
      setBooking(res.booking);
      setOtpInput('');
      setActionSuccess('OTP verified! Repair marked as completed.');
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
        if (err.status === 423) {
          setAttemptsRemainingOverride(0);
          void loadBooking({ silent: true });
        } else if (err.status === 400) {
          const maybeData = (err as ApiError & { data?: { attempts_remaining?: number } }).data;
          const nextRemaining =
            typeof maybeData?.attempts_remaining === 'number'
              ? maybeData.attempts_remaining
              : Math.max(0, 3 - ((booking.otp_attempts ?? 0) + 1));
          setAttemptsRemainingOverride(nextRemaining);
          void loadBooking({ silent: true });
        }
      } else {
        setActionError('Failed to verify OTP.');
      }
    } finally {
      setVerifyingOtp(false);
    }
  };

  if (!loading && (!user || user.role !== 'technician')) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-6 text-center">
          <Wrench className="mx-auto h-10 w-10 text-[#1E40AF]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold text-[#1E3A8A]">Technician Access Required</h1>
          <p className="mt-1 text-sm text-[#475569]">
            Sign in with your technician account to manage this job.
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

  const badge = booking ? getStatusBadgeMeta(booking.status) : null;
  const voucherCode = booking ? `BOOK-${booking.booking_id.slice(0, 4).toUpperCase()}` : '';
  const attemptsRemaining =
    attemptsRemainingOverride !== null
      ? attemptsRemainingOverride
      : Math.max(0, 3 - Number(booking?.otp_attempts ?? 0));
  const selectedShop = partnerShops.find((s) => s.shop_id === selectedShopId) ?? null;
  const partsCollected = Boolean(
    booking?.quotation?.parts?.length &&
      booking.quotation.parts.every((p) => p.pickup_status === 'collected' || p.pickup_status === 'installed')
  );

  return (
    <div className="mx-auto max-w-lg px-4 py-5 pb-14">
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/technician/dashboard"
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Dashboard</span>
        </Link>

        <button
          type="button"
          onClick={() => void loadBooking()}
          disabled={loading}
          aria-label="Refresh job"
          className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg border border-[#BFDBFE] bg-white text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#BFDBFE] bg-white p-5">
          <div className="h-6 w-2/3 animate-pulse rounded bg-[#E9EEF6]" />
          <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-[#E9EEF6]" />
          <div className="mt-5 h-24 w-full animate-pulse rounded-lg bg-[#E9EEF6]" />
        </div>
      ) : error || !booking ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-[#DC2626]"
        >
          <p className="font-semibold">{error || 'Booking not found.'}</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Job Header & Customer Landmark */}
          <section className="rounded-xl border border-[#BFDBFE] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono-tabular text-xs font-semibold text-[#475569]">
                  JOB #{booking.booking_id.slice(0, 8).toUpperCase()}
                </p>
                <h1 className="mt-0.5 text-xl font-bold text-[#1E3A8A]">
                  {booking.service_type}
                </h1>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[#475569]">
                  <Clock className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
                  <span className="font-mono-tabular">{formatSlotDateTime(booking.scheduled_slot)}</span>
                </p>
              </div>
              {badge && (
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${badge.className}`}
                >
                  {badge.label}
                </span>
              )}
            </div>

            <div className="mt-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3.5">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#1E40AF]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
                    Customer Landmark
                  </p>
                  <p className="mt-0.5 text-base font-bold text-[#1E3A8A]">
                    {booking.landmark}
                  </p>
                  <p className="mt-0.5 text-xs text-[#475569]">
                    {booking.street_address}, {booking.area}
                  </p>
                </div>
              </div>

              {booking.customer_phone && (
                <a
                  href={`tel:${booking.customer_phone}`}
                  className="mt-3 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#1E40AF] bg-white px-4 py-2 text-sm font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span>Call Customer ({booking.customer_phone})</span>
                </a>
              )}
            </div>

            <div className="mt-3 rounded-lg border border-[#BFDBFE]/70 bg-white p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                Reported Issue
              </p>
              <p className="mt-1 text-sm text-[#1E3A8A]">{booking.issue_description}</p>
            </div>
          </section>

          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-[#DC2626]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {actionSuccess && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3.5 text-sm text-[#16A34A]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {/* Step 1: Assigned -> En Route */}
          {booking.status === 'assigned' && (
            <section className="rounded-xl border border-[#BFDBFE] bg-white p-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">Step 1: Travel to Customer</h2>
              <p className="mt-1 text-xs text-[#475569]">
                Tap below when you depart for the customer&apos;s location.
              </p>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleAdvanceStatus('en_route')}
                className="mt-3 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                <span>{updatingStatus ? 'Updating...' : 'Start Trip (En Route)'}</span>
              </button>
            </section>
          )}

          {/* Step 2: En Route -> Diagnosing */}
          {booking.status === 'en_route' && (
            <section className="rounded-xl border border-[#BFDBFE] bg-white p-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">Step 2: On-Site Diagnosis</h2>
              <p className="mt-1 text-xs text-[#475569]">
                Once you arrive and inspect the hardware, start diagnosis to unlock the Quote Builder.
              </p>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => void handleAdvanceStatus('diagnosing')}
                className="mt-3 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
              >
                <Wrench className="h-4 w-4" aria-hidden="true" />
                <span>{updatingStatus ? 'Updating...' : 'Start Diagnosis'}</span>
              </button>
            </section>
          )}

          {/* Waiting for customer approval banner */}
          {booking.status === 'quote_sent' && booking.quotation && (
            <section className="rounded-xl border border-amber-300 bg-amber-50 p-4">
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-bold text-[#1E3A8A]">
                    Quotation Sent — Waiting for Customer Approval
                  </h2>
                  <p className="mt-0.5 text-xs text-[#475569]">
                    Total quoted:{' '}
                    <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                      {formatBDT(booking.quotation.total_amount)}
                    </span>
                    . This page refreshes automatically every 5 seconds.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Step 3: Quote Builder */}
          {showQuoteBuilder && (
            <section className="rounded-xl border border-[#BFDBFE] bg-white p-4">
              <h2 className="text-base font-bold text-[#1E3A8A]">
                {booking.status === 'quote_sent' ? 'Update & Resend Quotation' : 'Step 3: Quote Builder'}
              </h2>
              <p className="mt-1 text-xs text-[#475569]">
                Enter labor fee, optional procurement fee, and pick replacement parts from inventory.
              </p>

              <form onSubmit={handleSubmitQuotation} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="service-fee"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
                  >
                    Service / Labor Fee (BDT)
                  </label>
                  <input
                    id="service-fee"
                    type="number"
                    min="0"
                    step="1"
                    value={serviceFeeInput}
                    onChange={(e) => setServiceFeeInput(e.target.value)}
                    className="font-mono-tabular mt-1 min-h-[44px] w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  />
                </div>

                {/* Procurement fee toggle */}
                <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3">
                  <div className="flex min-h-[44px] items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#1E3A8A]">
                        Parts Procurement Fee
                      </p>
                      <p className="text-xs text-[#475569]">
                        Add fee for picking up parts from partner shop
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={includeProcurementFee}
                      aria-label="Toggle procurement fee"
                      onClick={() => setIncludeProcurementFee((v) => !v)}
                      className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] ${
                        includeProcurementFee
                          ? 'border-[#1E40AF] bg-[#1E40AF]'
                          : 'border-[#BFDBFE] bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform duration-150 ${
                          includeProcurementFee ? 'translate-x-7' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {includeProcurementFee && (
                    <div className="mt-2">
                      <label
                        htmlFor="procurement-fee"
                        className="block text-xs font-semibold text-[#475569]"
                      >
                        Procurement Amount (BDT)
                      </label>
                      <input
                        id="procurement-fee"
                        type="number"
                        min="0"
                        step="1"
                        value={procurementFeeInput}
                        onChange={(e) => setProcurementFeeInput(e.target.value)}
                        className="font-mono-tabular mt-1 min-h-[44px] w-full rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                      />
                    </div>
                  )}
                </div>

                {/* Parts Picker */}
                <div>
                  <label
                    htmlFor="parts-search"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
                  >
                    Search Inventory Parts
                  </label>
                  <div className="relative mt-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                      aria-hidden="true"
                    />
                    <input
                      id="parts-search"
                      type="text"
                      placeholder="Search by name, brand, or SKU..."
                      value={partsSearch}
                      onChange={(e) => setPartsSearch(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-[#BFDBFE] bg-white pl-9 pr-3 py-2 text-sm text-[#1E3A8A] placeholder:text-[#475569]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                    />
                  </div>

                  <div className="mt-2 max-h-56 space-y-2 overflow-y-auto rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/40 p-2">
                    {loadingParts ? (
                      <p className="p-2 text-xs text-[#475569]">Loading parts...</p>
                    ) : partsCatalog.length === 0 ? (
                      <p className="p-2 text-xs text-[#475569]">No matching parts found.</p>
                    ) : (
                      partsCatalog.map((part) => (
                        <div
                          key={part.part_id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-white p-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1E3A8A]">
                              {part.part_name}
                            </p>
                            <p className="font-mono-tabular text-xs text-[#475569]">
                              {part.brand} • {part.sku_code} • {formatBDT(part.unit_price_standard)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddPart(part)}
                            aria-label={`Add ${part.part_name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#1E40AF] bg-[#EFF6FF] px-3 text-xs font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            <span>Add</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Selected Parts */}
                {selectedParts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                      Selected Parts ({selectedParts.length})
                    </p>
                    <ul className="space-y-2">
                      {selectedParts.map((part, idx) => (
                        <li
                          key={`${part.part_id}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-white px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#1E3A8A]">
                              {part.part_name}
                            </p>
                            <p className="font-mono-tabular text-xs text-[#475569]">
                              {formatBDT(part.unit_price_standard)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemovePart(idx)}
                            aria-label={`Remove ${part.part_name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50 text-[#DC2626] transition-colors duration-150 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Quote Total Summary */}
                <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-sm">
                  <div className="flex justify-between text-[#475569]">
                    <span>Service Fee</span>
                    <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                      {formatBDT(parsedServiceFee)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between text-[#475569]">
                    <span>Procurement Fee</span>
                    <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                      {formatBDT(parsedProcurementFee)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between text-[#475569]">
                    <span>Parts ({selectedParts.length})</span>
                    <span className="font-mono-tabular font-semibold text-[#1E3A8A]">
                      {formatBDT(partsTotal)}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-[#BFDBFE] pt-2 text-base font-bold text-[#1E3A8A]">
                    <span>Total Quotation</span>
                    <span className="font-mono-tabular">{formatBDT(quoteGrandTotal)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingQuote}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
                >
                  <span>{submittingQuote ? 'Sending Quotation...' : 'Send Quotation to Customer'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </section>
          )}

          {/* Step 4: Partner Shop Pickup Voucher */}
          {showPickupSection && (
            <section className="rounded-xl border border-[#BFDBFE] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
                  <h2 className="text-base font-bold text-[#1E3A8A]">Partner Shop Pickup Voucher</h2>
                </div>
                {partsCollected && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Collected
                  </span>
                )}
              </div>

              {booking.status === 'quote_approved' && (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => void handleAdvanceStatus('parts_pickup')}
                  className="mt-3 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#1E40AF] bg-[#EFF6FF] px-4 py-2.5 text-sm font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                  <span>{updatingStatus ? 'Updating...' : 'Mark Status: Parts Pickup'}</span>
                </button>
              )}

              <div className="mt-3 rounded-lg border border-dashed border-[#1E40AF] bg-[#EFF6FF] p-3.5 text-center">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                  Show Voucher Code to Shopkeeper
                </p>
                <p className="font-mono-tabular mt-1 text-2xl font-bold tracking-widest text-[#1E40AF]">
                  {voucherCode}
                </p>
              </div>

              {booking.quotation?.parts && booking.quotation.parts.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {booking.quotation.parts.map((part, idx) => (
                    <li
                      key={`${part.part_id}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-[#1E3A8A]">{part.part_name}</span>
                      <span className="font-mono-tabular uppercase text-[#475569]">
                        {part.pickup_status || 'pending'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-[#475569]">
                  No replacement parts on this quotation. You can proceed directly to OTP verification below.
                </p>
              )}

              <div className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="partner-shop-select"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#475569]"
                  >
                    Assigned Partner Shop
                  </label>
                  <select
                    id="partner-shop-select"
                    value={selectedShopId}
                    onChange={(e) => setSelectedShopId(e.target.value)}
                    disabled={loadingShops}
                    className="mt-1 min-h-[44px] w-full cursor-pointer rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-sm text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                  >
                    {partnerShops.length === 0 ? (
                      <option value="">No active partner shops</option>
                    ) : (
                      partnerShops.map((shop) => (
                        <option key={shop.shop_id} value={shop.shop_id}>
                          {shop.shop_name} ({shop.area})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {selectedShop && (
                  <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3 text-xs text-[#475569]">
                    <p className="font-semibold text-[#1E3A8A]">{selectedShop.shop_name}</p>
                    <p className="mt-0.5">{selectedShop.location_address}</p>
                    <p className="font-mono-tabular mt-0.5">Tel: {selectedShop.contact_phone}</p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={verifyingVoucher || !selectedShopId}
                  onClick={() => void handleConfirmPartsCollected()}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {verifyingVoucher ? 'Verifying Voucher...' : 'Confirm Parts Collected'}
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* Step 5: 4-Digit Completion OTP */}
          {OTP_ELIGIBLE_STATUSES.has(booking.status) && (
            <section className="rounded-xl border-2 border-[#1E40AF] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-[#1E40AF]" aria-hidden="true" />
                  <h2 className="text-base font-bold text-[#1E3A8A]">Completion OTP</h2>
                </div>
                <span
                  className={`font-mono-tabular rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    attemptsRemaining <= 1
                      ? 'border-red-200 bg-red-50 text-[#DC2626]'
                      : 'border-amber-300 bg-amber-50 text-[#D97706]'
                  }`}
                >
                  Attempts remaining: {attemptsRemaining}
                </span>
              </div>

              <p className="mt-1 text-xs text-[#475569]">
                Ask the customer for their 4-digit completion OTP after they inspect the repaired device.
              </p>

              <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  placeholder="0000"
                  aria-label="4-digit completion OTP"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="font-mono-tabular min-h-[52px] w-full rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/40 px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
                />

                <button
                  type="submit"
                  disabled={verifyingOtp || otpInput.length !== 4 || attemptsRemaining <= 0}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{verifyingOtp ? 'Verifying OTP...' : 'Verify OTP & Complete Job'}</span>
                </button>
              </form>
            </section>
          )}

          {/* Terminal states */}
          {booking.status === 'repair_completed' && (
            <section className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-[#16A34A]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Repair Completed</p>
                  <p className="mt-0.5 text-xs">
                    OTP verified. Waiting for customer to complete payment.
                  </p>
                </div>
              </div>
            </section>
          )}

          {booking.status === 'paid' && (
            <section className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-[#16A34A]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Job Paid &amp; Closed</p>
                  <p className="mt-0.5 text-xs">
                    Customer payment has been recorded. Great work!
                  </p>
                </div>
              </div>
            </section>
          )}

          {booking.status === 'disputed' && (
            <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626]">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Booking Locked (Disputed)</p>
                  <p className="mt-0.5 text-xs">
                    Maximum OTP attempts exceeded. An Admin must review and resolve this job.
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
