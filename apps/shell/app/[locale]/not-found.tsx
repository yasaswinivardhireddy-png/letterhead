import { isLocale } from "@letterhead/i18n";
import { headers } from "next/headers";
import { text } from "../../lib/text";

export default async function NotFound() {
  const wanted = (await headers()).get("x-path")?.split("/")[1] ?? "";
  const locale = isLocale(wanted) ? wanted : "en";
  const { t } = text(locale);
  return <main className="sign-in"><h1>{t("notFound.title")}</h1><p><a href={`/${locale}/settings/profile`}>{t("notFound.back")}</a></p></main>;
}
