import { LOCALES } from "@letterhead/i18n";
import { type NextRequest, NextResponse } from "next/server";

/** Sets the language and the security headers of every page. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (![...LOCALES, "en-XA"].includes(pathname.split("/")[1] ?? "")) {
    const wanted = (request.headers.get("accept-language") ?? "").split(",").map((part) => part.trim().slice(0, 2));
    const locale = wanted.find((language) => (LOCALES as readonly string[]).includes(language)) ?? "en";
    return NextResponse.redirect(new URL(`/${locale}${pathname === "/" ? "/settings/profile" : pathname}`, request.url));
  }
  const nonce = btoa(crypto.randomUUID());
  // Scripts run only if they carry this page's nonce, or were loaded by one that does. No inline handlers, no eval.
  const policy = [`default-src 'none'`, `script-src 'nonce-${nonce}' 'strict-dynamic'`, `style-src 'self' 'nonce-${nonce}'`, "img-src 'self' data:", "connect-src 'self'",
    "font-src 'self'", "manifest-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'"].join("; ");
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("x-path", pathname);
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  for (const [name, value] of Object.entries({
    "content-security-policy": policy, "x-content-type-options": "nosniff", "referrer-policy": "same-origin", "cross-origin-opener-policy": "same-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()", "strict-transport-security": "max-age=31536000", "cache-control": "private, no-store",
  })) response.headers.set(name, value);
  return response;
}
export const config = { matcher: "/((?!_next/|api/|mf/|favicon.ico|healthz|readyz).*)" };
