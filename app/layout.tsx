import type { Metadata } from "next";
import "./globals.css";
import { getPublicEnv } from "@/lib/env";

const env = getPublicEnv();
const siteName =
  env.NEXT_PUBLIC_INSTITUTION_NAME ||
  "SANATAN HINDU SOCIETY OF SOUTHERN ALBERTA";

export const metadata: Metadata = {
  title: siteName,
  description:
    "Single-institution donation management, receipting, and financial transparency platform.",
  icons: {
    icon: "/images/sanatan_nobgsmall.png",
    shortcut: "/images/sanatan_nobgsmall.png",
    apple: "/images/sanatan_nobgsmall.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
