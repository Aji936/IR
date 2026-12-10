import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import {
  SESSION_COOKIE_NAME,
  SessionPayload,
  signSessionToken,
  verifySessionToken,
} from "./session-token";

export { SESSION_COOKIE_NAME, signSessionToken, verifySessionToken };
export type { SessionPayload };

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      fullName: true,
      username: true,
      role: true,
      position: true,
      canInspect: true,
      canCheck: true,
      canApprove: true,
      signatureUrl: true,
      stampUrl: true,
      stampText: true,
      isActive: true,
    },
  });
  if (!user || !user.isActive) return null;
  return user;
}

export async function requireApiAuth(): Promise<
  { session: SessionPayload; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Unauthorized — silakan login" }, { status: 401 }) };
  }
  return { session };
}

export async function requireApiAdmin(): Promise<
  { session: SessionPayload; error?: never } | { session?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: "Unauthorized — silakan login" }, { status: 401 }) };
  }
  if (session.role !== "Admin") {
    return {
      error: NextResponse.json(
        { error: "Forbidden — hanya role Admin yang dapat mengakses fitur ini" },
        { status: 403 }
      ),
    };
  }
  return { session };
}
