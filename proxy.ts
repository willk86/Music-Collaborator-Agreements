import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSession,
} from "@/lib/auth";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Public authentication and initial setup routes
  if (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/setup" ||
    pathname === "/api/auth/login" ||
    pathname === "/api/auth/register" ||
    pathname === "/api/auth/logout" ||
    pathname === "/api/auth/setup"
  ) {
    return NextResponse.next();
  }

  // Public collaborator signing page
  if (/^\/sign\/[^/]+$/.test(pathname)) {
    return NextResponse.next();
  }

  // Public signing-link validation endpoint
  if (/^\/api\/signing\/[^/]+$/.test(pathname)) {
    return NextResponse.next();
  }

  // Public endpoint that accepts a collaborator's signature.
  if (/^\/api\/agreements\/[^/]+\/sign$/.test(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

  if (verifyAdminSession(token)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Unauthorized. Please log in." },
      { status: 401 }
    );
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);

  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
