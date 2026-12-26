/** "14:05" → "2:05 pm" */
export function formatTime12(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
}

/**
 * Reads a typed time such as "7", "730", "7:30pm" or "19:30" into HH:MM.
 * A 1–12 hour without am/pm keeps the am/pm of `current`. Returns null if unreadable.
 */
export function parseTimeInput(text: string, current: string): string | null {
  const clean = text.toLowerCase().replace(/[\s]/g, '').replace(/(\d)\.(\d)/, '$1:$2').replace(/\./g, '');
  const match = /^(?:(\d{1,2}):(\d{2})|(\d{1,2}?)(\d{2})|(\d{1,2}))(a|am|p|pm)?$/.exec(clean);
  if (!match) return null;
  let hour = Number(match[1] ?? match[3] ?? match[5]);
  const minute = Number(match[2] ?? match[4] ?? 0);
  const suffix = match[6]?.[0];
  if (hour > 23 || minute > 59) return null;
  if (suffix) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (suffix === 'p' ? 12 : 0);
  } else if (hour >= 1 && hour <= 12) {
    hour = (hour % 12) + (Number(current.split(':')[0]) >= 12 ? 12 : 0);
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
