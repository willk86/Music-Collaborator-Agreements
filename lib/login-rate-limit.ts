
import { createHmac } from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

function getIdentifier(request: NextRequest) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");

  const ip = forwardedFor?.split(",")[0]?.trim() || realIp || "unknown";

  const secret = process.env.AUTH_SECRET;

  if (!secret) {
    throw new Error("AUTH_SECRET is not configured.");
  }

  return createHmac("sha256", secret)
    .update(ip)
    .digest("hex");
}

export async function isLoginBlocked(request: NextRequest) {
  const identifier = getIdentifier(request);

  const attempt = await prisma.loginAttempt.findUnique({
    where: { identifier },
  });

  if (!attempt?.blockedUntil) return false;

  if (attempt.blockedUntil <= new Date()) {
    return false;
  }

  return true;
}

export async function recordFailedLogin(request: NextRequest) {
  const identifier = getIdentifier(request);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.loginAttempt.findUnique({
      where: { identifier },
    });

    if (
      !existing ||
      now.getTime() - existing.windowStartedAt.getTime() >= WINDOW_MS
    ) {
      await tx.loginAttempt.upsert({
        where: { identifier },
        create: {
          identifier,
          failedAttempts: 1,
          windowStartedAt: now,
        },
        update: {
          failedAttempts: 1,
          windowStartedAt: now,
          blockedUntil: null,
        },
      });

      return;
    }

    const failedAttempts = existing.failedAttempts + 1;

    await tx.loginAttempt.update({
      where: { identifier },
      data: {
        failedAttempts,
        blockedUntil:
          failedAttempts >= MAX_ATTEMPTS
            ? new Date(now.getTime() + LOCKOUT_MS)
            : null,
      },
    });
  });
}

export async function clearFailedLogins(request: NextRequest) {
  const identifier = getIdentifier(request);

  await prisma.loginAttempt.deleteMany({
    where: { identifier },
  });
}
