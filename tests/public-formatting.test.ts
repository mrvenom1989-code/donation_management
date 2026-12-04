import { describe, expect, it } from "vitest";
import {
  computeCampaignProgressPercent,
  formatPublicInr,
} from "@/modules/public/formatting";

describe("Public campaign progress and INR formatting", () => {
  it("computes integer percentage using paise without floating-point drift", () => {
    expect(computeCampaignProgressPercent("25000.00", "100000.00")).toBe(25);
    expect(computeCampaignProgressPercent("150000.00", "100000.00")).toBe(100);
    expect(computeCampaignProgressPercent("500.00", "0.00")).toBe(0);
  });

  it("formats public INR amounts in Indian locale", () => {
    expect(formatPublicInr("125000.50")).toBe("₹1,25,000.50");
  });
});
