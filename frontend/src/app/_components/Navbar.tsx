'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  AUTH_CHANGE_EVENT,
  AuthUser,
  clearAuth,
  getRoleRedirectPath,
  getUser,
} from '@/lib/api';

interface NavLink {
  href: string;
  label: string;
}

function getLinksForRole(role: AuthUser['role'] | null): NavLink[] {
  switch (role) {
    case 'customer':
      return [
        { href: '/technicians', label: 'Technicians' },
        { href: '/bookings', label: 'My Bookings' },
      ];
    case 'technician':
      return [
        { href: '/technician/dashboard', label: 'Dashboard' },
        { href: '/technician/schedule', label: 'Schedule' },
      ];
    case 'inventory_manager':
      return [
        { href: '/inventory/catalog', label: 'Parts Catalog' },
        { href: '/inventory/partner-shops', label: 'Partner Shops' },
        { href: '/inventory/requisitions', label: 'Requisitions' },
      ];
    case 'admin':
      return [
        { href: '/admin/overview', label: 'Overview' },
        { href: '/admin/technicians/pending', label: 'Pending Techs' },
        { href: '/admin/emergency-queue', label: 'Emergency Queue' },
        { href: '/admin/disputes', label: 'Disputes' },
      ];
    default:
      return [{ href: '/technicians', label: 'Find Technicians' }];
  }
}

function formatRoleLabel(role: AuthUser['role']): string {
  switch (role) {
    case 'inventory_manager':
      return 'Inventory';
    case 'technician':
      return 'Technician';
    case 'admin':
      return 'Admin';
    default:
      return 'Customer';
  }
}

function RoleIcon({ role }: { role: AuthUser['role'] }) {
  switch (role) {
    case 'admin':
      return <ShieldCheck className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />;
    case 'inventory_manager':
      return <Package className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />;
    case 'technician':
      return <LayoutDashboard className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />;
    default:
      return <User className="h-3.5 w-3.5 text-[#1E40AF]" aria-hidden="true" />;
  }
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const syncAuth = () => setUser(getUser());
    syncAuth();

    window.addEventListener(AUTH_CHANGE_EVENT, syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener(AUTH_CHANGE_EVENT, syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    clearAuth();
    setUser(null);
    router.push('/login');
  };

  const navLinks = getLinksForRole(user?.role ?? null);
  const homeHref = user ? getRoleRedirectPath(user.role) : '/';

  return (
    <header className="sticky top-0 z-40 border-b border-[#BFDBFE] bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href={homeHref}
            className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-[#1E40AF] transition-colors duration-150 hover:text-[#1E3A8A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#1E40AF] text-white">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-lg font-bold tracking-tight">FixitNow</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {navLinks.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`cursor-pointer rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1E40AF]'
                      : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1E3A8A]'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <div className="flex items-center gap-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-sm">
                <RoleIcon role={user.role} />
                <span className="font-medium text-[#1E3A8A]">{user.full_name}</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-xs font-medium text-[#475569] border border-[#BFDBFE]">
                  {formatRoleLabel(user.role)}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-white px-3 py-1.5 text-sm font-medium text-[#475569] transition-colors duration-150 hover:border-[#DC2626] hover:text-[#DC2626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="cursor-pointer rounded-md border border-[#BFDBFE] bg-white px-4 py-2 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="cursor-pointer rounded-md bg-[#EA580C] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF]"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-[#BFDBFE] text-[#1E3A8A] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] md:hidden"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#BFDBFE] bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navLinks.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`cursor-pointer rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1E40AF]'
                      : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1E3A8A]'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-[#BFDBFE] pt-4">
            {user ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-sm">
                  <div className="flex items-center gap-2">
                    <RoleIcon role={user.role} />
                    <span className="font-medium text-[#1E3A8A]">{user.full_name}</span>
                  </div>
                  <span className="rounded border border-[#BFDBFE] bg-white px-2 py-0.5 text-xs font-medium text-[#475569]">
                    {formatRoleLabel(user.role)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-4 py-2.5 text-sm font-medium text-[#DC2626] transition-colors duration-150 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Link
                  href="/login"
                  className="flex w-full cursor-pointer items-center justify-center rounded-md border border-[#BFDBFE] bg-white px-4 py-2.5 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF]"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="flex w-full cursor-pointer items-center justify-center rounded-md bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C]"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
