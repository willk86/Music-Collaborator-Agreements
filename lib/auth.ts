
import { createHmac, timingSafeEqual } from "crypto";

export const ADMIN_SESSION_COOKIE = "admin_session";

const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;

  if (!secret) {
    throw new Error("AUTH_SECRET is not configured.");
  }

  return secret;
}

export function createAdminSession() {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;

  const signature = createHmac("sha256", getAuthSecret())
    .update(String(expiresAt))
    .digest("base64url");

  return {
    token: `${expiresAt}.${signature}`,
    expiresAt: new Date(expiresAt * 1000),
  };
}

export function verifyAdminSession(token: string | undefined) {
  if (!token) return false;

  const [expiresAtString, suppliedSignature] = token.split(".");

  if (!expiresAtString || !suppliedSignature) return false;
  if (!/^\d+$/.test(expiresAtString)) return false;

  const expiresAt = Number(expiresAtString);

  if (!Number.isSafeInteger(expiresAt)) return false;
  if (expiresAt <= Math.floor(Date.now() / 1000)) return false;

  const expectedSignature = createHmac("sha256", getAuthSecret())
    .update(expiresAtString)
    .digest();

  let actualSignature: Buffer;

  try {
    actualSignature = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return false;
  }

  if (actualSignature.length !== expectedSignature.length) return false;

  return timingSafeEqual(expectedSignature, actualSignature);
}

