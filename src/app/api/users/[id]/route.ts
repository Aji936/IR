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

    const data: Record<string, unknown> = {
      fullName: String(body.fullName ?? "").trim(),
      username: String(body.username ?? "").trim(),
      role: body.role === "Admin" ? "Admin" : "User",
      position: body.position ? String(body.position).trim() : null,
      canInspect: Boolean(body.canInspect),
      canCheck: Boolean(body.canCheck),
      canApprove: Boolean(body.canApprove),
      signatureUrl: body.signatureUrl !== undefined ? body.signatureUrl || null : undefined,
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
