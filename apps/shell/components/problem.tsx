import type { Locale } from "@letterhead/i18n";
import { traceId } from "@letterhead/node";
import { headers } from "next/headers";
import { answerWith } from "../lib/status";
import { text } from "../lib/text";

/** Replaces a page whose data could not be loaded. The reference is the trace id, so support finds this very request. */
export async function Problem({ locale, title }: { locale: Locale; title: string }) {
  answerWith(503);
  const { t, rich } = text(locale);
  return (
    <>
      <h1>{title}</h1>
      <div className="k-notice" data-tone="bad" role="alert">
        <p><strong>{t("error.title")}</strong></p>
        <p>{t("error.text")}</p>
        <p>{rich("error.reference", { reference: traceId() }, (_, children, i) => <code key={i}>{children}</code>)}</p>
        <p><a href={(await headers()).get("x-path") ?? "/"}>{t("tryAgain")}</a></p>
      </div>
    </>
  );
}
