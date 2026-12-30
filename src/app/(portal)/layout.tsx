import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { isSupabaseConfigured } from "@/lib/env";
import { PortalProvider } from "@/lib/portal-store";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/setup");
  }

  return (
    <PortalProvider>
      <AppShell>{children}</AppShell>
    </PortalProvider>
  );
}
