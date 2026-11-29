import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Wrench,
} from 'lucide-react';

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: 'Verified Technicians',
    description:
      'Every technician is NID-verified and admin-approved before accepting hardware repair bookings.',
    badge: 'NID Verified',
    badgeColor: 'text-[#16A34A] bg-green-50 border-green-200',
  },
  {
    icon: Clock,
    title: 'Direct Fixed Time Slots',
    description:
      'Browse real-time availability by area and lock in a 2-hour slot immediately — no waiting on broadcast queues.',
    badge: 'Instant Booking',
    badgeColor: 'text-[#1E40AF] bg-[#EFF6FF] border-[#BFDBFE]',
  },
  {
    icon: CheckCircle2,
    title: 'Interactive Quotes & OTP',
    description:
      'Swap or remove replacement parts before approving any quote, and release payment only after verifying your 4-digit OTP.',
    badge: '4-Digit OTP Guard',
    badgeColor: 'text-[#EA580C] bg-orange-50 border-orange-200',
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      {/* Hero Section */}
      <section className="rounded-xl border border-[#BFDBFE] bg-white p-6 sm:p-10 lg:p-12">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            <span>On-Demand Local Hardware Repair</span>
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#1E3A8A] sm:text-4xl lg:text-5xl">
            Trusted technicians at your doorstep, on your schedule.
          </h1>

          <p className="mt-4 text-base leading-relaxed text-[#475569] sm:text-lg">
            Book verified laptop, desktop, and network specialists in your area with
            transparent itemized quotes, partner-shop parts pickup, and OTP-protected
            completion.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/technicians"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <span>Browse Technicians</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              href="/login"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-6 py-3 text-sm font-semibold text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
            >
              <span>Sign In to Account</span>
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4 text-xs font-medium text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />
              Dhanmondi · Mirpur · Uttara · Banani
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
              100% Upfront Pricing Breakdown
            </span>
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="mt-8 grid gap-6 md:grid-cols-3" aria-label="Platform highlights">
        {HIGHLIGHTS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex flex-col justify-between rounded-xl border border-[#BFDBFE] bg-white p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${item.badgeColor}`}
                  >
                    {item.badge}
                  </span>
                </div>
                <h2 className="mt-4 text-lg font-semibold text-[#1E3A8A]">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
