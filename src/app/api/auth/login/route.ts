import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan password wajib diisi" },
        { status: 400 }
      );
    }

    let user = await prisma.user.findUnique({ where: { username } });
    if (!user) {
      const candidates = await prisma.user.findMany();
      user =
        candidates.find((u) => u.username.toLowerCase() === username.toLowerCase()) ?? null;
    }
    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Username atau password salah" },
        { status: 401 }
      );
    }

    const role = user.role === "Admin" ? "Admin" : "User";
    const token = await signSessionToken({
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      role,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role,
        position: user.position,
        signatureUrl: user.signatureUrl,
        stampUrl: user.stampUrl,
        stampText: user.stampText,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: false, // Allows LAN HTTP (192.168.x.x) on Android Capacitor WebView
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login gagal" }, { status: 500 });
  }
}
