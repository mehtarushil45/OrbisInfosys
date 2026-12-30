import { CheckCircle2, Database, KeyRound, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { COMPANY_PROFILE } from "@/lib/constants";

export default function SetupPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex justify-center">
          <BrandLogo />
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950">
            Connect Your Free Database to Start
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-neutral-600">
            This portal is configured for real production use (no demo or fake data).
            Complete these 3 quick steps once to connect your free Supabase project.
          </p>

          <ol className="mt-6 space-y-5">
            <li className="flex gap-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900">
                <Database className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-neutral-950">
                  1. Create a Free Supabase Project &amp; Run Schema
                </h2>
                <p className="mt-1 text-sm text-neutral-600">
                  Create a free project at{" "}
                  <span className="font-medium text-neutral-900">supabase.com</span>, open{" "}
                  <span className="font-medium text-neutral-900">SQL Editor</span>, paste the
                  contents of <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">supabase/schema.sql</code>, and click{" "}
                  <span className="font-medium text-neutral-900">Run</span>.
                </p>
              </div>
            </li>

            <li className="flex gap-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900">
                <KeyRound className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-neutral-950">
                  2. Add Environment Keys
                </h2>
                <p className="mt-1 text-sm text-neutral-600">
                  Copy <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">.env.example</code> to{" "}
                  <code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">.env.local</code> (or set them in Vercel) and fill in:
                </p>
                <pre className="mt-2 overflow-x-auto rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-800">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`}
                </pre>
              </div>
            </li>

            <li className="flex gap-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-neutral-950">
                  3. Add Team Member Accounts
                </h2>
                <p className="mt-1 text-sm text-neutral-600">
                  In Supabase go to{" "}
                  <span className="font-medium text-neutral-900">
                    Authentication → Users → Add User
                  </span>{" "}
                  to create logins for your team (everyone gets equal full access, no roles needed).
                </p>
              </div>
            </li>
          </ol>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-700">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              After adding <code className="font-mono">.env.local</code>, restart the server (
              <code className="font-mono">npm run dev</code>) and refresh this page. Full step-by-step instructions are in{" "}
              <code className="font-mono">README.md</code>.
            </span>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-neutral-500">
          {COMPANY_PROFILE.name} · {COMPANY_PROFILE.tagline}
        </p>
      </div>
    </div>
  );
}
