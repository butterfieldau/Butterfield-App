import { describe, expect, it } from 'vitest';
import { sydneyToInstant } from '../appSpecials';
describe('Sydney special windows', () => {
  it('converts winter and summer regardless of device timezone', () => {
    expect(sydneyToInstant('2026-07-04','09:00')).toEqual({ ok: true, iso: '2026-07-03T23:00:00.000Z' });
    expect(sydneyToInstant('2026-10-10','09:00')).toEqual({ ok: true, iso: '2026-10-09T22:00:00.000Z' });
  });
  it('rejects nonexistent dates and skipped/repeated DST hours', () => {
    expect(sydneyToInstant('2026-10-04','02:30').ok).toBe(false);
    expect(sydneyToInstant('2026-04-05','02:30').ok).toBe(false);
    expect(sydneyToInstant('2026-02-30','09:00').ok).toBe(false);
  });
});
