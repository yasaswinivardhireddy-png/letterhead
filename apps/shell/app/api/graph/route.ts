import { log, reason, traceId } from "@letterhead/node";
import { forwardOperation } from "../../../lib/backend";
import { isSameOrigin, refuse } from "../../../lib/same-origin";
import { readSession } from "../../../lib/session";

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403, "other origin");
  const session = await readSession();
  if (!session) return refuse(401, "signed out");
  const { id, variables } = (await request.json().catch(() => ({}))) as { id?: unknown; variables?: unknown };
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) return refuse(400, "operation id expected");
  try {
    return Response.json(await forwardOperation(session, id, variables));
  } catch (error) {
    log("error", "operation failed", { reason: reason(error) });
    return Response.json({ reference: traceId() }, { status: 503 });
  }
}
