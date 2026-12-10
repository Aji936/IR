import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, requireApiAuth } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

export async function PUT(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const data: Record<string, unknown> = {};

    if (body.fullName !== undefined && String(body.fullName).trim()) {
      data.fullName = String(body.fullName).trim();
    }
    if (body.position !== undefined) {
      data.position = body.position ? String(body.position).trim() : null;
    }
    if (body.signatureUrl !== undefined) {
      data.signatureUrl = body.signatureUrl || null;
    }
    if (body.stampUrl !== undefined) {
      data.stampUrl = body.stampUrl || null;
    }

    const updated = await prisma.user.update({
      where: { id: auth.session.userId },
      data,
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

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("PUT /api/auth/profile error:", err);
    return NextResponse.json({ error: "Gagal menyimpan profil tanda tangan/stempel" }, { status: 500 });
  }
}
