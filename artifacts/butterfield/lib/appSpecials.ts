// Shared helpers for customer-app specials. All date logic is pinned to Australia/Sydney,
// never the device time zone.
export const SYDNEY_TZ = 'Australia/Sydney';

export function fmtMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

type Wall = { y: number; m: number; d: number; h: number; mi: number };

const dtf = new Intl.DateTimeFormat('en-AU', {
  timeZone: SYDNEY_TZ, hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

function sydneyWall(ms: number): Wall {
  const parts = dtf.formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour') % 24, mi: get('minute') };
}

function offsetMs(ms: number): number {
  const w = sydneyWall(ms);
  return Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi) - Math.floor(ms / 60000) * 60000;
}

export type ParseResult = { ok: true; iso: string } | { ok: false; error: string };

/** Convert Sydney wall-clock date (YYYY-MM-DD) + time (HH:mm) to an ISO instant, validating DST edges. */
export function sydneyToInstant(date: string, time: string): ParseResult {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const tm = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!dm) return { ok: false, error: 'Date must be YYYY-MM-DD' };
  if (!tm) return { ok: false, error: 'Time must be HH:mm (24-hour)' };
  const w: Wall = { y: +dm[1], m: +dm[2], d: +dm[3], h: +tm[1], mi: +tm[2] };
  if (w.m < 1 || w.m > 12 || w.d < 1 || w.h > 23 || w.mi > 59) return { ok: false, error: 'Not a valid date or time' };
  const probe = new Date(Date.UTC(w.y, w.m - 1, w.d));
  if (probe.getUTCDate() !== w.d) return { ok: false, error: 'That day does not exist in the calendar' };
  const wall = Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi);
  const cands = Array.from(new Set([wall - offsetMs(wall - 86400000), wall - offsetMs(wall + 86400000)]));
  const valid = cands.filter(c => {
    const s = sydneyWall(c);
    return s.y === w.y && s.m === w.m && s.d === w.d && s.h === w.h && s.mi === w.mi;
  });
  if (valid.length === 0) return { ok: false, error: 'This time does not exist in Sydney (clocks skip forward). Pick another time.' };
  if (valid.length > 1) return { ok: false, error: 'This time happens twice in Sydney (clocks go back). Pick a time outside the repeated hour.' };
  return { ok: true, iso: new Date(valid[0]).toISOString() };
}

export function instantToSydneyInputs(iso: string): { date: string; time: string } {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return { date: '', time: '' };
  const w = sydneyWall(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return { date: `${w.y}-${p(w.m)}-${p(w.d)}`, time: `${p(w.h)}:${p(w.mi)}` };
}

const labelFmt = new Intl.DateTimeFormat('en-AU', {
  timeZone: SYDNEY_TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  timeZoneName: 'short',
});
export function formatSydney(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? iso : labelFmt.format(new Date(ms));
}

export function nowSydneyInputs(): { date: string; time: string } {
  return instantToSydneyInputs(new Date().toISOString());
}
