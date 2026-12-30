"use client";

import { useEffect } from "react";
import { SettingsClient } from "@/components/SettingsClient";
import { usePortal } from "@/lib/portal-store";

export default function SettingsPage() {
  const {
    teamMembers,
    categories,
    loading,
    refresh,
    upsertTeamMember,
    removeTeamMember,
    upsertCategory,
    removeCategory,
  } = usePortal();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 animate-pulse">
        <div className="h-8 w-36 rounded bg-neutral-200" />
        <div className="h-44 rounded-xl border border-neutral-200 bg-white" />
        <div className="h-36 rounded-xl border border-neutral-200 bg-white" />
      </div>
    );
  }

  return (
    <SettingsClient
      teamMembers={teamMembers}
      categories={categories}
      onTeamMemberAdded={upsertTeamMember}
      onTeamMemberRemoved={removeTeamMember}
      onCategoryAdded={upsertCategory}
      onCategoryRemoved={removeCategory}
    />
  );
}
