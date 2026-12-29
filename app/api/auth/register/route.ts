
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSession,
} from "@/lib/auth";
import {
  isLoginBlocked,
  recordFailedLogin,
  clearFailedLogins,
} from "@/lib/login-rate-limit";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  try {
    if (await isLoginBlocked(request)) {
      return NextResponse.json(
        { error: "Too many attempts. Try again in 15 minutes." },
        {
          status: 429,
          headers: {
            "Retry-After": "900",
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = await request.json();

    const email =
      typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password = body?.password;

    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 256
    ) {
      await recordFailedLogin(request);

      return NextResponse.json(
        {
          error:
            "Enter a valid email and a password between 12 and 256 characters.",
        },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);

    // Create only the new account. No existing workspace data is copied.
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
      },
      select: {
        id: true,
      },
    });

    await clearFailedLogins(request);

    const session = createAdminSession(user.id);
    const response = NextResponse.json(
      { success: true },
      { status: 201 }
    );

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

    console.error("Registration error:", error);

    return NextResponse.json(
      { error: "Unable to create your account." },
      { status: 500 }
    );
  }
}
