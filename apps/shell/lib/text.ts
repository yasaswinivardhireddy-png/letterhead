import { type I18n, type Locale, type Messages, createI18n } from "@letterhead/i18n";
import type common from "../../../packages/sdk/messages/en.json";
import commonAr from "../../../packages/sdk/messages/ar.json";
import commonDe from "../../../packages/sdk/messages/de.json";
import commonEn from "../../../packages/sdk/messages/en.json";
import commonHi from "../../../packages/sdk/messages/hi.json";
import ar from "../messages/ar.json";
import de from "../messages/de.json";
import en from "../messages/en.json";
import hi from "../messages/hi.json";

const messages: Record<Locale, Messages> = { ar: { ...commonAr, ...ar }, de: { ...commonDe, ...de }, en: { ...commonEn, ...en }, hi: { ...commonHi, ...hi }, "en-XA": { ...commonEn, ...en } };
export type ShellKey = keyof typeof en | keyof typeof common;
export const text = (locale: Locale): I18n<ShellKey> => createI18n(locale, messages[locale] as Record<ShellKey, string>);
