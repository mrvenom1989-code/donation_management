export interface StructuredAddressInput {
  address_line1: string;
  address_line2?: string | null;
  city: string;
  province: string;
  postal_code: string;
}

export function formatFullName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.trim();
}

export function formatPostalAddress(addr: StructuredAddressInput): string {
  const street = [addr.address_line1.trim(), addr.address_line2?.trim() || ""]
    .filter(Boolean)
    .join(", ");
  const cityProv = [addr.city.trim(), addr.province.trim()]
    .filter(Boolean)
    .join(", ");
  const base = [street, cityProv].filter(Boolean).join(", ");
  const postal = addr.postal_code.trim().toUpperCase();
  return postal ? `${base} ${postal}`.trim() : base;
}

export function splitFullNameFallback(fullName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const cleaned = (fullName ?? "").trim();
  if (!cleaned) return { firstName: "", lastName: "" };
  const idx = cleaned.indexOf(" ");
  if (idx === -1) return { firstName: cleaned, lastName: "" };
  return {
    firstName: cleaned.slice(0, idx).trim(),
    lastName: cleaned.slice(idx + 1).trim(),
  };
}
