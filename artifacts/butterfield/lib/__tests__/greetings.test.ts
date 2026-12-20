import { describe, expect, it } from 'vitest';
import { hasAvailableFreeCoffee } from '../greetings';

describe('home reward greeting eligibility', () => {
  it('requires an actual available free-coffee reward', () => {
    expect(hasAvailableFreeCoffee(0)).toBe(false);
    expect(hasAvailableFreeCoffee(null)).toBe(false);
    expect(hasAvailableFreeCoffee(undefined)).toBe(false);
    expect(hasAvailableFreeCoffee(-1)).toBe(false);
    expect(hasAvailableFreeCoffee(1)).toBe(true);
  });
});
