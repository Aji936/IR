import type { Metadata, Viewport } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Inspection Record Digital — Injection & QA-QC",
  description:
    "Sistem Digitalisasi Inspection Record Departemen Injection Molding & QA-QC dengan Master Part Template Dinamis, Auto-Judge, Print A4 Landscape, dan Export Excel.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        <Navbar />
        <main className="pb-20 md:pb-8">{children}</main>
      </body>
    </html>
  );
}
