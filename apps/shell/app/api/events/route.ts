/** Real-user monitoring. The browser says what happened; who it was and which variant they saw is decided here. */
import { assign } from "@letterhead/experiments";
import { Histogram, register } from "prom-client";
import type { Event } from "../../../../control/src/server.ts";
import type { BrowserEvent } from "../../../components/events";
import { liveReleases, sendEvents } from "../../../lib/backend";
import { isSameOrigin, refuse } from "../../../lib/same-origin";
import { pseudonym, readSession } from "../../../lib/session";

const histogram = (name: string, help: string, labelNames: string[], buckets: number[]): Histogram =>
  (register.getSingleMetric(name) as Histogram | undefined) ?? new Histogram({ name, help, labelNames, buckets });
const seconds = histogram("web_vital_seconds", "What users experienced", ["name", "page"], [0.1, 0.2, 0.5, 1, 1.5, 2, 2.5, 4, 6, 10]);
const shift = histogram("web_vital_layout_shift", "How much the page jumped", ["page"], [0.01, 0.05, 0.1, 0.25, 0.5]);
const PAGES = ["profile", "payouts", "activity"];

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403, "other origin");
  const session = await readSession();
  if (!session) return refuse(401, "signed out");
  const received = (await request.json().catch(() => null)) as BrowserEvent[] | null;
  if (!Array.isArray(received) || received.length > 30) return refuse(400, "up to 30 events expected");
  const { experiments } = await liveReleases();
  const unit = pseudonym(session.userId);
  sendEvents(received.flatMap((event): Event[] => {
    if (event.kind === "view") return [{ kind: "view", app: String(event.app), version: String(event.version), failed: event.failed === true, session: pseudonym(session.sid) }];
    if (event.kind === "goal") return [{ kind: "goal", goal: String(event.goal).slice(0, 40), unit }];
    if (event.kind === "exposure") {
      const experiment = experiments.find((e) => e.id === event.experiment);
      const assigned = experiment && assign(experiment, unit);
      return assigned?.enrolled ? [{ kind: "exposure", experiment: experiment!.id, unit, variant: assigned.variant }] : [];
    }
    if (event.kind === "vital" && PAGES.includes(event.page) && Number.isFinite(event.value) && event.value >= 0) {
      if (event.name === "CLS") shift.observe({ page: event.page }, event.value);
      else if (event.name === "LCP" || event.name === "INP") seconds.observe({ name: event.name, page: event.page }, event.value / 1000);
    }
    return [];
  }));
  return new Response(null, { status: 204 });
}
