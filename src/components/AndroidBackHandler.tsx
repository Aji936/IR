"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Integrates Android hardware / gesture Back button via @capacitor/app.
 * Prevents the Android WebView from exiting immediately on sub-pages,
 * stepping back cleanly through app navigation history instead.
 */
export default function AndroidBackHandler() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    let removeListener: (() => Promise<void> | void) | null = null;
    let active = true;

    async function bindCapacitorBack() {
      try {
        const [{ Capacitor }, { App }] = await Promise.all([
          import("@capacitor/core"),
          import("@capacitor/app"),
        ]);

        if (!active || !Capacitor.isNativePlatform()) return;

        const handle = await App.addListener("backButton", ({ canGoBack }) => {
          // On root Dashboard or Login page, allow exiting the app cleanly
          if (pathname === "/" || pathname === "/login") {
            App.exitApp();
            return;
          }

          // Prefer native WebView / Next.js history back when available
          if (canGoBack || window.history.length > 1) {
            window.history.back();
            return;
          }

          // Deterministic fallback parent route if opened directly with empty stack
          const partId = searchParams.get("partId");
          if (pathname === "/inspect" && partId) {
            router.push(`/folders/${partId}`);
          } else if (pathname.startsWith("/folders/")) {
            router.push("/inspections");
          } else if (pathname.startsWith("/inspections/") && pathname.endsWith("/edit")) {
            router.push(pathname.replace(/\/edit$/, ""));
          } else if (pathname.startsWith("/inspections/")) {
            router.push("/inspections");
          } else if (pathname.startsWith("/admin/parts/")) {
            router.push("/admin/masters");
          } else {
            router.push("/");
          }
        });

        removeListener = () => handle.remove();
      } catch {
        // Running inside standard web browser without Capacitor native bridge
      }
    }

    bindCapacitorBack();

    return () => {
      active = false;
      if (removeListener) {
        Promise.resolve(removeListener()).catch(() => {});
      }
    };
  }, [pathname, searchParams, router]);

  return null;
}
