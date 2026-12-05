import { redirect } from "next/navigation";

export default function LegacyAdminReceiptsRedirect() {
  redirect("/admin/donations");
}
