import Link from "next/link";

interface PublicHeaderProps {
  institutionName: string;
}

export function PublicHeader({ institutionName }: PublicHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#D97706]/50 bg-[#7F1D1D] text-amber-50 shadow-md">
      <div className="h-1 w-full bg-gradient-to-r from-[#8B0000] via-[#EA580C] to-[#F59E0B]" />
      <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3.5 group">
          <div className="rounded-full bg-white p-1 shadow-sm ring-2 ring-[#F59E0B]/70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/sanatan_nobg.png"
              alt="Sanatan Hindu Society of Southern Alberta logo"
              className="h-11 w-11 object-contain"
            />
          </div>
          <div>
            <p className="font-bold tracking-wide text-white text-sm sm:text-base leading-tight">
              {institutionName}
            </p>
            <p className="text-xs text-amber-200/90">
              Donation &amp; Financial Transparency Portal
            </p>
          </div>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 text-sm"
        >
          <a
            href="#campaigns"
            className="rounded-md px-2.5 py-1.5 text-amber-100 hover:bg-white/10 hover:text-white font-medium transition-colors"
          >
            Campaigns
          </a>
          <a
            href="#leaderboard"
            className="rounded-md px-2.5 py-1.5 text-amber-100 hover:bg-white/10 hover:text-white font-medium transition-colors"
          >
            Leaderboard
          </a>
          <Link
            href="/donor"
            className="rounded-md px-3 py-1.5 text-amber-100 hover:bg-white/10 hover:text-white font-medium transition-colors"
          >
            Donor Portal
          </Link>
          <Link
            href="/admin"
            className="rounded-md px-3 py-1.5 text-amber-100 hover:bg-white/10 hover:text-white font-medium transition-colors"
          >
            Management
          </Link>
          <Link
            href="/login"
            className="rounded-md bg-gradient-to-r from-[#EA580C] to-[#D97706] px-4 py-1.5 text-white font-semibold shadow-sm ring-1 ring-amber-300/60 hover:brightness-110 transition-all"
          >
            Sign In
          </Link>
        </nav>
      </div>
    </header>
  );
}
