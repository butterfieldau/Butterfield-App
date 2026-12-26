import { describe, expect, it } from 'vitest';
import { formatTime12, parseTimeInput } from '../timeInput';

describe('parseTimeInput', () => {
  it.each([
    ['7', '09:00', '07:00'], ['5', '17:00', '17:00'], ['730', '09:00', '07:30'], ['1130', '09:00', '11:30'],
    ['7:30pm', '09:00', '19:30'], ['7.30 p.m.', '09:00', '19:30'], ['12am', '09:00', '00:00'], ['12pm', '09:00', '12:00'],
    ['19:45', '09:00', '19:45'], ['12', '17:00', '12:00'], ['0', '09:00', '00:00'],
  ])('reads %s', (text, current, expected) => expect(parseTimeInput(text, current)).toBe(expected));

  it.each(['', 'abc', '25', '7:75', '13pm', '7:3'])('rejects "%s"', text => expect(parseTimeInput(text, '09:00')).toBeNull());

  it('formats for display', () => {
    expect(formatTime12('00:05')).toBe('12:05 am');
    expect(formatTime12('14:00')).toBe('2:00 pm');
  });
});
