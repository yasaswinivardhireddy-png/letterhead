/** Stands in for the company's sign-in service: picks one of the demo users. Only exists if DEMO=1. */
import { randomUUID } from "node:crypto";
import { isLocale } from "@letterhead/i18n";
import { isSameOrigin, refuse } from "../../../lib/same-origin";
import { writeSession } from "../../../lib/session";

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403, "other origin");
  const form = await request.formData();
  const locale = String(form.get("locale"));
  if (!isLocale(locale)) return refuse(400, "unknown locale");
  const user = form.get("user");
  if (user !== null && process.env.DEMO !== "1") return refuse(404, "not found");
  const [userId, merchantId] = String(user ?? "").split("|");
  await writeSession(userId && merchantId ? { userId, merchantId, sid: randomUUID(), steppedUpAt: 0 } : null);
  return new Response(null, { status: 303, headers: { location: `/${locale}/${user ? "settings/profile" : "sign-in"}` } });
}
