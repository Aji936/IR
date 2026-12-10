import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const ALLOWED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const rawFolder = String(formData.get("folder") || "drawings");
    const folder =
      rawFolder === "stamps"
        ? "stamps"
        : rawFolder === "signatures"
          ? "signatures"
          : "drawings";

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "File exceeds 10MB limit" }, { status: 400 });
    }

    const origName = file.name || "image.png";
    const ext = path.extname(origName).toLowerCase() || ".png";
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: "Unsupported image format. Allowed: PNG, JPG, JPEG, WEBP, GIF, SVG" },
        { status: 400 }
      );
    }

    const safeBase = path
      .basename(origName, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 50);
    const filename = `${Date.now()}-${safeBase || "img"}${ext}`;

    const destDir = path.join(process.cwd(), "public", "uploads", folder);
    fs.mkdirSync(destDir, { recursive: true });

    const arrayBuf = await file.arrayBuffer();
    fs.writeFileSync(path.join(destDir, filename), Buffer.from(arrayBuf));

    return NextResponse.json({
      url: `/api/files/${folder}/${filename}`,
      filename,
    });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
