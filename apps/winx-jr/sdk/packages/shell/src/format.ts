// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Formato regional por locale (ADR-0067 §EXP-8.4) con Intl. Sin red ni deps.

import { localeTag, type Locale } from "./i18n.tsx";

export function formatDate(date: Date, locale: Locale, opts?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(localeTag(locale), opts ?? { dateStyle: "medium" }).format(date);
}

export function formatTime(date: Date, locale: Locale, opts?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(localeTag(locale), opts ?? { timeStyle: "short" }).format(date);
}

export function formatNumber(value: number, locale: Locale, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(localeTag(locale), opts).format(value);
}
