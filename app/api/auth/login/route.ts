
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

export async function POST(request: NextRequest) {
  try {
    if (await isLoginBlocked(request)) {
      return NextResponse.json(
        { error: "Too many failed attempts. Try again in 15 minutes." },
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
    const password = body?.password;

    if (typeof password !== "string" || !process.env.ADMIN_PASSWORD) {
      await recordFailedLogin(request);

      return NextResponse.json(
        { error: "Invalid password." },
        { status: 401 }
      );
    }

    const suppliedHash = createHash("sha256")
      .update(password)
      .digest();

    const correctHash = createHash("sha256")
      .update(process.env.ADMIN_PASSWORD)
      .digest();

    if (!timingSafeEqual(suppliedHash, correctHash)) {
      await recordFailedLogin(request);

      return NextResponse.json(
        { error: "Invalid password." },
        { status: 401 }
      );
    }

    await clearFailedLogins(request);

    const session = createAdminSession();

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
    console.error("Login error:", error);

    return NextResponse.json(
      { error: "Unable to log in." },
      { status: 400 }
    );
  }
}
