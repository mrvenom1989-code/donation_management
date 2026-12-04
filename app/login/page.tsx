import Link from "next/link";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <img
            src="/images/sanatan_nobgsmall.png"
            alt="Institution logo"
            className="h-10 w-10 object-contain"
          />
          <div>
            <h1 className="text-xl font-bold text-stone-900">Sign In</h1>
            <p className="text-xs text-stone-500">
              Donor, Management, and Auditor Access
            </p>
          </div>
        </div>

        <p className="text-sm text-stone-600">
          Supabase Auth integration is wired via{" "}
          <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">
            /auth/callback
          </code>
          . Configure <code className="text-xs">.env.local</code> with your
          Supabase project URL and anon key to enable sign-in and donor email
          verification.
        </p>

        <div className="pt-2 flex justify-between items-center text-sm">
          <Link href="/" className="text-amber-700 hover:underline font-medium">
            &larr; Back to Public Site
          </Link>
        </div>
      </div>
    </div>
  );
}
