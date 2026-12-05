import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Allow the public landing shell to render even before Supabase env vars are configured.
  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const pathname = request.nextUrl.pathname;

  // API routes enforce their own auth/RBAC; skip redundant middleware getUser() roundtrips.
  if (pathname.startsWith("/api/")) {
    return supabaseResponse;
  }

  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  const hasDonorCookie = Boolean(
    request.cookies.get("shssa_donor_session")?.value
  );

  // Public pages without an active Supabase session cookie don't need a remote auth check.
  if (
    !hasAuthCookie &&
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/donor")
  ) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (pathname.startsWith("/admin") && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith("/donor") && !hasDonorCookie && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirectTo", pathname);
    loginUrl.searchParams.set("mode", "donor");
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}
