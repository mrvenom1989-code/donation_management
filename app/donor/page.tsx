import Link from "next/link";

export default function DonorPortalPage() {
  return (
    <div className="min-h-screen bg-stone-50 p-6">
      <div className="mx-auto max-w-4xl rounded-2xl border border-stone-200 bg-white p-8 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-stone-900">Donor Portal</h1>
          <Link href="/" className="text-sm text-amber-700 hover:underline">
            Public Site
          </Link>
        </div>
        <p className="text-sm text-stone-600">
          Protected route for authenticated donors to submit donation requests,
          view their own donation history (including anonymous donations), and
          download their receipts.
        </p>
      </div>
    </div>
  );
}
