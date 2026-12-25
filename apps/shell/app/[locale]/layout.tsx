import { LOCALES, type Locale, direction, isLocale } from "@letterhead/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { text } from "../../lib/text";
import "../shell.css";

type Props = { params: Promise<{ locale: string }>; children: ReactNode };
export const dynamic = "force-dynamic";
export const viewport = { width: "device-width", initialScale: 1 };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? text(locale).t("app.name") : "Letterhead", icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect width='16' height='16' rx='3' fill='%230b57d0'/><path d='M5 3v10h6' stroke='white' stroke-width='2' fill='none'/></svg>" } };
}

export default async function Layout({ params, children }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale === "en-XA" ? "en" : locale} dir={direction(locale)}>
      <body data-app="shell">{children}</body>
    </html>
  );
}
export const generateStaticParams = (): { locale: Locale }[] => LOCALES.map((locale) => ({ locale }));
