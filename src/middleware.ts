import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifyPrintToken, verifySessionToken } from "@/lib/session-token";

const ALLOWED_ORIGIN_PATTERNS = [
  /^capacitor:\/\/localhost$/,
  /^ionic:\/\/localhost$/,
  /^https?:\/\/localhost(:\d+)?$/,
  /^https?:\/\/127\.0\.0\.1(:\d+)?$/,
  /^https?:\/\/192\.168\.\d+\.\d+(:\d+)?$/,
  /^https?:\/\/10\.\d+\.\d+\.\d+(:\d+)?$/,
  /^https?:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+(:\d+)?$/,
];

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true;
  return ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowed = isAllowedOrigin(origin);
  return {
    "Access-Control-Allow-Origin": allowed && origin ? origin : "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, Accept",
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const origin = req.headers.get("origin");
  const corsHeaders = isApi ? buildCorsHeaders(origin) : {};

  if (isApi && req.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: corsHeaders });
  }

  // Public routes & static assets
  if (
    pathname === "/login" ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/files/") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/uploads/") ||
    pathname.startsWith("/templates/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico"
  ) {
    const res = NextResponse.next();
    for (const [k, v] of Object.entries(corsHeaders)) res.headers.set(k, v);
    return res;
  }

  // Allow internal headless PDF rendering of /inspections/[id] via short-lived HMAC printToken
  const inspectionPageMatch = pathname.match(/^\/inspections\/([^/]+)$/);
  if (inspectionPageMatch) {
    const printToken = req.nextUrl.searchParams.get("printToken");
    if (printToken && (await verifyPrintToken(printToken, inspectionPageMatch[1]))) {
      const res = NextResponse.next();
      for (const [k, v] of Object.entries(corsHeaders)) res.headers.set(k, v);
      return res;
    }
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    if (isApi) {
      return NextResponse.json(
        { error: "Unauthorized — silakan login terlebih dahulu" },
        { status: 401, headers: corsHeaders }
      );
    }
    const loginUrl = new URL("/login", req.url);
    if (pathname !== "/") loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Admin-only route & API enforcement
  const isAdminPage = pathname.startsWith("/admin");
  const isAdminApi =
    pathname.startsWith("/api/users") ||
    (pathname.startsWith("/api/parts") && req.method !== "GET") ||
    (pathname.startsWith("/api/masters") && req.method !== "GET");

  if ((isAdminPage || isAdminApi) && session.role !== "Admin") {
    if (isApi) {
      return NextResponse.json(
        { error: "Forbidden — akses hanya untuk role Admin" },
        { status: 403, headers: corsHeaders }
      );
    }
    return NextResponse.redirect(new URL("/inspect", req.url));
  }

  const res = NextResponse.next();
  for (const [k, v] of Object.entries(corsHeaders)) res.headers.set(k, v);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
