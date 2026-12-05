import { describe, expect, it } from "vitest";
import {
  createDonorSessionToken,
  generateNumericOtp,
  hashDonorPassword,
  hashOtpCode,
  verifyDonorPassword,
  verifyDonorSessionToken,
} from "@/lib/auth/donor-session";

describe("Custom donor OTP, password, and session tokens", () => {
  it("hashes and verifies scrypt passwords", () => {
    const hash = hashDonorPassword("SecurePass123!");
    expect(verifyDonorPassword("SecurePass123!", hash)).toBe(true);
    expect(verifyDonorPassword("WrongPass", hash)).toBe(false);
  });

  it("generates 6-digit OTPs and deterministic email-bound hashes", () => {
    const otp = generateNumericOtp();
    expect(otp).toMatch(/^\d{6}$/);
    expect(hashOtpCode("Donor@Example.com", otp)).toBe(
      hashOtpCode("donor@example.com ", otp)
    );
  });

  it("signs and verifies donor JWT session tokens", async () => {
    const token = await createDonorSessionToken({
      donorId: "donor-uuid-1",
      email: "donor@example.com",
    });
    const decoded = await verifyDonorSessionToken(token);
    expect(decoded).toEqual({
      donorId: "donor-uuid-1",
      email: "donor@example.com",
    });
    expect(await verifyDonorSessionToken("invalid.token.here")).toBeNull();
  });
});
