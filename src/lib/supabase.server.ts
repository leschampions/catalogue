import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env["CATALOGUE_SUPABASE_URL"];
  const key = process.env["CATALOGUE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  return { url, key };
}

/** Client for the user's Supabase project. With a token it acts as that signed-in user (RLS applies). */
export function getSupabase(token?: string): SupabaseClient | null {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  return createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
  });
}

export type StaffCheck =
  | { ok: true; supabase: SupabaseClient; userId: string }
  | { ok: false; reason: "unconfigured" | "signed-out" | "not-staff" };

/** Verifies the caller's sign-in token and that the account has the staff role. */
export async function checkStaff(token: string): Promise<StaffCheck> {
  const supabase = getSupabase(token);
  if (!supabase) return { ok: false, reason: "unconfigured" };
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return { ok: false, reason: "signed-out" };
  const { data: isStaff, error: roleError } = await supabase.rpc("has_role", {
    _user_id: data.user.id,
    _role: "staff",
  });
  if (roleError) console.error("has_role failed", roleError.message);
  if (isStaff !== true) return { ok: false, reason: "not-staff" };
  return { ok: true, supabase, userId: data.user.id };
}

export async function requireStaff(token: string) {
  const check = await checkStaff(token);
  if (!check.ok) {
    throw new Error(
      check.reason === "not-staff"
        ? "This account is not a staff account."
        : check.reason === "signed-out"
          ? "Please sign in again."
          : "Supabase is not connected yet.",
    );
  }
  return check;
}
