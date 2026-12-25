# 8. A small message formatter of our own

## Context

Texts need plurals (Arabic has six forms), numbers, dates and emphasis. FormatJS is the standard, and good. But every
micro-frontend would bundle it.

## Options

`react-intl` (about 13 kB gzip per micro-frontend), `react-intl` shared like React (everybody upgrades together), or a small
formatter for the part of the syntax that we use.

## Decision

About 100 lines ([`format.ts`](../../packages/i18n/src/format.ts), {{FORMATTER}} gzip) on top of `Intl`, which all browsers have.
Messages use the standard ICU syntax, so translators and tools need nothing special and we can go back at any time.

To make writing our own defensible, [`check-messages.ts`](../../scripts/check-messages.ts) reads every message with the official
parser as well and fails if the two disagree. It also finds missing plural forms, lost placeholders and untranslated texts.
A test in a pseudo-language finds text that never went through translation.

## Consequences

We maintain 100 lines, and new syntax (such as `selectordinal`) needs work first. If we need more than two such additions,
we switch to FormatJS.
