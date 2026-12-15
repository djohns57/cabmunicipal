import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Cabarrus Municipal Intelligence", template: "%s · Cabarrus Municipal Intelligence" },
  description: "Government activity monitoring for Harrisburg and Cabarrus County, North Carolina.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0b1220" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
