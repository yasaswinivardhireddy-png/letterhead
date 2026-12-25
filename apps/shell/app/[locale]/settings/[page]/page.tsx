import type { Locale } from "@letterhead/i18n";
import { log, reason, traceId } from "@letterhead/node";
import { RequestFailed } from "@letterhead/sdk/contract";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { preload } from "react-dom";
import { type BrowserRelease, fileUrl } from "../../../../components/federation-urls";
import { Problem } from "../../../../components/problem";
import { Remote } from "../../../../components/remote";
import type { Manifest } from "../../../../lib/backend";
import { type Rendered, renderRemote } from "../../../../lib/remotes";
import { requireSession } from "../../../../lib/session";
import { text } from "../../../../lib/text";

const pick = ({ app, version, entry, css, integrity }: Manifest): BrowserRelease => ({ app, version, entry, css, integrity });

export default async function Page({ params }: { params: Promise<{ locale: string; page: string }> }) {
  const { page, ...rest } = await params;
  const locale = rest.locale as Locale;
  if (page !== "profile" && page !== "payouts") notFound();
  const session = await requireSession(locale);
  const { t } = text(locale);
  const nonce = (await headers()).get("x-nonce") ?? "";
  let rendered: Rendered;
  try {
    rendered = await renderRemote(page, session, locale);
  } catch (error) {
    if (!(error instanceof RequestFailed)) log("error", "page failed", { page, reason: reason(error) });
    return <Problem locale={locale} title={t(`nav.${page}`)} />;
  }
  const { html, props, release, fallback } = rendered;
  for (const file of [release.entry, ...release.preload]) preload(fileUrl(release, file), { as: "script", nonce, crossOrigin: "anonymous", integrity: release.integrity[file] ?? "" });
  return (
    <>
      <link rel="stylesheet" href={fileUrl(release, release.css)} integrity={release.integrity[release.css]} precedence="remote" />
      <h1>{t(`nav.${page}`)}</h1>
      <p className="intro">{t(`${page}.intro`)}</p>
      <Remote html={html} props={props} release={pick(release)} fallback={fallback && pick(fallback)}
        unavailable={{ title: t("unavailable.title"), text: t("unavailable.text", { reference: traceId() }) }} />
    </>
  );
}
