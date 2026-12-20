import Link from 'next/link';
import { Clock, RefreshCw, ShieldCheck, Wrench } from 'lucide-react';

export default function MaintenancePage() {
  return (
    <div className="mx-auto flex min-h-[75vh] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center">
      <div className="w-full rounded-xl border border-[#BFDBFE] bg-white p-8 sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-[#D97706]">
          <Wrench className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-[#D97706]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>SCHEDULED MAINTENANCE</span>
        </p>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
          FixitNow is Under Maintenance
        </h1>

        <p className="mt-2 text-sm text-[#475569]">
          We are currently deploying system updates and improving service reliability. Your bookings and data remain completely safe.
        </p>

        <div className="mt-6 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-left text-xs text-[#475569]">
          <div className="flex items-center gap-2 font-semibold text-[#1E3A8A]">
            <ShieldCheck className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
            <span>What to expect</span>
          </div>
          <p className="mt-1.5">
            Normal service will resume shortly. Please check back in a few minutes or refresh this page.
          </p>
        </div>

        <div className="mt-8 flex justify-center">
          <Link
            href="/"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#1E40AF] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Check Availability</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
