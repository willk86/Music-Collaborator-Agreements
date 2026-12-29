import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const ADMIN_SESSION_COOKIE = "user_session";

const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;

  if (!secret) {
    throw new Error("AUTH_SECRET is not configured.");
  }

  return secret;
}

export function createAdminSession(userId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const payload = `${userId}.${expiresAt}`;

  const signature = createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");

  return {
    token: `${payload}.${signature}`,
    expiresAt: new Date(expiresAt * 1000),
  };
}

export function verifyAdminSession(
  token: string | undefined
): string | null {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [userId, expiresAtString, suppliedSignature] = parts;

  if (!userId || !expiresAtString || !suppliedSignature) return null;
  if (!/^\d+$/.test(expiresAtString)) return null;

  const expiresAt = Number(expiresAtString);

  if (!Number.isSafeInteger(expiresAt)) return null;
  if (expiresAt <= Math.floor(Date.now() / 1000)) return null;

  const expectedSignature = createHmac("sha256", getAuthSecret())
    .update(`${userId}.${expiresAtString}`)
    .digest();

  let actualSignature: Buffer;

  try {
    actualSignature = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return null;
  }

  if (actualSignature.length !== expectedSignature.length) return null;
  if (!timingSafeEqual(expectedSignature, actualSignature)) return null;

  return userId;
}

export async function getCurrentUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const userId = verifyAdminSession(token);

  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  return user?.id ?? null;
}
