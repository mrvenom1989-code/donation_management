import nodemailer from "nodemailer";

export function isGmailConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export interface SendReceiptEmailResult {
  accepted: string[];
  rejected: string[];
  messageId: string;
  response: string;
}

export async function sendReceiptEmailViaGmail(options: {
  to: string;
  donorName: string;
  receiptNumber: number;
  amountFormatted: string;
  paymentStatus: string;
  institutionName: string;
  pdfBytes: Uint8Array;
  isDuplicate: boolean;
}): Promise<SendReceiptEmailResult> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error(
      "Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local."
    );
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  const duplicateNote = options.isDuplicate ? " (DUPLICATE COPY)" : "";
  const pendingNotice =
    options.paymentStatus !== "verified"
      ? `\n\nNote: This donation is currently marked as "${options.paymentStatus.toUpperCase()}" and is pending final payment verification.`
      : "";

  const info = await transporter.sendMail({
    from: `"${options.institutionName}" <${user}>`,
    to: options.to,
    subject: `Donation Receipt #${options.receiptNumber}${duplicateNote} — ${options.institutionName}`,
    text: `Namaste ${options.donorName},\n\nThank you for your contribution of ${options.amountFormatted} to ${options.institutionName}.\nPlease find your official donation receipt #${options.receiptNumber}${duplicateNote} attached as a PDF.${pendingNotice}\n\nWarm regards,\n${options.institutionName}`,
    attachments: [
      {
        filename: `Receipt-${options.receiptNumber}${options.isDuplicate ? "-DUPLICATE" : ""}.pdf`,
        content: Buffer.from(options.pdfBytes),
        contentType: "application/pdf",
      },
    ],
  });

  return {
    accepted: info.accepted.map(String),
    rejected: info.rejected.map(String),
    messageId: info.messageId,
    response: info.response,
  };
}

export async function sendDonorOtpEmailViaGmail(options: {
  to: string;
  fullName: string;
  otp: string;
  institutionName: string;
}): Promise<void> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error(
      "Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD."
    );
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"${options.institutionName}" <${user}>`,
    to: options.to,
    subject: `Your Verification Code: ${options.otp} — ${options.institutionName}`,
    text: `Namaste ${options.fullName},\n\nYour one-time verification code for the ${options.institutionName} Donor Portal is:\n\n  ${options.otp}\n\nThis code expires in 15 minutes. If you did not request this code, please ignore this email.\n\nWarm regards,\n${options.institutionName}`,
  });
}
