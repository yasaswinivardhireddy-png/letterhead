import { LANGUAGE_NAMES, LOCALES, type Locale } from "@letterhead/i18n";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { Vitals } from "../../../components/vitals";
import { Frame } from "../../../generated";
import { askGraph } from "../../../lib/backend";
import { requireSession } from "../../../lib/session";
import { text } from "../../../lib/text";

const PAGES = ["profile", "payouts", "activity"] as const;

export default async function SettingsLayout({ params, children }: { params: Promise<{ locale: string }>; children: ReactNode }) {
  const locale = (await params).locale as Locale;
  const session = await requireSession(locale);
  const { t } = text(locale);
  const path = (await headers()).get("x-path") ?? "";
  const page = path.split("/")[3] ?? "profile";
  // The frame is nice to have. If it fails, the page below explains the problem.
  const frame = await askGraph(session, Frame, {}).then((answer) => answer.settings, () => null);
  return (
    <>
      <a className="skip" href="#main">{t("skip")}</a>
      <header className="top">
        <p className="brand">{frame?.profile.tradingName ?? t("app.name")}</p>
        {frame && <p className="who">{frame.viewer.name} · {t(`role.${frame.viewer.role}`)}</p>}
        <form action="/api/session" method="post"><input type="hidden" name="locale" value={locale} /><button className="k-button" data-kind="quiet" type="submit">{t("signOut")}</button></form>
      </header>
      <div className="columns">
        <nav aria-label={t("nav.label")}>
          <ul>{PAGES.map((name) => <li key={name}><a href={`/${locale}/settings/${name}`} aria-current={name === page ? "page" : undefined}>{t(`nav.${name}`)}</a></li>)}</ul>
        </nav>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
      <footer>
        <nav aria-label={t("language")}>
          <ul>{LOCALES.map((l) => <li key={l}><a href={path.replace(/^\/[^/]+/, `/${l}`)} hrefLang={l} lang={l} aria-current={l === locale ? "true" : undefined}>{LANGUAGE_NAMES[l]}</a></li>)}</ul>
        </nav>
      </footer>
      <Vitals page={page} />
    </>
  );
}
