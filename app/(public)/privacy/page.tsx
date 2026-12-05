import Link from "next/link";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getInstitutionDetails } from "@/lib/institution";

export default function PrivacyPolicyPage() {
  const institution = getInstitutionDetails();

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF5]">
      <PublicHeader institutionName={institution.name} />

      <main className="flex-1 mx-auto max-w-4xl w-full px-4 py-10">
        <div className="rounded-2xl border border-amber-200/80 bg-white p-6 sm:p-10 shadow-sm space-y-6 text-sm text-stone-700 leading-relaxed">
          <div className="border-b border-amber-100 pb-4">
            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900">
              Privacy Policy
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              {institution.name} &middot; Charitable Registration No.:{" "}
              {institution.registrationNumber}
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">
              1. Information We Collect
            </h2>
            <p>
              When you register as a donor or make a contribution to{" "}
              {institution.name}, we collect your full name, email address,
              mobile phone number, and optional postal address in order to
              coordinate donations, maintain accurate financial records, and
              issue official donation receipts.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">
              2. Public Transparency &amp; Donor Privacy
            </h2>
            <p>
              We never publish donor email addresses, phone numbers, postal
              addresses, or internal donor IDs on public pages. Donors may
              request per-donation anonymity so their name is not displayed on
              public contributor leaderboards.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">
              3. Data Storage, Security &amp; Retention
            </h2>
            <p>
              Donation and receipt records are preserved in accordance with
              Canada Revenue Agency (CRA) record-keeping requirements for
              registered charities. Access to donor and financial records is
              strictly controlled by role-based permissions and audit logging.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-stone-900">
              4. Contact Us
            </h2>
            <p>
              For privacy questions or to update your donor profile, please
              contact us at{" "}
              <a
                href={`mailto:${institution.email}`}
                className="font-semibold text-[#8B0000] hover:underline"
              >
                {institution.email}
              </a>{" "}
              or by mail at {institution.address}.
            </p>
          </section>

          <div className="pt-4 border-t border-stone-100">
            <Link
              href="/"
              className="text-xs font-semibold text-[#8B0000] hover:underline"
            >
              &larr; Back to Home
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
