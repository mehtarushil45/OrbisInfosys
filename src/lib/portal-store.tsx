"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type {
  Category,
  Client,
  ClientWithSummary,
  HardwareEntry,
  TeamMember,
} from "@/lib/types";
import { getReadableError } from "@/lib/utils";

interface PortalContextValue {
  userEmail: string;
  authReady: boolean;
  clients: ClientWithSummary[];
  hardware: HardwareEntry[];
  categories: Category[];
  teamMembers: TeamMember[];
  hasLoaded: boolean;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: (options?: { force?: boolean }) => Promise<void>;
  upsertClient: (client: Client) => void;
  removeClient: (clientId: string) => void;
  upsertCategory: (category: Category) => void;
  removeCategory: (categoryId: string) => void;
  upsertTeamMember: (member: TeamMember) => void;
  removeTeamMember: (memberId: string) => void;
  removeHardware: (hardwareId: string) => void;
  updateHardwareSerials: (hardwareId: string, serialNumbers: string) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

const STALE_MS = 20_000;

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [userEmail, setUserEmail] = useState("");
  const [authReady, setAuthReady] = useState(false);

  const [clientsRaw, setClientsRaw] = useState<Client[]>([]);
  const [hardware, setHardware] = useState<HardwareEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastFetchedRef = useRef<number>(0);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async (options?: { force?: boolean }) => {
    const force = options?.force ?? false;
    if (!force && lastFetchedRef.current > 0 && Date.now() - lastFetchedRef.current < STALE_MS) {
      return;
    }
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const run = (async () => {
      setRefreshing(true);
      setError(null);
      try {
        const supabase = createClient();
        const [clientsRes, hardwareRes, categoriesRes, teamRes] = await Promise.all([
          supabase.from("clients").select("*").order("updated_at", { ascending: false }),
          supabase
            .from("hardware_entries")
            .select(
              "*, client:clients(id, name, city), category:categories(id, name), hardware_attachments(id)"
            )
            .order("installed_date", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase
            .from("categories")
            .select("*")
            .order("sort_order", { ascending: true })
            .order("name", { ascending: true }),
          supabase.from("team_members").select("*").order("name", { ascending: true }),
        ]);

        const firstErr =
          clientsRes.error || hardwareRes.error || categoriesRes.error || teamRes.error;
        if (firstErr) {
          throw new Error(firstErr.message);
        }

        const normalizedHardware: HardwareEntry[] = (
          (hardwareRes.data ?? []) as unknown[]
        ).map((raw) => {
          const item = raw as HardwareEntry & {
            client:
              | { id: string; name: string; city: string | null }
              | { id: string; name: string; city: string | null }[]
              | null;
            category: { id: string; name: string } | { id: string; name: string }[] | null;
          };
          return {
            ...item,
            client: Array.isArray(item.client) ? item.client[0] ?? null : item.client,
            category: Array.isArray(item.category)
              ? item.category[0] ?? null
              : item.category,
          };
        });

        setClientsRaw((clientsRes.data ?? []) as Client[]);
        setHardware(normalizedHardware);
        setCategories((categoriesRes.data ?? []) as Category[]);
        setTeamMembers((teamRes.data ?? []) as TeamMember[]);
        setHasLoaded(true);
        lastFetchedRef.current = Date.now();
      } catch (err) {
        setError(getReadableError(err, "Could not load data. Please try refreshing."));
      } finally {
        setRefreshing(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = run;
    return run;
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    void supabase.auth
      .getSession()
      .then(({ data: { session } }: { data: { session: Session | null } }) => {
      if (!active) return;
      if (!session) {
        router.replace("/login");
        return;
      }
      setUserEmail(session.user.email ?? "");
      setAuthReady(true);
      void refresh({ force: true });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: AuthChangeEvent, session: Session | null) => {
      if (!active) return;
      if (!session) {
        setUserEmail("");
        setAuthReady(false);
        lastFetchedRef.current = 0;
        router.replace("/login");
      } else {
        setUserEmail(session.user.email ?? "");
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [refresh, router]);

  const clients: ClientWithSummary[] = useMemo(() => {
    const summaryMap = new Map<
      string,
      { count: number; totalQty: number; lastDate: string | null }
    >();
    for (const item of hardware) {
      const curr = summaryMap.get(item.client_id) ?? {
        count: 0,
        totalQty: 0,
        lastDate: null,
      };
      curr.count += 1;
      curr.totalQty += Number(item.quantity) || 0;
      if (item.installed_date && (!curr.lastDate || item.installed_date > curr.lastDate)) {
        curr.lastDate = item.installed_date;
      }
      summaryMap.set(item.client_id, curr);
    }

    return clientsRaw.map((client) => {
      const summary = summaryMap.get(client.id);
      return {
        ...client,
        hardware_count: summary?.count ?? 0,
        total_quantity: summary?.totalQty ?? 0,
        last_installed_date: summary?.lastDate ?? null,
      };
    });
  }, [clientsRaw, hardware]);

  const upsertClient = useCallback((client: Client) => {
    setClientsRaw((current) => {
      const exists = current.some((c) => c.id === client.id);
      if (exists) {
        return current.map((c) => (c.id === client.id ? client : c));
      }
      return [client, ...current];
    });
  }, []);

  const removeClient = useCallback((clientId: string) => {
    setClientsRaw((current) => current.filter((c) => c.id !== clientId));
    setHardware((current) => current.filter((h) => h.client_id !== clientId));
  }, []);

  const upsertCategory = useCallback((category: Category) => {
    setCategories((current) => {
      const exists = current.some((c) => c.id === category.id);
      if (exists) return current.map((c) => (c.id === category.id ? category : c));
      return [...current, category].sort(
        (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)
      );
    });
  }, []);

  const removeCategory = useCallback((categoryId: string) => {
    setCategories((current) => current.filter((c) => c.id !== categoryId));
    setHardware((current) =>
      current.map((h) =>
        h.category_id === categoryId ? { ...h, category_id: null, category: null } : h
      )
    );
  }, []);

  const upsertTeamMember = useCallback((member: TeamMember) => {
    setTeamMembers((current) => {
      const exists = current.some((m) => m.id === member.id);
      const next = exists
        ? current.map((m) => (m.id === member.id ? member : m))
        : [...current, member];
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
  }, []);

  const removeTeamMember = useCallback((memberId: string) => {
    setTeamMembers((current) => current.filter((m) => m.id !== memberId));
  }, []);

  const removeHardware = useCallback((hardwareId: string) => {
    setHardware((current) => current.filter((h) => h.id !== hardwareId));
  }, []);

  const updateHardwareSerials = useCallback((hardwareId: string, serialNumbers: string) => {
    setHardware((current) =>
      current.map((h) =>
        h.id === hardwareId ? { ...h, serial_numbers: serialNumbers } : h
      )
    );
  }, []);

  const value = useMemo<PortalContextValue>(
    () => ({
      userEmail,
      authReady,
      clients,
      hardware,
      categories,
      teamMembers,
      hasLoaded,
      loading: !hasLoaded,
      refreshing,
      error,
      refresh,
      upsertClient,
      removeClient,
      upsertCategory,
      removeCategory,
      upsertTeamMember,
      removeTeamMember,
      removeHardware,
      updateHardwareSerials,
    }),
    [
      userEmail,
      authReady,
      clients,
      hardware,
      categories,
      teamMembers,
      hasLoaded,
      refreshing,
      error,
      refresh,
      upsertClient,
      removeClient,
      upsertCategory,
      removeCategory,
      upsertTeamMember,
      removeTeamMember,
      removeHardware,
      updateHardwareSerials,
    ]
  );

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error("usePortal must be used inside PortalProvider");
  }
  return ctx;
}
