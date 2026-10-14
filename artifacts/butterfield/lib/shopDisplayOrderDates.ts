type DateFilter = 'today' | 'week' | 'date';

export function sydneyDateKey(input: string | Date): string {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(input));
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

// Compare calendar days, not device-local midnight instants. A display may use
// UTC or another timezone even though all order dates belong to Sydney.
export function matchesShopDisplayOrderDate(
  timestamp: string,
  filter: DateFilter,
  now: Date,
  selectedDate: Date,
): boolean {
  const key = sydneyDateKey(timestamp);
  if (filter === 'today') return key === sydneyDateKey(now);
  if (filter === 'date') {
    const selectedKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
    return key === selectedKey;
  }
  const today = new Date(`${sydneyDateKey(now)}T00:00:00Z`);
  const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * 86_400_000;
  const orderDay = new Date(`${key}T00:00:00Z`).getTime();
  return orderDay >= monday && orderDay < monday + 7 * 86_400_000;
}
