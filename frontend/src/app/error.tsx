'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalErrorPage({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('Application error:', error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center">
      <div className="w-full rounded-xl border border-red-200 bg-white p-8 sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-[#DC2626]">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="font-mono-tabular mt-5 inline-flex items-center rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-[#DC2626]">
          UNEXPECTED ERROR
        </p>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#1E3A8A] sm:text-3xl">
          Something Went Wrong
        </h1>

        <p className="mt-2 text-sm text-[#475569]">
          We encountered an unexpected issue while loading this page. Please try again or return to the home page.
        </p>

        {error?.digest && (
          <p className="font-mono-tabular mt-4 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs text-[#475569]">
            Reference ID: {error.digest}
          </p>
        )}

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] sm:w-auto"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Try Again</span>
          </button>

          <Link
            href="/"
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-[#BFDBFE] bg-white px-5 py-2.5 text-sm font-medium text-[#1E40AF] transition-colors duration-150 hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] sm:w-auto"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
