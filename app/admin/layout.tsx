import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect("/login?redirectTo=/admin");
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active, is_deleted")
      .eq("id", user.id)
      .maybeSingle();

    if (
      !profile ||
      profile.is_deleted ||
      !profile.is_active ||
      profile.role === "donor"
    ) {
      redirect("/donor");
    }
  }

  return <>{children}</>;
}
