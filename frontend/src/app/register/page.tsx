'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react';
import { apiFetch, AuthUser, getRoleRedirectPath, setAuth } from '@/lib/api';

interface RegisterResponse {
  token: string;
  user: AuthUser;
}

type PublicRole = 'customer' | 'technician';

const AREA_OPTIONS = ['Dhanmondi', 'Mirpur', 'Uttara', 'Banani', 'Gulshan', 'Mohammadpur'];

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<PublicRole>('customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [operatingArea, setOperatingArea] = useState('Dhanmondi');
  const [skillsInput, setSkillsInput] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role,
      };

      if (role === 'technician') {
        payload.operating_area = operatingArea.trim();
        payload.skills = skillsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (nidNumber.trim()) {
          payload.nid_number = nidNumber.trim();
        }
      }

      const data = await apiFetch<RegisterResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuth(data.token, data.user);
      router.push(getRoleRedirectPath(data.user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-lg flex-col justify-center px-4 py-10 sm:px-6">
      <div className="rounded-xl border border-[#BFDBFE] bg-white p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#1E40AF] text-white">
            <Wrench className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[#1E3A8A]">Create your account</h1>
            <p className="text-xs text-[#475569]">
              Join FixitNow as a customer or verified technician
            </p>
          </div>
        </div>

        {/* Role Selector */}
        <div className="mt-6 grid grid-cols-2 gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-1">
          <button
            type="button"
            onClick={() => setRole('customer')}
            className={`flex cursor-pointer items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition-colors duration-150 ${
              role === 'customer'
                ? 'bg-[#1E40AF] text-white'
                : 'text-[#475569] hover:text-[#1E3A8A]'
            }`}
          >
            <User className="h-4 w-4" aria-hidden="true" />
            <span>Customer</span>
          </button>
          <button
            type="button"
            onClick={() => setRole('technician')}
            className={`flex cursor-pointer items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition-colors duration-150 ${
              role === 'technician'
                ? 'bg-[#1E40AF] text-white'
                : 'text-[#475569] hover:text-[#1E3A8A]'
            }`}
          >
            <Wrench className="h-4 w-4" aria-hidden="true" />
            <span>Technician</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-[#DC2626]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="reg-name"
              className="block text-sm font-medium text-[#1E3A8A]"
            >
              Full Name
            </label>
            <div className="relative mt-1.5">
              <User
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                aria-hidden="true"
              />
              <input
                id="reg-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Tariq Hasan"
                className="w-full rounded-md border border-[#BFDBFE] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-medium text-[#1E3A8A]"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                  aria-hidden="true"
                />
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-md border border-[#BFDBFE] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-sm font-medium text-[#1E3A8A]"
              >
                Phone Number
              </label>
              <div className="relative mt-1.5">
                <Phone
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                  aria-hidden="true"
                />
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01711000000"
                  className="w-full rounded-md border border-[#BFDBFE] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="reg-password"
              className="block text-sm font-medium text-[#1E3A8A]"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                aria-hidden="true"
              />
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-md border border-[#BFDBFE] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
              />
            </div>
          </div>

          {role === 'technician' && (
            <div className="space-y-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#1E40AF]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Technician Profile Details</span>
              </div>

              <div>
                <label
                  htmlFor="reg-area"
                  className="block text-sm font-medium text-[#1E3A8A]"
                >
                  Operating Area
                </label>
                <div className="relative mt-1.5">
                  <MapPin
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
                    aria-hidden="true"
                  />
                  <select
                    id="reg-area"
                    value={operatingArea}
                    onChange={(e) => setOperatingArea(e.target.value)}
                    className="w-full cursor-pointer rounded-md border border-[#BFDBFE] bg-white py-2.5 pl-10 pr-3 text-sm text-[#1E3A8A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
                  >
                    {AREA_OPTIONS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-skills"
                  className="block text-sm font-medium text-[#1E3A8A]"
                >
                  Skills (comma-separated)
                </label>
                <input
                  id="reg-skills"
                  type="text"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="Laptop Repair, SSD Upgrade, Router Setup"
                  className="mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2.5 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-nid"
                  className="block text-sm font-medium text-[#1E3A8A]"
                >
                  NID Number (optional for onboarding)
                </label>
                <input
                  id="reg-nid"
                  type="text"
                  value={nidNumber}
                  onChange={(e) => setNidNumber(e.target.value)}
                  placeholder="e.g. 1998123456789"
                  className="font-mono-tabular mt-1.5 w-full rounded-md border border-[#BFDBFE] bg-white px-3 py-2.5 text-sm text-[#1E3A8A] placeholder:text-[#475569]/60 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/20"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>
              {loading
                ? 'Creating account...'
                : role === 'technician'
                  ? 'Register as Technician'
                  : 'Create Customer Account'}
            </span>
            {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </button>
        </form>

        <p className="mt-6 border-t border-[#BFDBFE] pt-4 text-center text-sm text-[#475569]">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-semibold text-[#1E40AF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
