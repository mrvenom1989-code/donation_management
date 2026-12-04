import Link from "next/link";

interface PublicHeaderProps {
  institutionName: string;
}

export function PublicHeader({ institutionName }: PublicHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/sanatan_nobgsmall.png"
            alt="Institution logo"
            className="h-10 w-10 object-contain"
          />
          <div>
            <p className="font-semibold text-stone-900 leading-tight">
              {institutionName}
            </p>
            <p className="text-xs text-stone-500">
              Donation &amp; Financial Transparency Portal
            </p>
          </div>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex flex-wrap items-center gap-2 sm:gap-3 text-sm"
        >
          <a
            href="#campaigns"
            className="rounded-md px-2.5 py-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900 font-medium"
          >
            Campaigns
          </a>
          <a
            href="#leaderboard"
            className="rounded-md px-2.5 py-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900 font-medium"
          >
            Leaderboard
          </a>
          <Link
            href="/donor"
            className="rounded-md px-3 py-1.5 text-stone-700 hover:bg-stone-100 font-medium"
          >
            Donor Portal
          </Link>
          <Link
            href="/admin"
            className="rounded-md px-3 py-1.5 text-stone-700 hover:bg-stone-100 font-medium"
          >
            Management
          </Link>
          <Link
            href="/login"
            className="rounded-md bg-amber-700 px-4 py-1.5 text-white font-medium hover:bg-amber-800 transition-colors"
          >
            Sign In
          </Link>
        </nav>
      </div>
    </header>
  );
}
