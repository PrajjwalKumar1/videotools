// Lock for the /tools hub, shared by the middleware and /api/tools/login.
//
// The hub is the only page behind the password. Tool pages open by their own
// link, so a link you send works for anyone and shows them just that tool.
// The browser keeps a cookie whose value is an HMAC of the password, so the
// password itself never travels and the cookie cannot be guessed.

export const ACCESS_COOKIE = "tools_access";

/** The cookie lasts 400 days (the browser maximum) and is renewed on every visit. */
export const ACCESS_MAX_AGE = 60 * 60 * 24 * 400;

const encoder = new TextEncoder();
const SCOPE = "tools-hub";

/** Empty means locked for everyone: the hub stays shut until a password is set. */
export function toolsPassword(): string {
  return (process.env.TOOLS_PASSWORD ?? "").trim();
}

export function isLocked(): boolean {
  return toolsPassword().length > 0;
}

/** Compares two strings without leaking how many characters match. */
export function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function passwordMatches(value: string, password = toolsPassword()): boolean {
  return password.length > 0 && sameSecret(value, password);
}

/** Cookie value for a given password. Stable, so the login lasts as long as the password. */
export async function accessToken(password = toolsPassword()): Promise<string> {
  if (!password) return "";
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(SCOPE));
  return Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** True when the request carries the cookie for the current password. */
export async function hasAccess(cookieHeader: string | null, password = toolsPassword()): Promise<boolean> {
  if (!password) return false;
  const value = (cookieHeader ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${ACCESS_COOKIE}=`))
    ?.slice(ACCESS_COOKIE.length + 1);
  if (!value) return false;
  return sameSecret(value, await accessToken(password));
}
