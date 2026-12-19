import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getInstitutionDetails } from "@/lib/institution";
import {
  amountToCanadianDollarsWords,
  formatCadFromCents,
  parseAmountToCents,
} from "@/lib/utilities/money";

export interface ReceiptSignatoryInput {
  name?: string | null;
  title?: string | null;
  imageBytes?: Uint8Array | null;
  mimeType?: "image/png" | "image/jpeg" | null;
}

export interface ReceiptPdfInput {
  receiptNumber: number;
  issueDate: string;
  placeOfIssue: string | null;
  donationDate: string;
  donorName: string;
  donorAddress: string | null;
  amount: string;
  advantageAmount?: string;
  paymentMethod: string;
  transactionReference: string | null;
  campaignName: string | null;
  paymentStatus: string;
  receiptStatus: "issued" | "cancelled";
  isDuplicateCopy?: boolean;
  secretarySignatory?: ReceiptSignatoryInput;
  treasurerSignatory?: ReceiptSignatoryInput;
}

export async function generateReceiptPdf(
  input: ReceiptPdfInput
): Promise<Uint8Array> {
  const institution = getInstitutionDetails();
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]); // US Letter
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const navy = rgb(0.118, 0.161, 0.231); // #1E293B
  const crimson = rgb(0.725, 0.11, 0.11); // #B91C1C
  const saffron = rgb(0.918, 0.345, 0.047); // #EA580C
  const darkText = rgb(0.15, 0.13, 0.12);
  const mutedText = rgb(0.38, 0.36, 0.34);
  const borderGray = rgb(0.78, 0.76, 0.73);
  const headerFill = rgb(0.96, 0.94, 0.91);
  const subtleTint = rgb(0.985, 0.975, 0.96);

  const margin = 42;
  const contentWidth = width - margin * 2;

  // 1. Top Header: New Logo (left) + Institution Info (centered/right)
  try {
    const logoPath = path.join(
      process.cwd(),
      "public",
      "images",
      "sanatan_nobg.png"
    );
    const logoBytes = await fs.readFile(logoPath);
    const logoImage = await pdfDoc.embedPng(logoBytes);
    page.drawImage(logoImage, {
      x: margin + 6,
      y: height - 118,
      width: 78,
      height: 78,
    });
  } catch {
    // Logo optional if missing in test environment
  }

  const drawCenteredHeader = (
    text: string,
    y: number,
    size: number,
    font: typeof fontBold,
    color: ReturnType<typeof rgb>
  ) => {
    const textWidth = font.widthOfTextAtSize(text, size);
    const x = (width - textWidth) / 2;
    page.drawText(text, { x, y, size, font, color });
  };

  drawCenteredHeader("SANATAN HINDU SOCIETY", height - 58, 15, fontBold, navy);
  drawCenteredHeader("OF SOUTHERN ALBERTA", height - 76, 15, fontBold, crimson);
  drawCenteredHeader(institution.address, height - 92, 9.5, fontRegular, mutedText);
  drawCenteredHeader(
    `Email: ${institution.email}`,
    height - 105,
    9.5,
    fontRegular,
    mutedText
  );
  drawCenteredHeader(
    `Charitable Registration No.: ${institution.registrationNumber}`,
    height - 118,
    9.5,
    fontBold,
    mutedText
  );

  // Orange-saffron divider bar
  page.drawRectangle({
    x: margin,
    y: height - 134,
    width: contentWidth,
    height: 3.5,
    color: saffron,
  });

  // 2. CRA Official Receipt Title
  const titleText = "OFFICIAL DONATION RECEIPT FOR INCOME TAX PURPOSES";
  const titleWidth = fontBold.widthOfTextAtSize(titleText, 12.5);
  page.drawText(titleText, {
    x: (width - titleWidth) / 2,
    y: height - 154,
    size: 12.5,
    font: fontBold,
    color: navy,
  });

  if (input.isDuplicateCopy) {
    const dupText = "DUPLICATE COPY";
    const dupW = fontBold.widthOfTextAtSize(dupText, 9.5);
    page.drawText(dupText, {
      x: width - margin - dupW,
      y: height - 167,
      size: 9.5,
      font: fontBold,
      color: saffron,
    });
  }

  if (input.receiptStatus === "cancelled") {
    page.drawText("CANCELLED", {
      x: margin,
      y: height - 167,
      size: 10,
      font: fontBold,
      color: crimson,
    });
  }

  // 3. 2x2 Receipt Metadata Table
  const metaTop = height - 172;
  const metaRowH = 23;
  const metaHalfW = contentWidth / 2;
  const place =
    input.placeOfIssue ||
    process.env.INSTITUTION_PLACE_OF_ISSUE ||
    "Lethbridge, Alberta";

  page.drawRectangle({
    x: margin,
    y: metaTop - metaRowH * 2,
    width: contentWidth,
    height: metaRowH * 2,
    color: subtleTint,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawLine({
    start: { x: margin, y: metaTop - metaRowH },
    end: { x: margin + contentWidth, y: metaTop - metaRowH },
    thickness: 0.6,
    color: borderGray,
  });
  page.drawLine({
    start: { x: margin + metaHalfW, y: metaTop },
    end: { x: margin + metaHalfW, y: metaTop - metaRowH * 2 },
    thickness: 0.6,
    color: borderGray,
  });

  page.drawText("Receipt No.:", {
    x: margin + 8,
    y: metaTop - 15,
    size: 9.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(String(input.receiptNumber), {
    x: margin + 80,
    y: metaTop - 15,
    size: 10,
    font: fontBold,
    color: crimson,
  });

  page.drawText("Receipt issued at:", {
    x: margin + metaHalfW + 8,
    y: metaTop - 15,
    size: 9.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(place, {
    x: margin + metaHalfW + 104,
    y: metaTop - 15,
    size: 9.5,
    font: fontRegular,
    color: darkText,
  });

  page.drawText("Date gift received:", {
    x: margin + 8,
    y: metaTop - metaRowH - 15,
    size: 9.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(input.donationDate, {
    x: margin + 105,
    y: metaTop - metaRowH - 15,
    size: 9.5,
    font: fontRegular,
    color: darkText,
  });

  page.drawText("Date receipt issued:", {
    x: margin + metaHalfW + 8,
    y: metaTop - metaRowH - 15,
    size: 9.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(input.issueDate, {
    x: margin + metaHalfW + 112,
    y: metaTop - metaRowH - 15,
    size: 9.5,
    font: fontRegular,
    color: darkText,
  });

  // 4. DONOR INFORMATION Box
  const donorTop = metaTop - metaRowH * 2 - 12;
  const donorHeaderH = 22;
  const donorBodyH = 50;

  page.drawRectangle({
    x: margin,
    y: donorTop - donorHeaderH,
    width: contentWidth,
    height: donorHeaderH,
    color: headerFill,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawText("DONOR INFORMATION", {
    x: margin + 8,
    y: donorTop - 15,
    size: 9.5,
    font: fontBold,
    color: navy,
  });
  page.drawRectangle({
    x: margin,
    y: donorTop - donorHeaderH - donorBodyH,
    width: contentWidth,
    height: donorBodyH,
    borderColor: borderGray,
    borderWidth: 0.8,
  });

  page.drawText("Full name:", {
    x: margin + 8,
    y: donorTop - donorHeaderH - 17,
    size: 9.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(input.donorName, {
    x: margin + 72,
    y: donorTop - donorHeaderH - 17,
    size: 10,
    font: fontRegular,
    color: darkText,
  });

  page.drawText("Address:", {
    x: margin + 8,
    y: donorTop - donorHeaderH - 36,
    size: 9.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(input.donorAddress || "Not provided", {
    x: margin + 72,
    y: donorTop - donorHeaderH - 36,
    size: 9.5,
    font: fontRegular,
    color: input.donorAddress ? darkText : mutedText,
    maxWidth: contentWidth - 84,
  });

  // 5. Donation Details Table (with Advantage & Eligible Amount)
  const detailsTop = donorTop - donorHeaderH - donorBodyH - 12;
  const detailsHeaderH = 22;
  const detailsRowH = 23;

  const giftCents = parseAmountToCents(input.amount);
  const advantageCents = input.advantageAmount
    ? parseAmountToCents(input.advantageAmount)
    : 0;
  const eligibleCents = Math.max(0, giftCents - advantageCents);

  const amountFormatted = formatCadFromCents(giftCents);
  const advantageFormatted = formatCadFromCents(advantageCents);
  const eligibleFormatted = formatCadFromCents(eligibleCents);
  const amountWords = amountToCanadianDollarsWords(
    (eligibleCents / 100).toFixed(2)
  );

  const detailRows: Array<[string, string, string?]> = [
    ["Amount of gift", amountFormatted, "CAD"],
    [
      "Advantage received by donor",
      advantageFormatted,
      advantageCents === 0 ? "(No advantage received)" : undefined,
    ],
    ["Eligible amount of gift", eligibleFormatted, "CAD"],
    ["Amount in words", amountWords],
    [
      "Payment method",
      input.paymentMethod.replace("_", " ").toUpperCase(),
      input.transactionReference ? `Ref: ${input.transactionReference}` : undefined,
    ],
    ["Description / purpose", input.campaignName || "General Donation"],
    ["Payment status", input.paymentStatus.toUpperCase()],
  ];

  page.drawRectangle({
    x: margin,
    y: detailsTop - detailsHeaderH,
    width: contentWidth,
    height: detailsHeaderH,
    color: headerFill,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawText("Donation Details", {
    x: margin + 8,
    y: detailsTop - 15,
    size: 9.5,
    font: fontBold,
    color: navy,
  });

  const col1W = 165;
  const col2W = 240;

  detailRows.forEach(([label, val, note], idx) => {
    const rowY = detailsTop - detailsHeaderH - detailsRowH * (idx + 1);
    page.drawRectangle({
      x: margin,
      y: rowY,
      width: contentWidth,
      height: detailsRowH,
      borderColor: borderGray,
      borderWidth: 0.6,
    });
    page.drawLine({
      start: { x: margin + col1W, y: rowY + detailsRowH },
      end: { x: margin + col1W, y: rowY },
      thickness: 0.5,
      color: borderGray,
    });
    page.drawLine({
      start: { x: margin + col1W + col2W, y: rowY + detailsRowH },
      end: { x: margin + col1W + col2W, y: rowY },
      thickness: 0.5,
      color: borderGray,
    });

    page.drawText(label, {
      x: margin + 8,
      y: rowY + 8,
      size: 9,
      font: fontBold,
      color: darkText,
    });
    page.drawText(val, {
      x: margin + col1W + 8,
      y: rowY + 8,
      size: 9,
      font: idx === 0 || idx === 2 ? fontBold : fontRegular,
      color: darkText,
      maxWidth: col2W - 14,
    });
    if (note) {
      page.drawText(note, {
        x: margin + col1W + col2W + 8,
        y: rowY + 8,
        size: 8.5,
        font: fontRegular,
        color: mutedText,
        maxWidth: contentWidth - col1W - col2W - 14,
      });
    }
  });

  // 6. Authorized Signature & CRA Information Box
  const sigTop =
    detailsTop - detailsHeaderH - detailsRowH * detailRows.length - 12;
  const sigH = 92;
  page.drawRectangle({
    x: margin,
    y: sigTop - sigH,
    width: contentWidth,
    height: sigH,
    borderColor: borderGray,
    borderWidth: 0.8,
  });

  const drawSignatoryColumn = async (
    colX: number,
    heading: string,
    sig: ReceiptSignatoryInput | undefined,
    fallbackTitle: string
  ) => {
    page.drawText(heading, {
      x: colX,
      y: sigTop - 15,
      size: 8.5,
      font: fontBold,
      color: darkText,
    });

    if (sig?.imageBytes && sig.imageBytes.byteLength > 0) {
      try {
        const sigImg =
          sig.mimeType === "image/jpeg"
            ? await pdfDoc.embedJpg(sig.imageBytes)
            : await pdfDoc.embedPng(sig.imageBytes);
        const dims = sigImg.scaleToFit(145, 38);
        page.drawImage(sigImg, {
          x: colX + Math.max(0, (155 - dims.width) / 2),
          y: sigTop - 60,
          width: dims.width,
          height: dims.height,
        });
      } catch {
        // Fallback to signature line if image fails to decode
      }
    }

    page.drawLine({
      start: { x: colX, y: sigTop - 63 },
      end: { x: colX + 155, y: sigTop - 63 },
      thickness: 0.7,
      color: mutedText,
    });

    const sigName = sig?.name ?? "";
    const sigTitle = sig?.title || fallbackTitle;
    const sigLabel = [sigName, sigTitle].filter(Boolean).join(" — ");
    page.drawText(sigLabel, {
      x: colX,
      y: sigTop - 77,
      size: 8,
      font: fontRegular,
      color: darkText,
      maxWidth: 160,
    });
  };

  await drawSignatoryColumn(
    margin + 10,
    "Authorized signature (President):",
    input.secretarySignatory,
    "President"
  );
  await drawSignatoryColumn(
    margin + 185,
    "Authorized signature (Treasurer):",
    input.treasurerSignatory,
    "Treasurer"
  );

  page.drawText("CRA INFORMATION", {
    x: margin + 370,
    y: sigTop - 16,
    size: 9,
    font: fontBold,
    color: navy,
  });
  page.drawText("Canada Revenue Agency", {
    x: margin + 370,
    y: sigTop - 30,
    size: 8.5,
    font: fontRegular,
    color: mutedText,
  });
  page.drawText("canada.ca/charities-giving", {
    x: margin + 370,
    y: sigTop - 42,
    size: 8.5,
    font: fontRegular,
    color: mutedText,
  });

  // 7. Bottom CRA Regulatory Footer Box
  const footTop = sigTop - sigH - 12;
  const footH = 54;
  page.drawRectangle({
    x: margin,
    y: footTop - footH,
    width: contentWidth,
    height: footH,
    color: subtleTint,
    borderColor: borderGray,
    borderWidth: 0.8,
  });
  page.drawText(
    "This receipt is issued by Sanatan Hindu Society of Southern Alberta, a registered charity.",
    {
      x: margin + 8,
      y: footTop - 15,
      size: 8.2,
      font: fontBold,
      color: mutedText,
    }
  );
  page.drawText(
    "The receipt is valid only for the eligible amount of the gift shown above.",
    {
      x: margin + 8,
      y: footTop - 29,
      size: 8,
      font: fontRegular,
      color: mutedText,
      maxWidth: contentWidth - 16,
    }
  );
  page.drawText(
    "Donors should retain this receipt for their records.",
    {
      x: margin + 8,
      y: footTop - 42,
      size: 8,
      font: fontRegular,
      color: mutedText,
      maxWidth: contentWidth - 16,
    }
  );

  // 8. Thank You Footer with Namaste image icons
  const thankText = "Thank you for your generous donation";
  const thankSize = 11.5;
  const thankW = fontBold.widthOfTextAtSize(thankText, thankSize);
  const thankY = footTop - footH - 26;
  const thankX = (width - thankW) / 2;

  try {
    const namastePath = path.join(
      process.cwd(),
      "public",
      "images",
      "namaste.png"
    );
    const namasteBytes = await fs.readFile(namastePath);
    const namasteImg = await pdfDoc.embedPng(namasteBytes);
    const iconH = 17;
    const iconW = (namasteImg.width / namasteImg.height) * iconH;
    const iconY = thankY - 3;

    page.drawImage(namasteImg, {
      x: thankX - iconW - 6,
      y: iconY,
      width: iconW,
      height: iconH,
    });
    page.drawImage(namasteImg, {
      x: thankX + thankW + 6,
      y: iconY,
      width: iconW,
      height: iconH,
    });
  } catch {
    // Optional if missing in isolated test environments
  }

  page.drawText(thankText, {
    x: thankX,
    y: thankY,
    size: thankSize,
    font: fontBold,
    color: crimson,
  });

  return pdfDoc.save();
}
