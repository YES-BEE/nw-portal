import { expect, it } from 'vitest';
import { durationLabel, durationParts, durationSeconds } from './styleDuration';

it.each([
  ['1', '2', '30', 3750],
  ['2', '', '', 7200],
  ['', '2', '5', 125],
  ['', '1', '', 60],
  ['', '', '1', 1],
  ['0', '59', '59', 3599],
  ['596523', '14', '7', 2147483647],
  ['', '', '', null],
  [' ', ' ', ' ', null],
  [undefined, undefined, undefined, null],
])(
  'converts %s hours, %s minutes and %s seconds to %s seconds',
  (hours, minutes, seconds, total) => {
    expect(durationSeconds(hours, minutes, seconds)).toBe(total);
  },
);
it.each([
  ['0', '0', '0'],
  ['-1', '0', '1'],
  ['1', '-1', '0'],
  ['1', '0', '-1'],
  ['1.5', '0', '0'],
  ['0', '1.5', '0'],
  ['0', '0', '1.5'],
  ['0', '60', '0'],
  ['0', '0', '60'],
  ['596523', '14', '8'],
  ['596524', '0', '0'],
  ['Infinity', '0', '0'],
  ['NaN', '0', '1'],
])(
  'rejects invalid hours %s, minutes %s and seconds %s',
  (hours, minutes, seconds) => {
    expect(durationSeconds(hours, minutes, seconds)).toBeNaN();
  },
);
it.each([1, 59, 60, 125, 2100, 3601, 2147483647])(
  'round-trips %s saved seconds exactly',
  (total) => {
    const parts = durationParts(total);
    expect(
      durationSeconds(
        parts.durationHours,
        parts.durationMinutes,
        parts.durationSeconds,
      ),
    ).toBe(total);
  },
);
it('splits a saved duration into hours, minutes and seconds', () => {
  expect(durationParts(3725)).toEqual({
    durationHours: '1',
    durationMinutes: '2',
    durationSeconds: '5',
  });
});
it('loads blank fields for an unspecified target', () => {
  const empty = { durationHours: '', durationMinutes: '', durationSeconds: '' };
  expect(durationParts(null)).toEqual(empty);
  expect(durationParts(undefined)).toEqual(empty);
});

it.each([
  [0, '0 hr 0 min 0 sec'],
  [1, '0 hr 0 min 1 sec'],
  [60, '0 hr 1 min 0 sec'],
  [125, '0 hr 2 min 5 sec'],
  [3600, '1 hr 0 min 0 sec'],
  [3725, '1 hr 2 min 5 sec'],
  [7235, '2 hr 0 min 35 sec'],
  [90061, '25 hr 1 min 1 sec'],
])('formats %s seconds as hours, minutes and seconds', (seconds, label) => {
  expect(durationLabel(seconds)).toBe(label);
});
