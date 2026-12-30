import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAFAFA] px-4 text-center">
      <BrandLogo className="mb-8" />
      <p className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
        404
      </p>
      <h1 className="mt-1 text-2xl font-bold text-neutral-950">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-neutral-600">
        The page or record you are looking for does not exist or may have been deleted.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
        >
          Go to Dashboard
        </Link>
        <Link
          href="/clients"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-300 bg-white px-5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50"
        >
          View Clients
        </Link>
      </div>
    </div>
  );
}
