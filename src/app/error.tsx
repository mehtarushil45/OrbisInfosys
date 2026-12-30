"use client";

import Link from "next/link";
import { AlertCircle } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 text-center">
      <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-red-200 bg-red-50 text-[#DC2626]">
        <AlertCircle className="h-6 w-6" />
      </span>
      <h1 className="text-xl font-bold text-neutral-950">Something went wrong</h1>
      <p className="mt-2 max-w-md text-sm text-neutral-600">
        {error.message || "We could not load this page. Please check your connection and try again."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
        >
          Try Again
        </button>
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-300 bg-white px-5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50"
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
