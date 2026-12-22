import type { GEvent } from "./google";
import { isoToLocalDate, localISO } from "./vault/dayNav";

/** Ay numarası Date ile aynı biçimde sıfırdan başlar. */
export interface GcalMonth {
  y: number;
  m: number;
}

export interface GcalWindow {
  timeMin: string;
  timeMax: string;
}

/** Yerel takvim gününün başlangıcı. Gün kaydırma yaz saati geçişlerinden etkilenmez. */
function dayStart(date: Date, offset = 0): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

/** Google'ın üst sınırı hariçtir. +90. günün tamamını almak için ertesi günü kullan. */
export function gcalPullWindow(now: Date, extraMonths: readonly GcalMonth[] = []): GcalWindow {
  let min = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  let max = dayStart(now, 91).getTime();
  for (const { y, m } of extraMonths) {
    min = Math.min(min, new Date(y, m, 1).getTime());
    max = Math.max(max, new Date(y, m + 1, 1).getTime());
  }
  return { timeMin: new Date(min).toISOString(), timeMax: new Date(max).toISOString() };
}

export function gcalWindowContainsMonth(window: GcalWindow, { y, m }: GcalMonth): boolean {
  return new Date(y, m, 1).getTime() >= Date.parse(window.timeMin)
    && new Date(y, m + 1, 1).getTime() <= Date.parse(window.timeMax);
}

function eventSpan(event: GEvent): { start: number; end: number } | undefined {
  const parse = event.all_day
    ? (value: string) => isoToLocalDate(value)?.getTime() ?? NaN
    : Date.parse;
  const start = parse(event.start);
  const end = parse(event.end);
  // Süresiz etkinlik (başlangıç = bitiş) bir anlık sayılır; yoksa takvimde hiç görünmez.
  if (end >= start) return { start, end: Math.max(end, start + 1) };
}

/** Bitiş anı hariçtir. Gece yarısında biten etkinlik ertesi güne taşmaz. */
function* spanDays(start: number, end: number): Generator<Date> {
  let day = dayStart(new Date(start));
  for (let count = 0; count < 366 && day.getTime() < end; count++) {
    yield day;
    day = dayStart(day, 1);
  }
}

export function gcalEventDays(event: GEvent): string[] {
  const span = eventSpan(event);
  return span ? Array.from(spanDays(span.start, span.end), localISO) : [];
}

export function gcalEventNamesByDay(events: readonly GEvent[], { y, m }: GcalMonth): Map<number, string[]> {
  const names = new Map<number, string[]>();
  const monthStart = new Date(y, m, 1).getTime();
  const monthEnd = new Date(y, m + 1, 1).getTime();
  for (const event of events) {
    const span = eventSpan(event);
    if (!span || span.end <= monthStart || span.start >= monthEnd) continue;
    for (const day of spanDays(Math.max(span.start, monthStart), Math.min(span.end, monthEnd))) {
      const number = day.getDate();
      const titles = names.get(number);
      if (titles) titles.push(event.summary);
      else names.set(number, [event.summary]);
    }
  }
  return names;
}

/** Sürmekte olanları ve +30. gün dahil başlayacak etkinlikleri başlangıç sırasıyla döndürür. */
export function gcalUpcomingEvents(events: readonly GEvent[], now: Date): GEvent[] {
  const time = now.getTime();
  const limit = dayStart(now, 31).getTime();
  const upcoming: { start: number; event: GEvent }[] = [];
  for (const event of events) {
    const span = eventSpan(event);
    if (span && span.end > time && span.start < limit) upcoming.push({ start: span.start, event });
  }
  return upcoming.sort((a, b) => a.start - b.start).map(({ event }) => event);
}

/**
 * Takvim maddesi (sanal görev) üreten etkinlikler: bugünden önce bitmemiş, en geç +30. gün başlayan.
 * Açık ay uzak bir ay olsa da görev sayısı değişmez.
 */
export function gcalTaskEvents(events: readonly GEvent[], now: Date): GEvent[] {
  const today = dayStart(now).getTime();
  const limit = dayStart(now, 31).getTime();
  return events.filter((event) => {
    const span = eventSpan(event);
    return !!span && span.end > today && span.start < limit;
  });
}

export function shouldRefreshGcal(lastAttemptAt: number | null, now: number): boolean {
  return lastAttemptAt === null || now - lastAttemptAt >= 60_000;
}
