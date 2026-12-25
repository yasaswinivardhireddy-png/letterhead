/**
 * Service level objectives as code. `npm run slo` turns them into Prometheus rules, alerts and a Grafana dashboard, so
 * the three can never disagree. ops/slo.test.yaml proves when the alerts fire and when they stay quiet.
 *
 * Alerts follow the multi-window, multi-burn-rate method of the Google SRE workbook: they ask how fast the error budget
 * is being used up. The short window makes an alert stop soon after the problem does.
 */
import { writeFileSync } from "node:fs";

interface Slo {
  name: string;
  promise: string;
  /** Target in percent over 30 days. */
  objective: number;
  /** PromQL for the rate of bad and of all events. $window is replaced. */
  bad: string;
  all: string;
  runbook: string;
}

const pages = 'service="shell",route=~"settings/.+"';
export const SLOS: Slo[] = [
  { name: "pages-work", promise: "Settings pages open without an error", objective: 99.9, runbook: "pages-fail",
    bad: `sum(rate(http_request_seconds_count{${pages},status=~"5.."}[$window]))`, all: `sum(rate(http_request_seconds_count{${pages}}[$window]))` },
  { name: "pages-fast", promise: "The server answers within half a second", objective: 99, runbook: "pages-slow",
    bad: `sum(rate(http_request_seconds_count{${pages}}[$window])) - sum(rate(http_request_seconds_bucket{${pages},le="0.5"}[$window]))`, all: `sum(rate(http_request_seconds_count{${pages}}[$window]))` },
  { name: "saves-work", promise: "A valid change is saved at the first attempt", objective: 99.9, runbook: "saves-fail",
    bad: 'sum(rate(settings_changes_total{outcome="Failed"}[$window]))', all: 'sum(rate(settings_changes_total{outcome=~"Saved|Failed"}[$window]))' },
  { name: "fast-for-users", promise: "The main content is visible within 2.5 seconds, measured in real browsers", objective: 90, runbook: "slow-for-users",
    bad: 'sum(rate(web_vital_seconds_count{name="LCP"}[$window])) - sum(rate(web_vital_seconds_bucket{name="LCP",le="2.5"}[$window]))', all: 'sum(rate(web_vital_seconds_count{name="LCP"}[$window]))' },
  { name: "releases-work", promise: "Users get the stable micro-frontends in working order", objective: 99.5, runbook: "releases-fail",
    bad: 'sum(rate(remote_views_total{release="stable",outcome="failed"}[$window]))', all: 'sum(rate(remote_views_total{release="stable"}[$window]))' },
];

/** burn: how many times faster than allowed. 14.4 uses 2% of the monthly budget in one hour. */
const ALERTS = [
  { burn: 14.4, long: "1h", short: "5m", severity: "page", for: "1m" },
  { burn: 6, long: "6h", short: "30m", severity: "page", for: "5m" },
  { burn: 1, long: "3d", short: "6h", severity: "ticket", for: "1h" },
];
/** Below this, a single error would look like an outage. */
const MIN_EVENTS_PER_SECOND = 0.05;

const WINDOWS = [...new Set(ALERTS.flatMap((a) => [a.short, a.long]))];
const quote = (text: string): string => JSON.stringify(text);
const at = (query: string, window: string): string => query.replaceAll("$window", window);

function rules(): string {
  const lines = ["# Written by ops/slo.ts. Do not edit.", "groups:"];
  for (const slo of SLOS) {
    const budget = 1 - slo.objective / 100;
    lines.push(`  - name: slo-${slo.name}`, "    rules:");
    for (const window of WINDOWS) {
      // "or vector(0)": no failures at all means there is no time series for them yet.
      lines.push(`      - record: slo:errors:ratio_${window}`, `        labels: { slo: ${slo.name} }`, `        expr: ${quote(`((${at(slo.bad, window)}) or vector(0)) / (${at(slo.all, window)} > 0)`)}`);
    }
    lines.push(`      - record: slo:events:rate_1h`, `        labels: { slo: ${slo.name} }`, `        expr: ${quote(at(slo.all, "1h"))}`);
    for (const { burn, long, short, severity, for: wait } of ALERTS) {
      const above = (window: string) => `slo:errors:ratio_${window}{slo="${slo.name}"} > ${Number((burn * budget).toFixed(6))}`;
      lines.push(`      - alert: ErrorBudgetBurns`, `        expr: ${quote(`${above(long)} and ${above(short)} and slo:events:rate_1h{slo="${slo.name}"} > ${MIN_EVENTS_PER_SECOND}`)}`, `        for: ${wait}`,
        `        labels: { severity: ${severity}, slo: ${slo.name}, window: ${quote(long)} }`,
        "        annotations:", `          summary: ${quote(`${slo.promise}: failing ${burn} times faster than the objective of ${slo.objective}% allows`)}`,
        `          description: ${quote(`{{ $value | humanizePercentage }} failed over ${long}.`)}`, `          runbook: docs/runbook.md#${slo.runbook}`);
    }
  }
  lines.push("  - name: causes", "    rules:",
    "      - alert: ReleaseRolledBack", `        expr: ${quote('increase(rollout_decisions_total{decision="roll back"}[15m]) > 0')}`, "        labels: { severity: ticket }",
    "        annotations: { summary: \"{{ $labels.app }}: a new release was rolled back automatically. Users are fine, the release needs a look.\", runbook: docs/runbook.md#release-rolled-back }",
    "      - alert: RiskServiceUnavailable", `        expr: ${quote('sum(rate(risk_calls_total{outcome!="ok"}[10m])) / sum(rate(risk_calls_total[10m])) > 0.2')}`, "        for: 10m", "        labels: { severity: ticket }",
    "        annotations: { summary: \"Changes wait for people because the risk service does not answer.\", runbook: docs/runbook.md#risk-service-unavailable }");
  return `${lines.join("\n")}\n`;
}

function dashboard(): object {
  let id = 0;
  const panel = (title: string, type: string, [x, y, w, h]: number[], targets: [string, string][], unit: string, more: object = {}) => ({
    id: ++id, title, type, gridPos: { x, y, w, h }, datasource: { type: "prometheus", uid: "prometheus" }, targets: targets.map(([expr, legendFormat], i) => ({ refId: String.fromCharCode(65 + i), expr, legendFormat })),
    fieldConfig: { defaults: { unit, ...more }, overrides: [] }, options: type === "stat" ? { reduceOptions: { calcs: ["lastNotNull"] }, colorMode: "background" } : { legend: { displayMode: "list", placement: "bottom" } } });
  const steps = [{ color: "red", value: null }, { color: "orange", value: 0 }, { color: "green", value: 0.25 }];
  return {
    uid: "letterhead", title: "Letterhead: are merchants able to manage their settings?", schemaVersion: 39, refresh: "30s", time: { from: "now-6h", to: "now" }, tags: ["slo"],
    panels: [
      ...SLOS.map((slo, i) => panel(`${slo.promise} (${slo.objective}%)`, "stat", [(i % 5) * 4.8, 0, 4.8, 5].map(Math.floor),
        [[`1 - slo:errors:ratio_3d{slo="${slo.name}"} / ${Number((1 - slo.objective / 100).toFixed(6))}`, "budget left"]], "percentunit", { thresholds: { mode: "absolute", steps } })),
      panel("How fast the error budget burns (1 = just sustainable)", "timeseries", [0, 5, 24, 8], SLOS.map((slo) => [`slo:errors:ratio_1h{slo="${slo.name}"} / ${Number((1 - slo.objective / 100).toFixed(6))}`, slo.name]), "none"),
      panel("Page answers, 50th and 99th percentile", "timeseries", [0, 13, 12, 8], [0.5, 0.99].map((q) => [`histogram_quantile(${q}, sum by (le) (rate(http_request_seconds_bucket{${pages}}[5m])))`, `p${q * 100}`]), "s"),
      panel("What users experience, 75th percentile", "timeseries", [12, 13, 12, 8], ["LCP", "INP"].map((name) => [`histogram_quantile(0.75, sum by (le) (rate(web_vital_seconds_bucket{name="${name}"}[15m])))`, name]), "s"),
      panel("Changes by result", "timeseries", [0, 21, 12, 8], [["sum by (outcome) (rate(settings_changes_total[5m]))", "{{outcome}}"]], "reqps"),
      panel("Share of sessions on a new release", "timeseries", [12, 21, 12, 8], [["rollout_canary_share", "{{app}}"]], "percentunit"),
    ],
  };
}

if (import.meta.main) {
  writeFileSync(new URL("generated/rules.yaml", import.meta.url), rules());
  writeFileSync(new URL("generated/dashboard.json", import.meta.url), `${JSON.stringify(dashboard(), null, 2)}\n`);
}
