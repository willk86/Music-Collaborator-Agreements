import { createHash, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSession,
} from "@/lib/auth";
import {
  clearFailedLogins,
  isLoginBlocked,
  recordFailedLogin,
} from "@/lib/login-rate-limit";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

function matchesAdminPassword(supplied: string, expected: string) {
  const a = createHash("sha256").update(supplied).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  try {
    if (await isLoginBlocked(request)) {
      return NextResponse.json(
        { error: "Too many attempts. Try again in 15 minutes." },
        { status: 429, headers: { "Retry-After": "900" } }
      );
    }

    const body = await request.json();
    const adminPassword = body?.adminPassword;
    const email = typeof body?.email === "string"
      ? body.email.trim().toLowerCase()
      : "";
    const password = body?.password;

    if (
      typeof adminPassword !== "string" ||
      !process.env.ADMIN_PASSWORD ||
      !matchesAdminPassword(adminPassword, process.env.ADMIN_PASSWORD)
    ) {
      await recordFailedLogin(request);
      return NextResponse.json(
        { error: "Invalid setup credentials." },
        { status: 401 }
      );
    }

    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 256
    ) {
      return NextResponse.json(
        { error: "Enter a valid email and a password between 12 and 256 characters." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findFirst({
        select: { id: true },
      });

      if (existing) {
        throw new Error("SETUP_ALREADY_COMPLETED");
      }

      const created = await tx.user.create({
        data: { email, passwordHash },
        select: { id: true },
      });



      return created;
    });

    await clearFailedLogins(request);

    const session = createAdminSession(user.id);
    const response = NextResponse.json({ success: true });

    response.cookies.set({
      name: ADMIN_SESSION_COOKIE,
      value: session.token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: session.expiresAt,
    });

    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "SETUP_ALREADY_COMPLETED"
    ) {
      return NextResponse.json(
        { error: "Initial setup has already been completed." },
        { status: 409 }
      );
    }

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "An account with that email already exists." },
        { status: 409 }
      );
    }

    console.error("Initial setup error:", error);
    return NextResponse.json(
      { error: "Unable to complete initial setup." },
      { status: 400 }
    );
  }
}
