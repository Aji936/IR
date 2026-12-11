export const SESSION_COOKIE_NAME = "ir_session";

export interface SessionPayload {
  userId: string;
  username: string;
  fullName: string;
  role: "Admin" | "User";
  exp: number;
}

const SECRET = process.env.AUTH_SECRET || "kepi-inspection-record-secret-key-2026-qaqc";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey() {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const enc = new TextEncoder();
  const dataB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await getHmacKey();
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(dataB64));
  const sigB64 = toBase64Url(new Uint8Array(sig));
  return `${dataB64}.${sigB64}`;
}

export async function verifySessionToken(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  try {
    const [dataB64, sigB64] = token.split(".");
    if (!dataB64 || !sigB64) return null;
    const enc = new TextEncoder();
    const key = await getHmacKey();
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      enc.encode(dataB64)
    );
    if (!valid) return null;

    const jsonStr = new TextDecoder().decode(fromBase64Url(dataB64));
    const parsed = JSON.parse(jsonStr) as SessionPayload;
    if (!parsed.userId || !parsed.role || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface PrintTokenPayload {
  recordId: string;
  exp: number;
}

export async function signPrintToken(recordId: string): Promise<string> {
  const payload: PrintTokenPayload = {
    recordId,
    exp: Date.now() + 90_000,
  };
  const enc = new TextEncoder();
  const dataB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await getHmacKey();
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`print:${dataB64}`));
  const sigB64 = toBase64Url(new Uint8Array(sig));
  return `${dataB64}.${sigB64}`;
}

export async function verifyPrintToken(
  token: string | undefined | null,
  expectedRecordId: string
): Promise<boolean> {
  if (!token || !token.includes(".")) return false;
  try {
    const [dataB64, sigB64] = token.split(".");
    if (!dataB64 || !sigB64) return false;
    const enc = new TextEncoder();
    const key = await getHmacKey();
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      enc.encode(`print:${dataB64}`)
    );
    if (!valid) return false;

    const jsonStr = new TextDecoder().decode(fromBase64Url(dataB64));
    const parsed = JSON.parse(jsonStr) as PrintTokenPayload;
    if (parsed.recordId !== expectedRecordId) return false;
    if (Date.now() > parsed.exp) return false;
    return true;
  } catch {
    return false;
  }
}
