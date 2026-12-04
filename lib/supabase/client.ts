import { createBrowserClient } from "@supabase/ssr";
import { getRequiredSupabaseEnv } from "@/lib/env";

export function createSupabaseBrowserClient() {
  const { url, anonKey } = getRequiredSupabaseEnv();
  return createBrowserClient(url, anonKey);
}
