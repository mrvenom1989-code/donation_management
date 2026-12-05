import crypto from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

export const DONOR_SESSION_COOKIE = "shssa_donor_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): Uint8Array {
  const secret =
    process.env.DONOR_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "dev-only-donor-session-fallback-secret";
  return crypto.createHash("sha256").update(secret).digest();
}

export function hashDonorPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyDonorPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateNumericOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashOtpCode(email: string, otp: string): string {
  return crypto
    .createHash("sha256")
    .update(`${email.trim().toLowerCase()}:${otp.trim()}`)
    .digest("hex");
}

export interface DonorSessionPayload {
  donorId: string;
  email: string;
}

export async function createDonorSessionToken(
  payload: DonorSessionPayload
): Promise<string> {
  return new SignJWT({
    donorId: payload.donorId,
    email: payload.email,
    typ: "donor",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getSessionSecret());
}

export async function verifyDonorSessionToken(
  token: string
): Promise<DonorSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (
      payload.typ !== "donor" ||
      typeof payload.donorId !== "string" ||
      typeof payload.email !== "string"
    ) {
      return null;
    }
    return { donorId: payload.donorId, email: payload.email };
  } catch {
    return null;
  }
}

export async function getDonorSession(): Promise<DonorSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(DONOR_SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyDonorSessionToken(token);
}

export function getDonorCookieOptions(maxAge: number = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
