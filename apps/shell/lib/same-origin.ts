/**
 * Refuses requests that another website made the browser send. The session cookie is SameSite=Lax, and JSON or a custom
 * header cannot be sent across origins without permission, so this is the third of three independent barriers.
 */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  return origin !== null && new URL(origin).host === request.headers.get("host");
}
export const refuse = (status: number, error: string): Response => Response.json({ error }, { status });
