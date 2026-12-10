import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAdmin } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  const users = await prisma.user.findMany({
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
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
      createdAt: true,
    },
  });
  return NextResponse.json(users);
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const fullName = String(body.fullName ?? "").trim();
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");

    if (!fullName || !username || !password) {
      return NextResponse.json(
        { error: "Nama lengkap, username (ID login), dan password wajib diisi" },
        { status: 400 }
      );
    }

    if (/\s/.test(username)) {
      return NextResponse.json(
        { error: "Username (ID login) tidak boleh mengandung spasi" },
        { status: 400 }
      );
    }

    const allUsers = await prisma.user.findMany({ select: { username: true } });
    const dup = allUsers.some((u) => u.username.toLowerCase() === username.toLowerCase());
    if (dup) {
      return NextResponse.json(
        { error: `Username "${username}" sudah digunakan oleh akun lain` },
        { status: 409 }
      );
    }

    const created = await prisma.user.create({
      data: {
        fullName,
        username,
        passwordHash: hashPassword(password),
        role: body.role === "Admin" ? "Admin" : "User",
        position: body.position ? String(body.position).trim() : null,
        canInspect: Boolean(body.canInspect ?? true),
        canCheck: Boolean(body.canCheck ?? false),
        canApprove: Boolean(body.canApprove ?? false),
        signatureUrl: body.signatureUrl || null,
        stampUrl: body.stampUrl || null,
        stampText: body.stampText ? String(body.stampText).trim() : null,
        isActive: body.isActive !== false,
      },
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
        stampText: true,
        isActive: true,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("POST /api/users error:", err);
    return NextResponse.json({ error: "Gagal menambah user" }, { status: 500 });
  }
}
