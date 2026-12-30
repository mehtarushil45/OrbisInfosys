"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Client } from "@/lib/types";
import { clientSchema, getFieldErrors } from "@/lib/validators";
import { getReadableError } from "@/lib/utils";
import { useToast } from "./Toast";

interface ClientFormModalProps {
  open: boolean;
  client?: Client | null;
  userEmail: string | null;
  onClose: () => void;
  onSaved: (client: Client) => void;
}

export function ClientFormModal({
  open,
  client,
  userEmail,
  onClose,
  onSaved,
}: ClientFormModalProps) {
  if (!open) return null;

  return (
    <ClientFormModalInner
      key={client?.id ?? "new"}
      client={client}
      userEmail={userEmail}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function ClientFormModalInner({
  client,
  userEmail,
  onClose,
  onSaved,
}: Omit<ClientFormModalProps, "open">) {
  const isEditing = Boolean(client);
  const { showToast } = useToast();
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(client?.name ?? "");
  const [contactPerson, setContactPerson] = useState(client?.contact_person ?? "");
  const [phone, setPhone] = useState(client?.phone ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [city, setCity] = useState(client?.city ?? "");
  const [address, setAddress] = useState(client?.address ?? "");
  const [gstin, setGstin] = useState(client?.gstin ?? "");
  const [notes, setNotes] = useState(client?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 40);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [saving, onClose]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = clientSchema.safeParse({
      name,
      contact_person: contactPerson,
      phone,
      email,
      city,
      address,
      gstin,
      notes,
    });

    if (!parsed.success) {
      setErrors(getFieldErrors(parsed.error));
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const supabase = createClient();
      if (isEditing && client) {
        const { data, error } = await supabase
          .from("clients")
          .update(parsed.data)
          .eq("id", client.id)
          .select()
          .single();

        if (error || !data) {
          throw new Error(error?.message ?? "Could not update client.");
        }
        showToast(`Updated "${data.name}".`);
        onSaved(data as Client);
      } else {
        const { data, error } = await supabase
          .from("clients")
          .insert({
            ...parsed.data,
            created_by_email: userEmail,
          })
          .select()
          .single();

        if (error || !data) {
          throw new Error(error?.message ?? "Could not add client.");
        }
        showToast(`Added "${data.name}".`);
        onSaved(data as Client);
      }
    } catch (err) {
      setFormError(getReadableError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl border border-neutral-200 bg-white shadow-xl sm:rounded-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <h2 id="client-modal-title" className="text-lg font-semibold text-neutral-950">
            {isEditing ? "Edit Client Company" : "Add Client Company"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-5">
          {formError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {formError}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="client-name" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Company Name <span className="text-[#DC2626]">*</span>
              </label>
              <input
                ref={nameInputRef}
                id="client-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Shreeji Textiles Pvt. Ltd."
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
              {errors.name && <p className="mt-1 text-xs text-[#DC2626]">{errors.name}</p>}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="client-contact" className="mb-1.5 block text-sm font-medium text-neutral-900">
                  Contact Person
                </label>
                <input
                  id="client-contact"
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="Optional"
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
                />
                {errors.contact_person && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.contact_person}</p>
                )}
              </div>

              <div>
                <label htmlFor="client-phone" className="mb-1.5 block text-sm font-medium text-neutral-900">
                  Phone Number
                </label>
                <input
                  id="client-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
                />
                {errors.phone && <p className="mt-1 text-xs text-[#DC2626]">{errors.phone}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="client-email" className="mb-1.5 block text-sm font-medium text-neutral-900">
                  Email
                </label>
                <input
                  id="client-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional"
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
                />
                {errors.email && <p className="mt-1 text-xs text-[#DC2626]">{errors.email}</p>}
              </div>

              <div>
                <label htmlFor="client-city" className="mb-1.5 block text-sm font-medium text-neutral-900">
                  City / Area
                </label>
                <input
                  id="client-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Bharuch, Ankleshwar"
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="client-address" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Site Address
              </label>
              <textarea
                id="client-address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Building, floor, landmark..."
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:py-2 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="client-gstin" className="mb-1.5 block text-sm font-medium text-neutral-900">
                GSTIN <span className="font-normal text-neutral-500">(Optional)</span>
              </label>
              <input
                id="client-gstin"
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="e.g., 24XXXXXXXXXXXXX"
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base uppercase text-neutral-950 placeholder:normal-case placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="client-notes" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Notes <span className="font-normal text-neutral-500">(Optional)</span>
              </label>
              <textarea
                id="client-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Visit timing, gate entry note, alternate contact..."
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:py-2 sm:text-sm"
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-neutral-200 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Save Client"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
