"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2, Plus } from "lucide-react";
import { ClientFormModal } from "./ClientFormModal";

interface DashboardQuickActionsProps {
  userEmail: string | null;
}

export function DashboardQuickActions({ userEmail }: DashboardQuickActionsProps) {
  const router = useRouter();
  const [clientModalOpen, setClientModalOpen] = useState(false);

  return (
    <>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
        <button
          type="button"
          onClick={() => setClientModalOpen(true)}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 sm:h-10 sm:rounded-lg"
        >
          <Building2 className="h-4 w-4 shrink-0" />
          Add Client
        </button>
        <Link
          href="/hardware/new"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 sm:h-10 sm:rounded-lg"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Scan / Add
        </Link>
      </div>

      <ClientFormModal
        open={clientModalOpen}
        userEmail={userEmail}
        onClose={() => setClientModalOpen(false)}
        onSaved={(client) => {
          setClientModalOpen(false);
          router.push(`/clients/${client.id}`);
          router.refresh();
        }}
      />
    </>
  );
}
