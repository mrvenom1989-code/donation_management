import { describe, expect, it } from "vitest";
import {
  assertPaymentStatusTransition,
  buildPublicLeaderboard,
  summarizeDonations,
} from "@/modules/donations/rules";
import {
  validateCancellationRequestSubmission,
  validateDirectReceiptCancellation,
} from "@/modules/receipts/rules";

describe("Donation financial & visibility rules", () => {
  it("excludes pending, failed, reversed, and soft-deleted donations from verified totals while including verified anonymous ones", () => {
    const summary = summarizeDonations([
      { amount: "1000.00", payment_status: "verified", is_deleted: false },
      { amount: "500.00", payment_status: "verified", is_deleted: false },
      { amount: "2000.00", payment_status: "pending", is_deleted: false },
      { amount: "300.00", payment_status: "failed", is_deleted: false },
      { amount: "400.00", payment_status: "reversed", is_deleted: false },
      { amount: "9999.00", payment_status: "verified", is_deleted: true },
    ]);

    expect(summary.verifiedCount).toBe(2);
    expect(summary.verifiedTotalPaise).toBe(150000);
    expect(summary.verifiedTotalFormatted).toBe("₹1,500.00");
    expect(summary.pendingCount).toBe(1);
    expect(summary.pendingTotalPaise).toBe(200000);
  });

  it("builds public leaderboard using only non-anonymous verified donations", () => {
    const names = new Map([
      ["d1", "Asha Patel"],
      ["d2", "Rohan Mehta"],
    ]);

    const leaderboard = buildPublicLeaderboard(
      [
        {
          donor_id: "d1",
          amount: "5000.00",
          payment_status: "verified",
          is_anonymous: false,
          is_deleted: false,
        },
        {
          donor_id: "d1",
          amount: "10000.00",
          payment_status: "verified",
          is_anonymous: true, // Must NOT inflate Asha's identifiable ranking
          is_deleted: false,
        },
        {
          donor_id: "d2",
          amount: "7000.00",
          payment_status: "verified",
          is_anonymous: false,
          is_deleted: false,
        },
        {
          donor_id: "d2",
          amount: "5000.00",
          payment_status: "pending",
          is_anonymous: false,
          is_deleted: false,
        },
      ],
      names
    );

    expect(leaderboard).toHaveLength(2);
    expect(leaderboard[0]?.displayName).toBe("Rohan Mehta");
    expect(leaderboard[0]?.totalPaise).toBe(700000);
    expect(leaderboard[1]?.displayName).toBe("Asha Patel");
    expect(leaderboard[1]?.totalPaise).toBe(500000);
  });

  it("requires reasons for failed/reversed status transitions", () => {
    expect(() =>
      assertPaymentStatusTransition("pending", "verified")
    ).not.toThrow();
    expect(() =>
      assertPaymentStatusTransition("verified", "reversed", "")
    ).toThrow(/reason is required/);
    expect(() =>
      assertPaymentStatusTransition("verified", "reversed", "Cheque bounced")
    ).not.toThrow();
    expect(() =>
      assertPaymentStatusTransition("reversed", "verified")
    ).toThrow(/Invalid payment status transition/);
  });
});

describe("Receipt cancellation & reversal prompt rules", () => {
  it("blocks Donation Manager from direct receipt cancellation", () => {
    expect(() =>
      validateDirectReceiptCancellation("donation_manager", {
        alsoReverseDonation: false,
        cancellationReason: "Typo",
      })
    ).toThrow(/Forbidden/);
  });

  it("requires reversalReason when alsoReverseDonation is true", () => {
    expect(() =>
      validateDirectReceiptCancellation("administrator", {
        alsoReverseDonation: true,
        cancellationReason: "Duplicate entry",
        reversalReason: "",
      })
    ).toThrow(/reversal reason is required/i);

    expect(() =>
      validateDirectReceiptCancellation("super_admin", {
        alsoReverseDonation: true,
        cancellationReason: "Duplicate entry",
        reversalReason: "Cheque dishonoured",
      })
    ).not.toThrow();
  });

  it("allows Donation Manager to submit cancellation request with mandatory reason", () => {
    expect(() =>
      validateCancellationRequestSubmission(
        "donation_manager",
        "Wrong donor selected",
        false
      )
    ).not.toThrow();
  });
});
