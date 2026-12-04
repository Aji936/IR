import fs from "fs";
import path from "path";
import zlib from "zlib";

/**
 * Pure-Node crisp CAD Technical Drawing PNG generator (zero native dependencies).
 * Produces clean PNG files compatible with both browser rendering and ExcelJS embedding.
 */
class Canvas2D {
  width: number;
  height: number;
  buf: Uint8Array;

  constructor(width: number, height: number, bg: [number, number, number] = [255, 255, 255]) {
    this.width = width;
    this.height = height;
    this.buf = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      this.buf[i * 4] = bg[0];
      this.buf[i * 4 + 1] = bg[1];
      this.buf[i * 4 + 2] = bg[2];
      this.buf[i * 4 + 3] = 255;
    }
  }

  setPixel(x: number, y: number, r: number, g: number, b: number) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    const idx = (iy * this.width + ix) * 4;
    this.buf[idx] = r;
    this.buf[idx + 1] = g;
    this.buf[idx + 2] = b;
    this.buf[idx + 3] = 255;
  }

  fillRect(x: number, y: number, w: number, h: number, color: [number, number, number]) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w));
    const y1 = Math.min(this.height, Math.round(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.setPixel(px, py, color[0], color[1], color[2]);
      }
    }
  }

  drawDisk(cx: number, cy: number, r: number, color: [number, number, number]) {
    const r2 = r * r;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dy * dy <= r2) {
          this.setPixel(cx + dx, cy + dy, color[0], color[1], color[2]);
        }
      }
    }
  }

  drawLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: [number, number, number],
    thickness = 2,
    dashed = false
  ) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;
    const steps = Math.ceil(dist * 1.5);
    const half = thickness / 2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const d = t * dist;
      if (dashed && Math.floor(d / 8) % 2 === 1) continue;
      const x = x0 + dx * t;
      const y = y0 + dy * t;
      if (thickness <= 1.2) {
        this.setPixel(x, y, color[0], color[1], color[2]);
      } else {
        this.drawDisk(x, y, half, color);
      }
    }
  }

  drawCenterLine(x0: number, y0: number, x1: number, y1: number, color: [number, number, number]) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist * 1.5);
    for (let i = 0; i <= steps; i++) {
      const d = (i / steps) * dist;
      const mod = d % 28;
      // dash (0..14), gap (14..18), dot (18..22), gap (22..28)
      if ((mod >= 0 && mod <= 14) || (mod >= 18 && mod <= 22)) {
        this.setPixel(x0 + (dx * i) / steps, y0 + (dy * i) / steps, color[0], color[1], color[2]);
      }
    }
  }

  drawRect(x: number, y: number, w: number, h: number, color: [number, number, number], thickness = 2) {
    this.drawLine(x, y, x + w, y, color, thickness);
    this.drawLine(x + w, y, x + w, y + h, color, thickness);
    this.drawLine(x + w, y + h, x, y + h, color, thickness);
    this.drawLine(x, y + h, x, y, color, thickness);
  }

  drawCircle(
    cx: number,
    cy: number,
    r: number,
    color: [number, number, number],
    thickness = 2,
    dashed = false
  ) {
    const steps = Math.max(120, Math.ceil(2 * Math.PI * r * 1.5));
    const half = thickness / 2;
    for (let i = 0; i < steps; i++) {
      if (dashed && Math.floor(i / 10) % 2 === 1) continue;
      const ang = (2 * Math.PI * i) / steps;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (thickness <= 1.2) {
        this.setPixel(x, y, color[0], color[1], color[2]);
      } else {
        this.drawDisk(x, y, half, color);
      }
    }
  }

  drawArrow(x0: number, y0: number, x1: number, y1: number, color: [number, number, number], bothEnds = true) {
    this.drawLine(x0, y0, x1, y1, color, 1.4);
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const head = 9;
    const spread = 0.35;
    this.drawLine(x1, y1, x1 - head * Math.cos(angle - spread), y1 - head * Math.sin(angle - spread), color, 1.5);
    this.drawLine(x1, y1, x1 - head * Math.cos(angle + spread), y1 - head * Math.sin(angle + spread), color, 1.5);
    if (bothEnds) {
      const rev = angle + Math.PI;
      this.drawLine(x0, y0, x0 - head * Math.cos(rev - spread), y0 - head * Math.sin(rev - spread), color, 1.5);
      this.drawLine(x0, y0, x0 - head * Math.cos(rev + spread), y0 - head * Math.sin(rev + spread), color, 1.5);
    }
  }

  drawText(text: string, x: number, y: number, scale: number, color: [number, number, number]) {
    let cursorX = x;
    for (const ch of text) {
      const glyph = FONT_5X7[ch] ?? FONT_5X7[ch.toUpperCase()] ?? FONT_5X7[" "];
      for (let row = 0; row < glyph.length; row++) {
        for (let col = 0; col < glyph[row].length; col++) {
          if (glyph[row][col] === "#") {
            this.fillRect(cursorX + col * scale, y + row * scale, scale, scale, color);
          }
        }
      }
      cursorX += 6 * scale;
    }
  }

  drawCallout(
    cx: number,
    cy: number,
    targetX: number,
    targetY: number,
    label: string,
    accent: [number, number, number] = [200, 30, 30]
  ) {
    this.drawArrow(cx, cy, targetX, targetY, accent, false);
    const radius = label.length > 2 ? 22 : 16;
    this.drawDisk(cx, cy, radius, [255, 255, 255]);
    this.drawCircle(cx, cy, radius, accent, 2.2);
    const scale = label.length > 3 ? 1.6 : 2;
    const textW = label.length * 6 * scale - scale;
    const textH = 7 * scale;
    this.drawText(label, cx - textW / 2, cy - textH / 2, scale, accent);
  }

  toPNG(): Buffer {
    const raw = Buffer.alloc((this.width * 4 + 1) * this.height);
    for (let y = 0; y < this.height; y++) {
      const rowStart = y * (this.width * 4 + 1);
      raw[rowStart] = 0; // filter none
      const srcStart = y * this.width * 4;
      raw.set(this.buf.subarray(srcStart, srcStart + this.width * 4), rowStart + 1);
    }

    const compressed = zlib.deflateSync(raw, { level: 9 });

    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c >>> 0;
    }
    const crc32 = (buf: Buffer) => {
      let c = 0xffffffff;
      for (let i = 0; i < buf.length; i++) {
        c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
      }
      return (c ^ 0xffffffff) >>> 0;
    };

    const makeChunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length, 0);
      const typeBuf = Buffer.from(type, "ascii");
      const crcBuf = Buffer.alloc(4);
      crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
      return Buffer.concat([len, typeBuf, data, crcBuf]);
    };

    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    return Buffer.concat([
      sig,
      makeChunk("IHDR", ihdr),
      makeChunk("IDAT", compressed),
      makeChunk("IEND", Buffer.alloc(0)),
    ]);
  }
}

const FONT_5X7: Record<string, string[]> = {
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "..##.", ".#...", "#....", "#####"],
  "3": [".###.", "#...#", "....#", "..##.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "####.", "#...#", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "#...#", ".###."],
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "#..#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#...#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".###.", "#...#", "#....", ".###.", "....#", "#...#", ".###."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", ".#.#.", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#...#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  c: [".....", ".....", ".###.", "#....", "#....", "#...#", ".###."],
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  g: [".....", ".....", ".####", "#...#", ".####", "....#", ".###."],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  p: [".....", ".....", "####.", "#...#", "####.", "#....", "#...."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  t: ["..#..", "..#..", "#####", "..#..", "..#..", "..#..", "...##"],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#...."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  "Ø": ["....#", ".###.", "#..##", "#.#.#", "##..#", ".###.", "#...."],
};

function generateWormGearDrawing(outPath: string) {
  const c = new Canvas2D(1100, 620, [255, 255, 255]);
  const ink: [number, number, number] = [20, 28, 42];
  const dim: [number, number, number] = [30, 90, 175];
  const center: [number, number, number] = [140, 150, 165];
  const red: [number, number, number] = [205, 28, 28];
  const lightFill: [number, number, number] = [242, 246, 252];

  // Subtle drawing border & engineering title tag
  c.drawRect(14, 14, 1072, 592, [195, 205, 220], 1.5);
  c.drawText("CHECK POINT DRAWING : WORM GEAR (D1D-0100-10) - MOLD JV-K167", 34, 28, 2, [40, 55, 80]);
  c.drawText("UNIT: MM  |  PROJECTION: 3RD ANGLE  |  SCALE: 2:1", 34, 52, 1.5, [100, 115, 135]);

  // === LEFT VIEW: FRONT CIRCULAR VIEW OF WORM GEAR ===
  const fcx = 300;
  const fcy = 325;
  c.drawCenterLine(fcx - 195, fcy, fcx + 195, fcy, center);
  c.drawCenterLine(fcx, fcy - 195, fcx, fcy + 195, center);

  // Outer gear addendum circle + gear teeth notches
  const outerR = 148;
  const pitchR = 132;
  const rootR = 116;
  const bossR = 72;
  const boreR = 46;

  c.drawCircle(fcx, fcy, outerR, ink, 2.5);
  c.drawCircle(fcx, fcy, pitchR, dim, 1.2, true); // Pitch diameter circle
  c.drawCircle(fcx, fcy, rootR, ink, 1.8);
  c.drawCircle(fcx, fcy, bossR, ink, 2.2);
  c.drawCircle(fcx, fcy, boreR, ink, 2.5);

  // Draw 28 radial gear teeth lines
  for (let i = 0; i < 28; i++) {
    const a1 = (2 * Math.PI * i) / 28;
    const a2 = a1 + Math.PI / 28;
    c.drawLine(
      fcx + Math.cos(a1) * rootR,
      fcy + Math.sin(a1) * rootR,
      fcx + Math.cos(a1 + 0.03) * outerR,
      fcy + Math.sin(a1 + 0.03) * outerR,
      ink,
      1.6
    );
    c.drawLine(
      fcx + Math.cos(a2) * rootR,
      fcy + Math.sin(a2) * rootR,
      fcx + Math.cos(a2 - 0.03) * outerR,
      fcy + Math.sin(a2 - 0.03) * outerR,
      ink,
      1.6
    );
  }

  // Keyway notch in bore
  c.fillRect(fcx - 12, fcy - boreR - 10, 24, 14, [255, 255, 255]);
  c.drawLine(fcx - 12, fcy - boreR + 2, fcx - 12, fcy - boreR - 10, ink, 2);
  c.drawLine(fcx + 12, fcy - boreR + 2, fcx + 12, fcy - boreR - 10, ink, 2);
  c.drawLine(fcx - 12, fcy - boreR - 10, fcx + 12, fcy - boreR - 10, ink, 2);

  c.drawText("FRONT VIEW", fcx - 60, 540, 2, [70, 85, 105]);

  // Dimension 1: Outer Diameter Ø24.50 ±0.05
  c.drawLine(fcx - outerR, fcy - outerR - 25, fcx - outerR, fcy - 40, dim, 1.2);
  c.drawLine(fcx + outerR, fcy - outerR - 25, fcx + outerR, fcy - 40, dim, 1.2);
  c.drawArrow(fcx - outerR, fcy - outerR - 18, fcx + outerR, fcy - outerR - 18, dim, true);
  c.drawText("Ø24.50 ±0.05", fcx - 65, fcy - outerR - 38, 1.6, dim);
  c.drawCallout(fcx - 165, 125, fcx - 105, fcy - outerR - 18, "1", red);

  // Dimension 2: Inner Bore Ø8.00 +0.03/-0.00
  c.drawArrow(fcx - boreR + 4, fcy + 4, fcx + boreR - 4, fcy - 4, dim, true);
  c.drawCallout(fcx - 170, 445, fcx - 32, fcy + 20, "2", red);
  c.drawText("Ø8.00 +0.03/0", fcx - 215, 470, 1.5, dim);

  // Dimension 5(Go)/(Stop): Bore Pin Gauge
  c.drawCallout(fcx + 150, 485, fcx + 32, fcy + 28, "5", red);
  c.drawText("PIN GAUGE GO/STOP", fcx + 95, 512, 1.4, red);

  // === RIGHT VIEW: SECTION A-A SIDE PROFILE ===
  const sx = 760;
  const sy = 325;
  c.drawCenterLine(sx - 210, sy, sx + 210, sy, center);

  // Main gear body (width 115, height 296) + right boss (width 65, height 144)
  const bodyL = sx - 120;
  const bodyR = sx + 20;
  const bossR_x = sx + 110;

  // Light section fill
  c.fillRect(bodyL, sy - 148, bodyR - bodyL, 102, lightFill);
  c.fillRect(bodyL, sy + 46, bodyR - bodyL, 102, lightFill);
  c.fillRect(bodyR, sy - 72, bossR_x - bodyR, 26, lightFill);
  c.fillRect(bodyR, sy + 46, bossR_x - bodyR, 26, lightFill);

  // Hatching lines for cross section
  for (let hx = bodyL - 120; hx < bossR_x + 120; hx += 16) {
    // upper section hatching
    const x1 = Math.max(bodyL, hx);
    const x2 = Math.min(bodyR, hx + 102);
    if (x2 > x1) {
      c.drawLine(x1, sy - 46 - (x1 - hx), x2, sy - 46 - (x2 - hx), [160, 175, 195], 1);
    }
    // lower section hatching
    const lx1 = Math.max(bodyL, hx);
    const lx2 = Math.min(bodyR, hx + 102);
    if (lx2 > lx1) {
      c.drawLine(lx1, sy + 148 - (lx1 - hx), lx2, sy + 148 - (lx2 - hx), [160, 175, 195], 1);
    }
  }

  // Outer profile lines
  c.drawRect(bodyL, sy - 148, bodyR - bodyL, 296, ink, 2.5);
  c.drawLine(bodyR, sy - 72, bossR_x, sy - 72, ink, 2.5);
  c.drawLine(bossR_x, sy - 72, bossR_x, sy + 72, ink, 2.5);
  c.drawLine(bossR_x, sy + 72, bodyR, sy + 72, ink, 2.5);

  // Inner bore walls
  c.drawLine(bodyL, sy - 46, bossR_x, sy - 46, ink, 2.5);
  c.drawLine(bodyL, sy + 46, bossR_x, sy + 46, ink, 2.5);

  // Tooth root lines on side view
  c.drawLine(bodyL, sy - 116, bodyR, sy - 116, ink, 1.5, true);
  c.drawLine(bodyL, sy + 116, bodyR, sy + 116, ink, 1.5, true);

  // Helical worm teeth slant marks
  for (let ty = sy - 144; ty <= sy + 132; ty += 20) {
    c.drawLine(bodyL + 12, ty, bodyR - 12, ty + 14, [80, 95, 120], 1.2);
  }

  c.drawText("SECTION A-A (SIDE VIEW)", sx - 110, 540, 2, [70, 85, 105]);

  // Dimension 3: Total Height 18.20 ±0.05
  c.drawLine(bodyL, sy - 148, bodyL, sy - 188, dim, 1.2);
  c.drawLine(bossR_x, sy - 72, bossR_x, sy - 188, dim, 1.2);
  c.drawArrow(bodyL, sy - 178, bossR_x, sy - 178, dim, true);
  c.drawText("18.20 ±0.05", sx - 55, sy - 200, 1.6, dim);
  c.drawCallout(sx + 160, 130, sx + 40, sy - 178, "3", red);

  // Dimension 4(a): Gear Face / Pitch Dia Ø22.10 ±0.04
  c.drawLine(bodyL - 42, sy - 132, bodyL, sy - 132, dim, 1.2);
  c.drawLine(bodyL - 42, sy + 132, bodyL, sy + 132, dim, 1.2);
  c.drawArrow(bodyL - 32, sy - 132, bodyL - 32, sy + 132, dim, true);
  c.drawCallout(sx - 180, 195, bodyL - 32, sy - 90, "4(a)", red);

  // Dimension 4(b): Boss Height 6.50 ±0.05
  c.drawLine(bodyR, sy + 72, bodyR, sy + 185, dim, 1.2);
  c.drawLine(bossR_x, sy + 72, bossR_x, sy + 185, dim, 1.2);
  c.drawArrow(bodyR, sy + 172, bossR_x, sy + 172, dim, true);
  c.drawText("6.50 ±0.05", bodyR + 2, sy + 184, 1.4, dim);
  c.drawCallout(sx + 185, 480, bossR_x - 20, sy + 172, "4(b)", red);

  // Dimension 4(c): Runout Max 0.05
  c.drawCallout(sx + 205, 290, bossR_x, sy - 30, "4(c)", red);
  c.drawText("RUNOUT <= 0.05", sx + 145, 325, 1.4, dim);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, c.toPNG());
}

function generateHelicalGearDrawing(outPath: string) {
  const c = new Canvas2D(1100, 620, [255, 255, 255]);
  const ink: [number, number, number] = [20, 28, 42];
  const dim: [number, number, number] = [25, 110, 155];
  const center: [number, number, number] = [140, 150, 165];
  const red: [number, number, number] = [205, 28, 28];
  const fill: [number, number, number] = [240, 248, 245];

  c.drawRect(14, 14, 1072, 592, [195, 205, 220], 1.5);
  c.drawText("CHECK POINT DRAWING : HELICAL GEAR SUB-ASSY (H2G-0240-05) - MOLD JV-M204", 34, 28, 1.9, [40, 55, 80]);
  c.drawText("UNIT: MM  |  MATERIAL: PA66-GF30 BLACK  |  2 CAVITY", 34, 52, 1.5, [100, 115, 135]);

  // Front view
  const fcx = 310;
  const fcy = 330;
  c.drawCenterLine(fcx - 190, fcy, fcx + 190, fcy, center);
  c.drawCenterLine(fcx, fcy - 190, fcx, fcy + 190, center);

  c.drawCircle(fcx, fcy, 155, ink, 2.5);
  c.drawCircle(fcx, fcy, 135, dim, 1.2, true);
  c.drawCircle(fcx, fcy, 105, ink, 2);
  c.drawCircle(fcx, fcy, 55, ink, 2.5);

  // 4 lightening holes
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI / 2) * i + Math.PI / 4;
    const hx = fcx + Math.cos(a) * 80;
    const hy = fcy + Math.sin(a) * 80;
    c.drawCircle(hx, hy, 16, ink, 2);
  }

  // Teeth
  for (let i = 0; i < 36; i++) {
    const a = (2 * Math.PI * i) / 36;
    c.drawLine(fcx + Math.cos(a) * 135, fcy + Math.sin(a) * 135, fcx + Math.cos(a) * 155, fcy + Math.sin(a) * 155, ink, 2);
  }

  c.drawCallout(fcx - 175, 140, fcx - 110, fcy - 110, "1", red);
  c.drawText("OD Ø38.00 ±0.08", fcx - 210, 108, 1.5, dim);
  c.drawCallout(fcx - 165, 480, fcx - 38, fcy + 38, "2", red);
  c.drawText("ID Ø12.00 +0.04/0", fcx - 210, 505, 1.5, dim);

  // Side view
  const sx = 780;
  const sy = 330;
  c.drawCenterLine(sx - 180, sy, sx + 180, sy, center);
  c.fillRect(sx - 75, sy - 155, 110, 100, fill);
  c.fillRect(sx - 75, sy + 55, 110, 100, fill);
  c.fillRect(sx + 35, sy - 85, 55, 30, fill);
  c.fillRect(sx + 35, sy + 55, 55, 30, fill);

  c.drawRect(sx - 75, sy - 155, 110, 310, ink, 2.5);
  c.drawRect(sx + 35, sy - 85, 55, 170, ink, 2.5);
  c.drawLine(sx - 75, sy - 55, sx + 90, sy - 55, ink, 2.5);
  c.drawLine(sx - 75, sy + 55, sx + 90, sy + 55, ink, 2.5);

  // Dimensions on side view
  c.drawArrow(sx - 75, sy - 185, sx + 90, sy - 185, dim, true);
  c.drawText("22.50 ±0.06", sx - 35, sy - 208, 1.6, dim);
  c.drawCallout(sx + 150, 145, sx + 40, sy - 185, "3", red);

  c.drawArrow(sx - 75, sy + 185, sx + 35, sy + 185, dim, true);
  c.drawText("14.00 ±0.05", sx - 65, sy + 195, 1.5, dim);
  c.drawCallout(sx - 155, 495, sx - 20, sy + 185, "4", red);

  c.drawCallout(sx + 170, 330, sx + 90, sy - 10, "5", red);
  c.drawText("BORE GO/STOP", sx + 125, 362, 1.4, red);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, c.toPNG());
}

const root = process.cwd();
generateWormGearDrawing(path.join(root, "public", "uploads", "drawings", "worm-gear-d1d-0100-10.png"));
generateHelicalGearDrawing(path.join(root, "public", "uploads", "drawings", "helical-gear-h2g-0240-05.png"));
console.log("Generated seed CAD technical drawings in public/uploads/drawings/");
