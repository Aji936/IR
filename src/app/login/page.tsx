"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardCheck, Eye, EyeOff, Lock, LogIn, User } from "lucide-react";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Username atau password salah");
        setLoading(false);
        return;
      }

      const role = data.user?.role;
      const target =
        nextPath && nextPath.startsWith("/")
          ? nextPath
          : role === "Admin"
            ? "/"
            : "/inspect";
      router.push(target);
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server. Periksa koneksi jaringan lokal.");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 px-4 py-8">
      <div className="w-full max-w-md rounded-3xl border border-slate-700/60 bg-white p-6 shadow-2xl sm:p-8">
        {/* Header Brand */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex items-center justify-center gap-3">
            <img
              src="/images/templates/company-logo-kepi.png"
              alt="Company Logo"
              className="h-10 object-contain"
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
              <ClipboardCheck className="h-6 w-6" />
            </div>
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            INSPECTION RECORD
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500">
            Injection Molding &amp; QA-QC Digital System
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Username
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username (admin / operator)"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pr-4 pl-10 text-sm font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pr-12 pl-10 text-sm font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                title={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {loading ? "Memverifikasi..." : "Masuk Aplikasi"}
          </button>
        </form>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
          <div className="mb-1 font-bold text-slate-700">Akun Default Sistem:</div>
          <div className="flex justify-between">
            <span>Admin (Full Access):</span>
            <code className="font-mono font-bold text-blue-700">admin / admin123</code>
          </div>
          <div className="mt-0.5 flex justify-between">
            <span>Operator (Input &amp; Report):</span>
            <code className="font-mono font-bold text-emerald-700">operator / user123</code>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-900 text-sm text-white">
          Memuat halaman login...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
