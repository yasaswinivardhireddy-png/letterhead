import type { Locale } from "@letterhead/i18n";
import { fetchJson } from "@letterhead/node";
import { text } from "../../../lib/text";

interface DemoUser { userId: string; merchantId: string; country: string; role: "OWNER" | "FINANCE" | "VIEWER"; name: string; business: string }

export default async function SignIn({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const { t } = text(locale);
  const users = process.env.DEMO === "1" ? await fetchJson<DemoUser[]>(`${process.env.GRAPH_URL}/demo-users`, { signal: AbortSignal.timeout(3000) }).catch(() => []) : [];
  const countries = new Intl.DisplayNames(locale === "en-XA" ? "en" : locale, { type: "region" });
  return (
    <main className="sign-in">
      <h1>{t("signIn.title")}</h1>
      <p className="intro">{t("signIn.text")}</p>
      <form action="/api/session" method="post">
        <input type="hidden" name="locale" value={locale} />
        {[...new Set(users.map((u) => u.country))].map((country) => (
          <section key={country}>
            <h2>{users.find((u) => u.country === country)!.business} · {countries.of(country)}</h2>
            <p className="k-actions">{users.filter((u) => u.country === country).map((user) => (
              <button key={user.userId} className="k-button" data-kind="quiet" type="submit" name="user" value={`${user.userId}|${user.merchantId}`}>{user.name}, {t(`role.${user.role}`)}</button>
            ))}</p>
          </section>
        ))}
      </form>
    </main>
  );
}
