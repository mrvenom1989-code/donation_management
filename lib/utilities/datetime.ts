export const DEFAULT_DISPLAY_TIMEZONE = "America/Edmonton";

export function formatDateTimeMountain(
  isoUtc: string | Date,
  timeZone: string = DEFAULT_DISPLAY_TIMEZONE
): string {
  const date = typeof isoUtc === "string" ? new Date(isoUtc) : isoUtc;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatDateMountain(
  isoDateOrUtc: string | Date,
  timeZone: string = DEFAULT_DISPLAY_TIMEZONE
): string {
  const date =
    typeof isoDateOrUtc === "string" ? new Date(isoDateOrUtc) : isoDateOrUtc;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(date);
}
