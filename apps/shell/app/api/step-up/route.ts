import { log, reason, traceId } from "@letterhead/node";
import { verifyCode } from "../../../lib/backend";
import { isSameOrigin, refuse } from "../../../lib/same-origin";
import { readSession, writeSession } from "../../../lib/session";

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403, "other origin");
  const session = await readSession();
  if (!session) return refuse(401, "signed out");
  const { code } = (await request.json().catch(() => ({}))) as { code?: unknown };
  try {
    const result = await verifyCode(session, String(code ?? ""));
    if (result === "ok") await writeSession({ ...session, steppedUpAt: Math.floor(Date.now() / 1000) });
    return Response.json({ result });
  } catch (error) {
    log("error", "code not checked", { reason: reason(error) });
    return Response.json({ reference: traceId() }, { status: 503 });
  }
}
