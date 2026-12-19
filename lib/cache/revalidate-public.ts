import { revalidatePath } from "next/cache";

export function revalidatePublicSite() {
  try {
    revalidatePath("/");
    revalidatePath("/events");
  } catch {
    // Ignore outside Next.js request context (e.g. unit tests)
  }
}

export function revalidatePublicEvents(slug?: string | null) {
  try {
    revalidatePath("/");
    revalidatePath("/events");
    if (slug) revalidatePath(`/events/${slug}`);
  } catch {
    // Ignore outside Next.js request context
  }
}
