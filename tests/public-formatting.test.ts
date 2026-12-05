import { describe, expect, it } from "vitest";
import {
  computeCampaignProgressPercent,
  computeRemainingFormatted,
  formatPublicDollars,
} from "@/modules/public/formatting";

describe("Public campaign progress and CAD formatting", () => {
  it("computes integer percentage using cents without floating-point drift", () => {
    expect(computeCampaignProgressPercent("25000.00", "100000.00")).toBe(25);
    expect(computeCampaignProgressPercent("150000.00", "100000.00")).toBe(100);
    expect(computeCampaignProgressPercent("500.00", "0.00")).toBe(0);
  });

  it("computes remaining target amount safely without going negative", () => {
    expect(computeRemainingFormatted("25000.00", "100000.00")).toBe("$75,000.00");
    expect(computeRemainingFormatted("150000.00", "100000.00")).toBe("$0.00");
  });

  it("formats public dollar amounts in Canadian locale", () => {
    expect(formatPublicDollars("125000.50")).toBe("$125,000.50");
  });
});
