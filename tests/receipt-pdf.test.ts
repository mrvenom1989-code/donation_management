import { describe, expect, it } from "vitest";
import { generateReceiptPdf } from "@/modules/receipts/pdf";

describe("Server-side PDF receipt generator", () => {
  it("generates a valid PDF document for issued and duplicate receipts", async () => {
    const pdfBytes = await generateReceiptPdf({
      receiptNumber: 1001,
      issueDate: "2026-12-05",
      placeOfIssue: "Lethbridge, Alberta",
      donationDate: "2026-12-05",
      donorName: "Asha Patel",
      donorAddress: "123 Main St, Lethbridge, AB",
      amount: "250.00",
      paymentMethod: "cash",
      transactionReference: null,
      campaignName: "Temple Expansion Fund",
      paymentStatus: "verified",
      receiptStatus: "issued",
      isDuplicateCopy: true,
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe("%PDF-");
  });
});
