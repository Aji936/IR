import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAdmin } from "@/lib/auth";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const body = await req.json();

    const fullName = String(body.fullName ?? "").trim();
    const username = String(body.username ?? "").trim();

    if (!fullName || !username) {
      return NextResponse.json(
        { error: "Nama lengkap dan username (ID login) wajib diisi" },
        { status: 400 }
      );
    }

    if (/\s/.test(username)) {
      return NextResponse.json(
        { error: "Username (ID login) tidak boleh mengandung spasi" },
        { status: 400 }
      );
    }

    const otherUsers = await prisma.user.findMany({
      where: { id: { not: id } },
      select: { username: true },
    });
    if (otherUsers.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      return NextResponse.json(
        { error: `Username "${username}" sudah digunakan oleh user lain` },
        { status: 409 }
      );
    }

    const data: Record<string, unknown> = {
      fullName,
      username,
      role: body.role === "Admin" ? "Admin" : "User",
      position: body.position ? String(body.position).trim() : null,
      canInspect: Boolean(body.canInspect),
      canCheck: Boolean(body.canCheck),
      canApprove: Boolean(body.canApprove),
      signatureUrl: body.signatureUrl !== undefined ? body.signatureUrl || null : undefined,
      stampUrl: body.stampUrl !== undefined ? body.stampUrl || null : undefined,
      stampText: body.stampText ? String(body.stampText).trim() : null,
      isActive: body.isActive !== false,
    };

    if (body.password && String(body.password).trim().length > 0) {
      data.passwordHash = hashPassword(String(body.password));
    }

    const updated = await prisma.user.update({
      where: { id },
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

    return NextResponse.json(updated);
  } catch (err) {
    console.error("PUT /api/users/[id] error:", err);
    return NextResponse.json({ error: "Gagal mengubah user" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    if (auth.session.userId === id) {
      return NextResponse.json(
        { error: "Tidak dapat menghapus akun yang sedang login" },
        { status: 400 }
      );
    }
    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/users/[id] error:", err);
    return NextResponse.json({ error: "Gagal menghapus user" }, { status: 500 });
  }
}
