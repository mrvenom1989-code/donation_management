import Link from "next/link";
import { getInstitutionDetails } from "@/lib/institution";

export function PublicFooter() {
  const institution = getInstitutionDetails();

  return (
    <footer className="border-t border-amber-200/80 bg-white py-8 text-stone-600">
      <div className="mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs break-words">
        <div className="space-y-1">
          <p className="font-bold text-stone-900 text-sm">
            {institution.name}
          </p>
          <p>{institution.address}</p>
        </div>
        <div className="space-y-1 sm:text-right">
          <p>
            Email:{" "}
            <a
              href={`mailto:${institution.email}`}
              className="font-medium text-[#8B0000] hover:underline"
            >
              {institution.email}
            </a>
          </p>
          <p>
            Charitable Registration No.:{" "}
            <span className="font-semibold text-stone-900">
              {institution.registrationNumber}
            </span>{" "}
            &middot;{" "}
            <Link href="/privacy" className="text-[#8B0000] hover:underline">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
