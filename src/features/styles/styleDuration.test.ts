import { expect, it } from 'vitest';
import { durationMinutes, durationSeconds } from './styleDuration';
it.each([
  ['20', 1200],
  ['2.5', 150],
  ['0.5', 30],
  ['', null],
])('converts %s minutes to seconds', (minutes, seconds) =>
  expect(durationSeconds(minutes)).toBe(seconds),
);
it.each(['0', '-1', '0.001', '1.001', '40000000', 'Infinity'])(
  'rejects invalid duration %s',
  (value) => expect(durationSeconds(value)).toBeNaN(),
);
it('round-trips a saved duration that is not an exact number of minutes', () =>
  expect(durationSeconds(durationMinutes(125))).toBe(125));
