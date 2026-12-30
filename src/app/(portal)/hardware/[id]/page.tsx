"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HardDrive } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { HardwareDetailClient } from "@/components/HardwareDetailClient";
import { attachSignedUrls } from "@/lib/data";
import { usePortal } from "@/lib/portal-store";
import { createClient } from "@/lib/supabase/client";
import type { HardwareAttachment, HardwareEntry } from "@/lib/types";

export default function HardwareDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { hardware, userEmail, loading, refresh, removeHardware, updateHardwareSerials } =
    usePortal();
  const [attachments, setAttachments] = useState<HardwareAttachment[] | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const entry = useMemo<HardwareEntry | null>(
    () => hardware.find((item) => item.id === id) ?? null,
    [hardware, id]
  );

  // Lazily load full attachment records + signed URLs for this item
  useEffect(() => {
    if (!entry) return;
    let cancelled = false;

    async function loadAttachments() {
      const supabase = createClient();
      const { data } = await supabase
        .from("hardware_attachments")
        .select("*")
        .eq("hardware_id", id)
        .order("created_at", { ascending: true });

      if (cancelled || !data) return;

      const [withUrls] = await attachSignedUrls(supabase, [
        { ...entry!, hardware_attachments: data as HardwareAttachment[] },
      ]);
      if (!cancelled) {
        setAttachments(withUrls.hardware_attachments ?? []);
      }
    }

    void loadAttachments();
    return () => {
      cancelled = true;
    };
  }, [entry, id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 animate-pulse">
        <div className="h-8 w-56 rounded bg-neutral-200" />
        <div className="h-44 rounded-xl border border-neutral-200 bg-white" />
      </div>
    );
  }

  if (!entry) {
    return (
      <EmptyState
        icon={<HardDrive className="h-5 w-5" />}
        title="Item not found"
        description="This record may have been deleted."
        action={
          <Link
            href="/hardware"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white"
          >
            Back to Hardware
          </Link>
        }
      />
    );
  }

  return (
    <HardwareDetailClient
      entry={{
        ...entry,
        hardware_attachments: attachments ?? [],
      }}
      loadingAttachments={attachments === null}
      userEmail={userEmail || null}
      onDeleted={(deletedId) => removeHardware(deletedId)}
      onSerialsUpdated={(serials) => updateHardwareSerials(entry.id, serials)}
      onAttachmentsChanged={(next) => {
        setAttachments(next);
        void refresh({ force: true });
      }}
    />
  );
}
