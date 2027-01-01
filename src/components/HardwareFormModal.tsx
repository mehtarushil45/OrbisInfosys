"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Category, Client, TeamMember } from "@/lib/types";
import { HardwareForm } from "./HardwareForm";

interface HardwareFormModalProps {
  open: boolean;
  clients: Pick<Client, "id" | "name" | "city">[];
  categories: Category[];
  teamMembers: TeamMember[];
  userEmail: string | null;
  onClose: () => void;
  onClientCreated: (client: Client) => void;
  onSaved: () => void;
}

export function HardwareFormModal({
  open,
  clients,
  categories,
  teamMembers,
  userEmail,
  onClose,
  onClientCreated,
  onSaved,
}: HardwareFormModalProps) {
  if (!open) return null;

  return (
    <HardwareFormModalInner
      clients={clients}
      categories={categories}
      teamMembers={teamMembers}
      userEmail={userEmail}
      onClose={onClose}
      onClientCreated={onClientCreated}
      onSaved={onSaved}
    />
  );
}

function HardwareFormModalInner({
  clients,
  categories,
  teamMembers,
  userEmail,
  onClose,
  onClientCreated,
  onSaved,
}: Omit<HardwareFormModalProps, "open">) {
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || saving) return;
      const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (openDialogs.length === 1) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [saving, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hardware-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-xl sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-200 bg-white px-5 py-4">
          <h2 id="hardware-modal-title" className="text-lg font-semibold text-neutral-950">
            Add Hardware
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#F2F6F7] px-4 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5">
          <HardwareForm
            mode="create"
            clients={clients}
            categories={categories}
            teamMembers={teamMembers}
            userEmail={userEmail}
            redirectOnSave={false}
            onCancel={onClose}
            onSavingChange={setSaving}
            onClientCreated={onClientCreated}
            onSaved={onSaved}
          />
        </div>
      </div>
    </div>
  );
}
