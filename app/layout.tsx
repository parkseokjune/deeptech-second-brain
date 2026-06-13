import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Deep Tech Second Brain",
  description: "Local-first AI knowledge management for scientific literature",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
