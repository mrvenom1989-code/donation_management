import { createSupabaseServerClient } from "@/lib/supabase/server";
import { assertPermission, type PermissionAction } from "@/lib/permissions/rbac";
import type { AppRole } from "@/types/domain";

export interface AuthenticatedActor {
  userId: string;
  role: AppRole;
}

export async function requireAuthenticatedPermission(
  action: PermissionAction
): Promise<
  | { ok: true; actor: AuthenticatedActor; supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> }
  | { ok: false; status: number; error: string }
> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, status: 401, error: "Authentication required." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, is_deleted")
    .eq("id", user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.is_deleted ||
    !profile.is_active
  ) {
    return { ok: false, status: 403, error: "Active staff profile not found." };
  }

  const role = profile.role as AppRole;
  try {
    assertPermission(role, action);
  } catch (err) {
    return {
      ok: false,
      status: 403,
      error: err instanceof Error ? err.message : "Forbidden.",
    };
  }

  return { ok: true, actor: { userId: user.id, role }, supabase };
}
