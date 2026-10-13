import { sydneyToInstant } from './appSpecials';

/** Existing date chips are device-local calendar dates; convert their calendar fields to Sydney instants. */
export function specialScheduledFor(type: string, pickupMode: string, date: Date | null, mins: number | null) {
  if (!date || (type === 'pickup' && pickupMode === 'asap') || type === 'table') return undefined;
  if (type === 'delivery') return date.toISOString();
  if (mins == null) return undefined;
  const pad = (n: number) => String(n).padStart(2, '0');
  const result = sydneyToInstant(`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`, `${pad(Math.floor(mins/60))}:${pad(mins%60)}`);
  return result.ok ? result.iso : undefined;
}
