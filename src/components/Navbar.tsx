"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Shield,
  User as UserIcon,
} from "lucide-react";

export interface NavbarUser {
  id: string;
  username: string;
  fullName: string;
  role: string;
}

interface NavbarProps {
  initialUser: NavbarUser | null;
}

export default function Navbar({ initialUser }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<NavbarUser | null>(initialUser);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  // Hide navigation bar completely on login page
  if (pathname === "/login") {
    return null;
  }

  const isAdmin = user?.role === "Admin";

  const navItems = [
    { href: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
    { href: "/inspect", label: "Input Inspeksi", shortLabel: "Input", icon: PlusCircle },
    { href: "/inspections", label: "Riwayat & Report", shortLabel: "Riwayat", icon: FileSpreadsheet },
    ...(isAdmin
      ? [{ href: "/admin/masters", label: "Master Data", shortLabel: "Master", icon: Database }]
      : []),
  ];

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/admin/masters") return pathname.startsWith("/admin");
    if (href === "/inspections") {
      return pathname === "/inspections" || pathname.startsWith("/inspections/") || pathname.startsWith("/folders/");
    }
    return pathname === href || pathname.startsWith(href + "/");
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-40 border-b border-slate-800 bg-slate-900 text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-inner">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-bold tracking-wide">INSPECTION RECORD</div>
              <div className="truncate text-[10px] text-slate-400">Injection &amp; QA-QC System</div>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right User Badge (Links to /profile for Signature/Stamp Upload) & Logout */}
          {user && (
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/profile"
                title="Profil & Upload Tanda Tangan / Stempel"
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs transition hover:border-blue-500 hover:bg-slate-700"
              >
                {isAdmin ? (
                  <Shield className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-emerald-400" />
                )}
                <span className="max-w-24 truncate font-semibold text-slate-100 sm:max-w-28">
                  {user.fullName}
                </span>
                <span
                  className={`hidden rounded px-1.5 py-0.5 text-[10px] font-bold sm:inline ${
                    isAdmin
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {user.role}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Keluar / Logout"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-red-600 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Bottom Tab Bar (Mobile-First) */}
      <nav className="no-print fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className={`grid ${isAdmin ? "grid-cols-4" : "grid-cols-3"}`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                  active ? "text-blue-600" : "text-slate-500"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : ""}`} />
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
