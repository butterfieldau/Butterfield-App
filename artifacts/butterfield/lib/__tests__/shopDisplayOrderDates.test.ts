import { describe, expect, it } from 'vitest';
import { matchesShopDisplayOrderDate, sydneyDateKey } from '../shopDisplayOrderDates';

describe('shop display Sydney order dates', () => {
  const now = new Date('2026-10-14T22:00:00Z'); // 9am Thursday in Sydney
  const selected = new Date(2026, 9, 15);
  it('includes morning Sydney orders even though their UTC date is yesterday', () => {
    expect(matchesShopDisplayOrderDate('2026-10-14T20:46:33Z', 'today', now, selected)).toBe(true);
    expect(sydneyDateKey('2026-10-14T20:46:33Z')).toBe('2026-10-15');
  });
  it('uses Sydney midnight, not the device timezone', () => {
    expect(matchesShopDisplayOrderDate('2026-10-14T12:59:59Z', 'today', now, selected)).toBe(false);
    expect(matchesShopDisplayOrderDate('2026-10-14T13:00:00Z', 'today', now, selected)).toBe(true);
  });
  it('keeps the week Monday to Sunday in Sydney', () => {
    expect(matchesShopDisplayOrderDate('2026-10-11T13:00:00Z', 'week', now, selected)).toBe(true);
    expect(matchesShopDisplayOrderDate('2026-10-11T12:59:59Z', 'week', now, selected)).toBe(false);
    expect(matchesShopDisplayOrderDate('2026-10-18T13:00:00Z', 'week', now, selected)).toBe(false);
  });
  it('matches the calendar day chosen by the user', () => {
    expect(matchesShopDisplayOrderDate('2026-10-14T20:46:33Z', 'date', now, selected)).toBe(true);
    expect(matchesShopDisplayOrderDate('2026-10-13T20:46:33Z', 'date', now, selected)).toBe(false);
  });
  it('handles the daylight-saving transition without adding 24-hour offsets', () => {
    const dstNow = new Date('2026-10-03T22:00:00Z');
    expect(matchesShopDisplayOrderDate('2026-10-03T14:00:00Z', 'today', dstNow, selected)).toBe(true);
    expect(matchesShopDisplayOrderDate('2026-10-03T13:59:59Z', 'today', dstNow, selected)).toBe(false);
  });
});
