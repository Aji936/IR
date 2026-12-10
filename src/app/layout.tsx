import React, { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import AndroidBackHandler from "@/components/AndroidBackHandler";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Inspection Record Digital — Injection & QA-QC",
  description:
    "Sistem Digitalisasi Inspection Record Departemen Injection Molding & QA-QC dengan Master Data Lengkap, RBAC Admin/User, Auto-Judge, Stempel Digital, Print A4 Portrait, dan Export Excel.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        <Suspense fallback={null}>
          <AndroidBackHandler />
        </Suspense>
        <Navbar
          initialUser={
            user
              ? {
                  id: user.id,
                  username: user.username,
                  fullName: user.fullName,
                  role: user.role,
                }
              : null
          }
        />
        <main className="pb-20 md:pb-8">{children}</main>
      </body>
    </html>
  );
}
