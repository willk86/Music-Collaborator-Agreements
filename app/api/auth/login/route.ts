
import { createHash, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  createAdminSession,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const { password } = await request.json();

    if (typeof password !== "string" || !process.env.ADMIN_PASSWORD) {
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
      return NextResponse.json(
        { error: "Invalid password." },
        { status: 401 }
      );
    }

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

    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to log in." },
      { status: 400 }
    );
  }
}
