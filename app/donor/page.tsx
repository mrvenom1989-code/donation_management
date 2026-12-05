import { Suspense } from "react";
import { DonorPortalClient } from "@/components/donor/DonorPortalClient";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getInstitutionDetails } from "@/lib/institution";

export default function DonorPortalPage() {
  const institution = getInstitutionDetails();

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF5]">
      <PublicHeader institutionName={institution.name} />

      <main className="flex-1 mx-auto max-w-5xl w-full p-4 sm:p-6">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-amber-200/80 bg-white p-8 text-sm text-stone-500">
              Loading Donor Portal...
            </div>
          }
        >
          <DonorPortalClient />
        </Suspense>
      </main>

      <PublicFooter />
    </div>
  );
}
