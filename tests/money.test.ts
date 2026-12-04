import { describe, expect, it } from "vitest";
import {
  amountToIndianRupeesWords,
  formatInrFromPaise,
  paiseToInrDecimal,
  parseInrToPaise,
  sumInrAmountsToPaise,
} from "@/lib/utilities/money";

describe("INR fixed-precision money utilities", () => {
  it("parses and formats INR without floating-point drift", () => {
    expect(parseInrToPaise("0.10") + parseInrToPaise("0.20")).toBe(30);
    expect(paiseToInrDecimal(30)).toBe("0.30");
    expect(formatInrFromPaise(15000050)).toBe("₹1,50,000.50");
    expect(sumInrAmountsToPaise(["1000.00", "250.50", "49.50"])).toBe(130000);
  });

  it("rejects invalid monetary inputs", () => {
    expect(() => parseInrToPaise("10.123")).toThrow();
    expect(() => parseInrToPaise("-50")).toThrow();
    expect(() => parseInrToPaise("abc")).toThrow();
  });

  it("converts INR amounts to Indian numbering system words", () => {
    expect(amountToIndianRupeesWords("1001.00")).toBe(
      "One Thousand One Rupees Only"
    );
    expect(amountToIndianRupeesWords("150000.50")).toBe(
      "One Lakh Fifty Thousand Rupees and Fifty Paise Only"
    );
  });
});
