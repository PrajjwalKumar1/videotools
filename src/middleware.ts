// The whole site is private: /, the Auto Transcribe app, its APIs and the /tools
// hub need the password. Tool pages under /tools/<tool>/ open by their own link,
// so a shared link works and the visitor never sees the index.

import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE, accessToken, hasAccess, toolsPassword } from "@/lib/tools-access";

const UNLOCK_PATH = "/tools-unlock";
const OPEN_PATHS = new Set([UNLOCK_PATH, "/api/tools/login"]);

function remember(res: NextResponse, token: string) {
  res.cookies.set(ACCESS_COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: ACCESS_MAX_AGE,
  });
}

function safeDecode(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

/** True for a single tool page or its files, not for the /tools index. */
function isToolPage(pathname: string): boolean {
  if (!pathname.startsWith("/tools/")) return false;
  const rest = pathname.slice("/tools/".length);
  return rest.length > 0 && rest !== "index.html";
}

export async function middleware(req: NextRequest) {
  const password = toolsPassword();
  const pathname = safeDecode(req.nextUrl.pathname);

  if (OPEN_PATHS.has(pathname) || isToolPage(pathname)) return NextResponse.next();
  if (await hasAccess(req.headers.get("cookie"), password)) {
    // Keep the saved login: renew the cookie on every visit so it never runs out.
    const res = NextResponse.next();
    remember(res, await accessToken(password));
    return res;
  }

  // A valid link from before this change carried ?k=; accept it once, then clean the URL.
  const key = req.nextUrl.searchParams.get("k");
  if (password && key) {
    const expected = await accessToken(password);
    if (key === expected) {
      const clean = req.nextUrl.clone();
      clean.searchParams.delete("k");
      const res = NextResponse.redirect(clean);
      remember(res, expected);
      return res;
    }
  }

  // The root goes to the /tools landing page.
  if (pathname === "/") {
    const landing = req.nextUrl.clone();
    landing.pathname = "/tools";
    landing.search = "";
    return NextResponse.redirect(landing);
  }

  // The /tools landing page shows the lock page at the same URL.
  if (pathname === "/tools" || pathname === "/tools/" || pathname === "/tools/index.html") {
    const lock = req.nextUrl.clone();
    lock.pathname = UNLOCK_PATH;
    lock.search = "";
    return NextResponse.rewrite(lock);
  }

  const unlock = req.nextUrl.clone();
  unlock.pathname = UNLOCK_PATH;
  unlock.search = "";
  unlock.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(unlock);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
