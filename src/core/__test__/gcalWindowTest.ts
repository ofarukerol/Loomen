import assert from "node:assert/strict";
import { test } from "node:test";
import {
  gcalEventDays,
  gcalEventNamesByDay,
  gcalPullWindow,
  gcalTaskEvents,
  gcalUpcomingEvents,
  gcalWindowContainsMonth,
  shouldRefreshGcal,
} from "../gcalWindow";
import type { GEvent } from "../google";

function event(summary: string, start: string | Date, end: string | Date): GEvent {
  return {
    id: summary,
    summary,
    start: typeof start === "string" ? start : start.toISOString(),
    end: typeof end === "string" ? end : end.toISOString(),
    all_day: typeof start === "string",
    html_link: null,
    loomen: false,
    description: null,
  };
}

test("alma aralığı yıl sınırını aşar ve 90. günün tamamını kapsar", () => {
  const window = gcalPullWindow(new Date(2026, 0, 10, 16));
  assert.deepEqual(window, {
    timeMin: new Date(2025, 11, 1).toISOString(),
    timeMax: new Date(2026, 3, 11).toISOString(),
  });
  assert.equal(gcalWindowContainsMonth(window, { y: 2025, m: 11 }), true);
  assert.equal(gcalWindowContainsMonth(window, { y: 2026, m: 2 }), true);
  assert.equal(gcalWindowContainsMonth(window, { y: 2026, m: 3 }), false);
  assert.equal(gcalWindowContainsMonth(window, { y: 2025, m: 10 }), false);
});

test("eklenen geçmiş ve gelecek aylar tam ay olarak alınır", () => {
  const past = { y: 2025, m: 6 };
  const future = { y: 2026, m: 3 };
  const window = gcalPullWindow(new Date(2026, 0, 10), [past, future]);
  assert.deepEqual(window, {
    timeMin: new Date(2025, 6, 1).toISOString(),
    timeMax: new Date(2026, 4, 1).toISOString(),
  });
  assert.equal(gcalWindowContainsMonth(window, past), true);
  assert.equal(gcalWindowContainsMonth(window, future), true);
});

test("tüm gün etkinliği yerel günleri kapsar ve bitiş tarihini dışarıda bırakır", () => {
  assert.deepEqual(gcalEventDays(event("Gezi", "2024-02-28", "2024-03-02")), [
    "2024-02-28", "2024-02-29", "2024-03-01",
  ]);
  assert.deepEqual(gcalEventDays(event("Geçersiz", "2026-02-30", "2026-03-03")), []);
  assert.deepEqual(gcalEventDays(event("Ters aralık", "2026-03-03", "2026-03-02")), []);
});

test("saatli etkinlik yerel gece yarısında biterse ertesi gün işaretlenmez", () => {
  const start = new Date(2026, 11, 30, 23);
  assert.deepEqual(gcalEventDays(event("Toplantı", start, new Date(2027, 0, 1))), [
    "2026-12-30", "2026-12-31",
  ]);
  assert.deepEqual(gcalEventDays(event("Toplantı", start, new Date(2027, 0, 1, 0, 1))), [
    "2026-12-30", "2026-12-31", "2027-01-01",
  ]);
});

test("çok uzun etkinliğin gün dökümü 366 günle sınırlanır", () => {
  const days = gcalEventDays(event("Uzun etkinlik", "2024-01-01", "2026-01-01"));
  assert.equal(days.length, 366);
  assert.equal(days.at(-1), "2024-12-31");
});

test("yaz saati geçişinde takvim günleri atlanmaz", () => {
  const start = new Date(2026, 2, 7, 23);
  const end = new Date(2026, 2, 10);
  assert.deepEqual(gcalEventDays(event("Geçiş", start, end)), [
    "2026-03-07", "2026-03-08", "2026-03-09",
  ]);
});

test("seçilen ayda çok günlü etkinliğin ve aynı gündeki diğer etkinliğin adı bulunur", () => {
  const events = [
    event("Gezi", "2026-11-30", "2026-12-03"),
    event("Toplantı", new Date(2026, 11, 2, 13), new Date(2026, 11, 2, 14)),
    event("Başka ay", "2026-11-28", "2026-12-01"),
  ];
  assert.deepEqual(gcalEventNamesByDay(events, { y: 2026, m: 11 }), new Map([
    [1, ["Gezi"]],
    [2, ["Gezi", "Toplantı"]],
  ]));
});

test("yaklaşan etkinlikler bitmemiştir, başlangıca göre sıralanır ve sayıca sınırlanmaz", () => {
  const now = new Date(2026, 11, 15, 12);
  const ongoing = event("Sürüyor", "2026-12-14", "2026-12-16");
  const next = Array.from({ length: 24 }, (_, index) => {
    const day = 16 + index;
    return event(`Etkinlik ${index}`, new Date(2026, 11, day, 13), new Date(2026, 11, day, 14));
  });
  const boundary = event("30. gün", new Date(2027, 0, 14, 23), new Date(2027, 0, 15));
  const past = event("Bitti", new Date(2026, 11, 15, 10), now);
  const tooFar = event("31. gün", "2027-01-15", "2027-01-16");
  const expected = [ongoing, ...next, boundary];
  assert.deepEqual(gcalUpcomingEvents([past, tooFar, ...expected.slice().reverse()], now), expected);
});

test("süresiz etkinlik kendi gününde ve yaklaşanlarda görünür", () => {
  const at = new Date(2026, 11, 16);
  const instant = event("Anlık", at, at);
  assert.deepEqual(gcalEventDays(instant), ["2026-12-16"]);
  assert.deepEqual(gcalUpcomingEvents([instant], new Date(2026, 11, 15, 12)), [instant]);
  assert.deepEqual(gcalTaskEvents([instant], new Date(2026, 11, 16, 18)), [instant]);
});

test("30 günden sonra başlayan etkinlik takvim maddesi üretmez", () => {
  const now = new Date(2026, 11, 15, 12);
  const last = event("30. gün", "2027-01-14", "2027-01-15");
  const far = event("Uzak ay", "2027-12-01", "2027-12-02");
  const tooFar = event("31. gün", "2027-01-15", "2027-01-16");
  assert.deepEqual(gcalTaskEvents([last, tooFar, far], now), [last]);
});

test("bugünden önce tamamlanan etkinlikler takvim maddesi üretmez", () => {
  const now = new Date(2026, 11, 15, 12);
  const previousDay = event("Dün", "2026-12-14", "2026-12-15");
  const endedToday = event("Bugün bitti", new Date(2026, 11, 14, 23), new Date(2026, 11, 15, 1));
  const today = event("Bugün", "2026-12-15", "2026-12-16");
  const future = event("Yarın", "2026-12-16", "2026-12-17");
  assert.deepEqual(gcalTaskEvents([previousDay, endedToday, today, future], now), [
    endedToday, today, future,
  ]);
});

test("ilk deneme hemen, sonraki deneme en az 60 saniye sonra yapılır", () => {
  const last = new Date(2026, 11, 15, 12).getTime();
  assert.equal(shouldRefreshGcal(null, last), true);
  assert.equal(shouldRefreshGcal(last, last + 59_999), false);
  assert.equal(shouldRefreshGcal(last, last + 60_000), true);
});
