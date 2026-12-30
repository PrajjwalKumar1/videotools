// POST /api/tools/login — { password } opens the /tools hub.

import { NextResponse } from "next/server";
import { ApiError, handle, readJson } from "@/lib/api";
import { ACCESS_COOKIE, accessToken, isLocked, passwordMatches } from "@/lib/tools-access";

export const POST = handle(async (req) => {
  if (!isLocked()) throw new ApiError(400, "No password is set. Add TOOLS_PASSWORD to the environment first.");

  const body = await readJson<{ password?: unknown }>(req);
  const password = typeof body.password === "string" ? body.password : "";
  if (!passwordMatches(password)) throw new ApiError(401, "Wrong password");

  const res = NextResponse.json({ ok: true });
  // No maxAge: a session cookie only. It is not saved to disk, so a new visit asks for the password again.
  res.cookies.set(ACCESS_COOKIE, await accessToken(), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return res;
});
