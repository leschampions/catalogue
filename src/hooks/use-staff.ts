import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

import { getPublicConfig, getStaffStatus } from "@/lib/catalogue.functions";

export type StaffState =
  | { status: "loading" }
  | { status: "unconfigured" }
  | { status: "signed-out"; supabase: SupabaseClient }
  | { status: "not-staff"; supabase: SupabaseClient; email: string }
  | {
      status: "staff";
      supabase: SupabaseClient;
      email: string;
      token: string;
      cloudinaryReady: boolean;
    };

let browserClient: { key: string; client: SupabaseClient } | null = null;

/** Staff sign-in state. The server re-checks the role on every staff action. */
export function useStaff(): StaffState {
  const loadConfig = useServerFn(getPublicConfig);
  const loadStatus = useServerFn(getStaffStatus);
  const config = useQuery({ queryKey: ["public-config"], queryFn: () => loadConfig() });

  const supabaseCfg = config.data?.supabase ?? null;
  const supabase = useMemo(() => {
    if (!supabaseCfg || typeof window === "undefined") return null;
    const key = `${supabaseCfg.url}|${supabaseCfg.publishableKey}`;
    if (browserClient?.key !== key) {
      browserClient = { key, client: createClient(supabaseCfg.url, supabaseCfg.publishableKey) };
    }
    return browserClient.client;
  }, [supabaseCfg]);

  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  const userId = session?.user.id;
  const token = session?.access_token;
  const staff = useQuery({
    queryKey: ["staff-status", userId],
    queryFn: () => loadStatus({ data: { token: token ?? "" } }),
    enabled: token !== undefined,
  });

  if (config.isPending) return { status: "loading" };
  if (!supabase) return { status: "unconfigured" };
  if (session === undefined) return { status: "loading" };
  if (session === null || token === undefined) return { status: "signed-out", supabase };
  if (staff.isPending) return { status: "loading" };
  const email = session.user.email ?? "";
  if (staff.data?.isStaff !== true) return { status: "not-staff", supabase, email };
  return {
    status: "staff",
    supabase,
    email,
    token,
    cloudinaryReady: config.data?.cloudinaryReady === true,
  };
}
