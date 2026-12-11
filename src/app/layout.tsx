import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "Chihozhwa Group",
    template: "%s | Chihozhwa Group",
  },
  description: "Mobile, broadband and help from Chihozhwa Group.",
};

export const viewport: Viewport = {
  themeColor: "#465fff",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <body className={`relative isolate ${outfit.className}`}>{children}</body>
    </html>
  );
}
