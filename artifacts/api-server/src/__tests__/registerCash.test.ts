import { describe, expect, it } from 'vitest';
import { dbUtcToIso, roundCashToNearestFiveCents } from '../lib/registers.js';

describe('register cash rules', () => {
  it('rounds cash to the nearest 5 cents', () => {
    expect([1000, 1001, 1002, 1003, 1007, 1008, 17209].map(roundCashToNearestFiveCents))
      .toEqual([1000, 1000, 1000, 1005, 1005, 1010, 17210]);
  });

  it('reads zone-less database timestamps as UTC, including across daylight saving', () => {
    expect(dbUtcToIso('2026-12-23 11:08:00')).toBe('2026-12-23T11:08:00.000Z');
    expect(dbUtcToIso('2026-06-23 11:08:00.5')).toBe('2026-06-23T11:08:00.500Z');
    expect(dbUtcToIso('2026-12-23 11:08:00+00')).toBe('2026-12-23T11:08:00.000Z');
  });
});
