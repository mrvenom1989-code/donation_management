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

/**
 * Converts a YYYY-MM-DD calendar date in Mountain Time (DST-aware) to a UTC ISO boundary.
 */
function getTimeZoneOffsetMs(dateUtc: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(dateUtc);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") === 24 ? 0 : get("hour"),
    get("minute"),
    get("second")
  );
  return asUtc - dateUtc.getTime();
}

export function mountainDateStartToUtcIso(
  ymd: string,
  timeZone: string = DEFAULT_DISPLAY_TIMEZONE
): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const approxUtc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 0, 0, 0));
  const offset = getTimeZoneOffsetMs(approxUtc, timeZone);
  return new Date(approxUtc.getTime() - offset).toISOString();
}

export function mountainDateEndToUtcIso(
  ymd: string,
  timeZone: string = DEFAULT_DISPLAY_TIMEZONE
): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const approxUtc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, 23, 59, 59, 999));
  const offset = getTimeZoneOffsetMs(approxUtc, timeZone);
  return new Date(approxUtc.getTime() - offset).toISOString();
}
