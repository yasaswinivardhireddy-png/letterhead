import { rulesFor } from "@letterhead/core";
import type { Locale } from "@letterhead/i18n";
import { Problem } from "../../../../components/problem";
import { Frame, RecentActivity } from "../../../../generated";
import { askGraph } from "../../../../lib/backend";
import { requireSession } from "../../../../lib/session";
import { type ShellKey, text } from "../../../../lib/text";

/** Only shows data, so it is rendered on the server and needs no JavaScript. */
export default async function ActivityPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const session = await requireSession(locale);
  const { t } = text(locale);
  const answers = await Promise.all([askGraph(session, RecentActivity, {}), askGraph(session, Frame, {})]).catch(() => null);
  if (!answers) return <Problem locale={locale} title={t("nav.activity")} />;
  const [{ settings: { activity } }, { settings: { merchant } }] = answers;
  const { taxId, address, bank } = rulesFor(merchant.country);
  const labels = new Map([taxId, ...address, ...bank].map((rule) => [rule.id, rule.label]));
  const label = (field: string) => t((labels.get(field) ?? (["schedule", "confirmation"].includes(field) ? `activity.${field}` : `field.${field}`)) as ShellKey);
  const time = new Intl.DateTimeFormat(locale === "ar" ? "ar-AE-u-nu-latn" : locale === "en" || locale === "en-XA" ? "en-GB" : locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  return (
    <>
      <h1>{t("nav.activity")}</h1>
      <p className="intro">{t("activity.intro")}</p>
      {activity.length === 0 ? <p>{t("activity.empty")}</p> : (
        <ol className="activity">
          {activity.map((entry) => (
            <li key={entry.id}>
              <p><strong>{t(`action.${entry.action}`)}</strong></p>
              <p>{entry.fields.map(label).join(" · ")}</p>
              <p className="k-hint">{entry.actor} · <time dateTime={entry.at}>{time.format(new Date(entry.at))} UTC</time></p>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
