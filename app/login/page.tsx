"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

function LoginForm() {
  const searchParams = useSearchParams();
  const initialMode =
    searchParams.get("mode") === "donor" ||
    (searchParams.get("redirectTo") ?? "").startsWith("/donor")
      ? "donor"
      : "staff";
  const redirectTo =
    searchParams.get("redirectTo") ||
    (initialMode === "donor" ? "/donor" : "/admin");

  const [mode, setMode] = useState<"donor" | "staff">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (mode === "donor") {
        const res = await fetch("/api/donor/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(json.error || "Sign-in failed.");
          setLoading(false);
          return;
        }
        window.location.assign("/donor");
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      const safeTarget =
        redirectTo.startsWith("/") && !redirectTo.startsWith("//")
          ? redirectTo
          : "/admin";
      window.location.assign(safeTarget);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-amber-200/80 bg-white p-6 sm:p-8 shadow-sm space-y-5">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/sanatan_logo_ui.png"
          alt="Sanatan Hindu Society of Southern Alberta logo"
          className="h-11 w-11 object-contain"
        />
        <div>
          <h1 className="text-xl font-bold text-stone-900">Sign In</h1>
          <p className="text-xs text-stone-500">
            Donor Portal &amp; Management Access
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 rounded-lg bg-amber-50 p-1 text-xs font-semibold">
        <button
          type="button"
          onClick={() => {
            setMode("donor");
            setError(null);
          }}
          className={`rounded-md py-1.5 transition-colors ${
            mode === "donor"
              ? "bg-white text-[#8B0000] shadow-xs"
              : "text-stone-600"
          }`}
        >
          Donor Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("staff");
            setError(null);
          }}
          className={`rounded-md py-1.5 transition-colors ${
            mode === "staff"
              ? "bg-white text-[#8B0000] shadow-xs"
              : "text-stone-600"
          }`}
        >
          Staff / Admin
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-semibold text-stone-700 mb-1"
          >
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-xs font-semibold text-stone-700 mb-1"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#EA580C]"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50 transition-colors"
        >
          {loading
            ? "Signing in..."
            : mode === "donor"
            ? "Sign In to Donor Portal"
            : "Sign In to Management"}
        </button>
      </form>

      <div className="pt-2 flex flex-wrap justify-between items-center gap-2 text-xs sm:text-sm border-t border-stone-100">
        <Link
          href="/register"
          className="text-[#EA580C] hover:underline font-semibold"
        >
          New Donor / Set Password (OTP) &rarr;
        </Link>
        <Link href="/" className="text-[#8B0000] hover:underline font-medium">
          Back to Public Site
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className="border-b border-amber-200/80 bg-white">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#8B0000] via-[#EA580C] to-[#F59E0B]" />
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/sanatan_logo_ui.png"
            alt="Sanatan Hindu Society of Southern Alberta logo"
            className="h-10 w-10 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="font-bold tracking-wide text-[#7F1D1D] text-xs sm:text-sm leading-tight truncate">
              SANATAN HINDU SOCIETY OF SOUTHERN ALBERTA
            </p>
            <p className="text-[11px] sm:text-xs text-stone-500 truncate">
              Donation &amp; Financial Transparency Portal
            </p>
          </div>
        </div>
      </header>
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <Suspense
          fallback={
            <div className="w-full max-w-md rounded-2xl border border-amber-200/80 bg-white p-8 text-sm text-stone-500">
              Loading sign-in...
            </div>
          }
        >
          <LoginForm />
        </Suspense>
      </main>
    </div>
  );
}
