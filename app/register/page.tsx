"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DonorRegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"request" | "verify">("request");
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [postalAddress, setPostalAddress] = useState("");

  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);

    const res = await fetch("/api/donor/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        full_name: fullName.trim() || undefined,
        mobile_number: mobileNumber.trim() || undefined,
        postal_address: postalAddress.trim() || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setLoading(false);

    if (!res.ok) {
      setError(json.error || "Failed to send OTP.");
      return;
    }

    setInfo(json.message || "OTP sent to your email.");
    setStep("verify");
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/donor/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        password,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setLoading(false);

    if (!res.ok) {
      setError(json.error || "OTP verification failed.");
      return;
    }

    router.push("/donor");
    router.refresh();
  }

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
              Donor Verification via Gmail OTP
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-amber-200/80 bg-white p-6 sm:p-8 shadow-sm space-y-5">
          <div>
            <h1 className="text-xl font-bold text-stone-900">
              {step === "request"
                ? "Donor Registration & OTP Verification"
                : "Enter OTP & Set Password"}
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              {step === "request"
                ? "We will send a 6-digit verification code to your email. If you have donated before, your profile and receipts will link automatically."
                : `Enter the 6-digit code sent to ${email} and choose your password.`}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              {error}
            </div>
          )}
          {info && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              {info}
            </div>
          )}

          {step === "request" ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Full Name (required for new donors)
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Mobile Number (required for new donors)
                </label>
                <input
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="+1 403-555-0199"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Postal Address (required for official receipts)
                </label>
                <input
                  value={postalAddress}
                  onChange={(e) => setPostalAddress(e.target.value)}
                  placeholder="Street, City, AB, Postal Code"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50"
              >
                {loading ? "Sending OTP..." : "Send Verification Code (OTP)"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  6-Digit Verification Code (OTP) *
                </label>
                <input
                  required
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm tracking-widest font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Create Password (min 8 chars) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#C2410C] disabled:opacity-50"
              >
                {loading ? "Verifying..." : "Verify OTP & Sign In"}
              </button>

              <button
                type="button"
                onClick={() => setStep("request")}
                className="w-full text-xs font-medium text-stone-600 hover:underline"
              >
                &larr; Change email or resend OTP
              </button>
            </form>
          )}

          <div className="pt-2 flex justify-between items-center text-xs border-t border-stone-100">
            <Link
              href="/login?mode=donor&redirectTo=/donor"
              className="text-[#8B0000] hover:underline font-medium"
            >
              Already have a password? Sign In
            </Link>
            <Link href="/" className="text-stone-600 hover:underline">
              Public Site
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
