"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface PublicHeaderProps {
  institutionName: string;
}

export function PublicHeader({ institutionName }: PublicHeaderProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isDonor, setIsDonor] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/donor/auth/session")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setIsSignedIn(Boolean(d?.signedIn));
        setIsDonor(Boolean(d?.isDonor));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    await fetch("/api/donor/auth/logout", { method: "POST" }).catch(() => {});
    if (
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ) {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    }
    setIsSignedIn(false);
    setIsDonor(false);
    setMobileOpen(false);
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-amber-200/80 bg-white/95 backdrop-blur">
      <div className="h-1 w-full bg-gradient-to-r from-[#8B0000] via-[#EA580C] to-[#F59E0B]" />
      <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/sanatan_logo_ui.png"
            alt="Sanatan Hindu Society of Southern Alberta logo"
            width={44}
            height={44}
            decoding="async"
            className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="font-bold tracking-wide text-[#7F1D1D] text-xs sm:text-sm md:text-base leading-tight">
              <span className="sm:hidden">SHSSA</span>
              <span className="hidden sm:inline truncate block">{institutionName}</span>
            </p>
            <p className="text-[11px] sm:text-xs text-stone-500 truncate">
              Donation &amp; Financial Transparency Portal
            </p>
          </div>
        </Link>

        {/* Desktop navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-2 text-sm shrink-0"
        >
          <Link
            href="/#campaigns"
            className="rounded-md px-2.5 py-1.5 text-stone-600 hover:bg-amber-50 hover:text-stone-900 font-medium transition-colors"
          >
            Campaigns
          </Link>
          <Link
            href="/events"
            className="rounded-md px-2.5 py-1.5 text-stone-600 hover:bg-amber-50 hover:text-stone-900 font-medium transition-colors"
          >
            Events
          </Link>
          <Link
            href="/#leaderboard"
            className="rounded-md px-2.5 py-1.5 text-stone-600 hover:bg-amber-50 hover:text-stone-900 font-medium transition-colors"
          >
            Leaderboard
          </Link>
          <Link
            href="/donor"
            className="rounded-md px-3 py-1.5 text-stone-700 hover:bg-amber-50 hover:text-stone-900 font-medium transition-colors"
          >
            Donor Portal
          </Link>
          {!isDonor && (
            <Link
              href="/admin"
              className="rounded-md px-3 py-1.5 text-stone-700 hover:bg-amber-50 hover:text-stone-900 font-medium transition-colors"
            >
              Management
            </Link>
          )}
          {isSignedIn ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="rounded-md border border-stone-300 px-3.5 py-1.5 text-stone-700 font-medium hover:bg-stone-50 transition-colors"
            >
              Sign Out
            </button>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-[#EA580C] px-4 py-1.5 text-white font-semibold shadow-sm hover:bg-[#C2410C] transition-colors"
            >
              Sign In
            </Link>
          )}
        </nav>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="lg:hidden rounded-lg p-2 text-stone-700 hover:bg-amber-50 shrink-0"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-amber-100 bg-white px-4 py-3 space-y-1 text-sm"
        >
          <Link
            href="/#campaigns"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-[44px] items-center rounded-md px-3 py-2 text-stone-700 hover:bg-amber-50 font-medium"
          >
            Campaigns
          </Link>
          <Link
            href="/events"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-[44px] items-center rounded-md px-3 py-2 text-stone-700 hover:bg-amber-50 font-medium"
          >
            Events
          </Link>
          <Link
            href="/#leaderboard"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-[44px] items-center rounded-md px-3 py-2 text-stone-700 hover:bg-amber-50 font-medium"
          >
            Leaderboard
          </Link>
          <Link
            href="/donor"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-[44px] items-center rounded-md px-3 py-2 text-stone-700 hover:bg-amber-50 font-medium"
          >
            Donor Portal
          </Link>
          {!isDonor && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded-md px-3 py-2 text-stone-700 hover:bg-amber-50 font-medium"
            >
              Management
            </Link>
          )}
          {isSignedIn ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-md border border-stone-300 px-3 py-2 text-stone-700 font-medium hover:bg-stone-50"
            >
              Sign Out
            </button>
          ) : (
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="mt-2 flex min-h-[44px] items-center justify-center rounded-md bg-[#EA580C] px-3 py-2 text-white font-semibold hover:bg-[#C2410C]"
            >
              Sign In
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
