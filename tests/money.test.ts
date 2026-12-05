import { describe, expect, it } from "vitest";
import {
  amountToCanadianDollarsWords,
  centsToDollarDecimal,
  formatCadFromCents,
  parseAmountToCents,
  sumAmountsToCents,
} from "@/lib/utilities/money";

describe("CAD ($) fixed-precision money utilities", () => {
  it("parses and formats dollars without floating-point drift", () => {
    expect(parseAmountToCents("0.10") + parseAmountToCents("0.20")).toBe(30);
    expect(centsToDollarDecimal(30)).toBe("0.30");
    expect(formatCadFromCents(15000050)).toBe("$150,000.50");
    expect(sumAmountsToCents(["1000.00", "250.50", "49.50"])).toBe(130000);
  });

  it("rejects invalid monetary inputs", () => {
    expect(() => parseAmountToCents("10.123")).toThrow();
    expect(() => parseAmountToCents("-50")).toThrow();
    expect(() => parseAmountToCents("abc")).toThrow();
  });

  it("converts dollar amounts to Canadian Dollars and Cents words", () => {
    expect(amountToCanadianDollarsWords("1001.00")).toBe(
      "One Thousand One Dollars Only"
    );
    expect(amountToCanadianDollarsWords("150000.50")).toBe(
      "One Hundred Fifty Thousand Dollars and Fifty Cents Only"
    );
  });
});
