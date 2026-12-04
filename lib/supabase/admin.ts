import { createClient } from "@supabase/supabase-js";
import { getRequiredSupabaseEnv, getServerEnv } from "@/lib/env";

/**
 * Creates a privileged Supabase client using the service-role key.
 * MUST ONLY be called in trusted server-side code (Route Handlers, Server Actions).
 */
export function createSupabaseAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error(
      "Security violation: Supabase service-role client cannot be used in browser code."
    );
  }

  const { url } = getRequiredSupabaseEnv();
  const { SUPABASE_SERVICE_ROLE_KEY } = getServerEnv();

  if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY on server.");
  }

  return createClient(url, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
