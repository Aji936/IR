"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

interface BackButtonProps {
  href?: string;
  label?: string;
  useHistory?: boolean;
  className?: string;
}

export default function BackButton({
  href = "/",
  label = "Back",
  useHistory = false,
  className = "",
}: BackButtonProps) {
  const router = useRouter();

  const baseClass = `inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 shadow-sm transition active:scale-[0.98] hover:border-slate-400 hover:bg-slate-50 sm:text-sm ${className}`;

  if (useHistory) {
    return (
      <button
        type="button"
        onClick={() => {
          if (typeof window !== "undefined" && window.history.length > 1) {
            router.back();
          } else {
            router.push(href);
          }
        }}
        className={baseClass}
      >
        <ArrowLeft className="h-4 w-4 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <Link href={href} className={baseClass}>
      <ArrowLeft className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </Link>
  );
}
