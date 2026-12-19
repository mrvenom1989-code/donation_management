"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const NAV_ITEMS = [
  ["/admin", "Dashboard"],
  ["/admin/donations", "Donations"],
  ["/admin/expenses", "Expenses"],
  ["/admin/donors", "Donors"],
  ["/admin/campaigns", "Campaigns"],
  ["/admin/events", "Events"],
  ["/admin/reports", "Reports"],
  ["/admin/users", "Users"],
] as const;

export function AdminTopBar({ title }: { title: string }) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-amber-200/80 bg-white/95 backdrop-blur">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#8B0000] via-[#EA580C] to-[#F59E0B]" />
      <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
        <Link href="/admin" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/sanatan_logo_ui.png"
            alt="Sanatan Hindu Society of Southern Alberta logo"
            width={40}
            height={40}
            decoding="async"
            className="h-10 w-10 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="font-bold tracking-wide text-[#7F1D1D] text-xs sm:text-sm leading-tight truncate">
              SANATAN HINDU SOCIETY OF SOUTHERN ALBERTA
            </p>
            <p className="text-[11px] sm:text-xs text-stone-500 truncate">
              {title}
            </p>
          </div>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-1.5 text-sm shrink-0">
          {NAV_ITEMS.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="rounded-md px-2.5 py-1.5 text-stone-700 hover:bg-amber-50 font-medium"
            >
              {label}
            </Link>
          ))}
          <Link
            href="/"
            className="rounded-md px-2.5 py-1.5 text-[#8B0000] hover:bg-amber-50 font-medium"
          >
            Public Site
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="ml-1 rounded-md border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-50 font-medium"
          >
            Sign Out
          </button>
        </nav>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((p) => !p)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close admin menu" : "Open admin menu"}
          className="lg:hidden rounded-lg p-2 text-stone-700 hover:bg-amber-50 shrink-0"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <nav className="lg:hidden border-t border-amber-100 bg-white px-4 py-3 space-y-1 text-sm">
          {NAV_ITEMS.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[40px] items-center rounded-md px-3 py-2 text-stone-700 hover:bg-amber-50 font-medium"
            >
              {label}
            </Link>
          ))}
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-[40px] items-center rounded-md px-3 py-2 text-[#8B0000] hover:bg-amber-50 font-medium"
          >
            Public Site
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-2 flex min-h-[40px] w-full items-center rounded-md border border-stone-300 px-3 py-2 text-left text-stone-700 hover:bg-stone-50 font-medium"
          >
            Sign Out
          </button>
        </nav>
      )}
    </header>
  );
}
