import { describe, it, expect } from 'vitest';
import {
  allocationPreview,
  emptyAllocation,
  minorQuantity,
} from './lotAllocation';
describe('lot allocation', () => {
  it('keeps the full lots and final remainder without losing input', () => {
    const p = allocationPreview({
      ...emptyAllocation('KG'),
      target: '100',
      total: '1030',
    });
    expect(p.quantities).toEqual([...Array(10).fill(100), 30]);
    expect(p.unallocated).toBe(0);
    expect(p.valid).toBe(true);
  });
  it('balances equal kg in cents and can redistribute into fewer larger lots', () => {
    const draft = { ...emptyAllocation('KG'), target: '100', total: '550' };
    expect(allocationPreview({ ...draft, mode: 'EQUAL' }).quantities).toEqual([
      91.67, 91.67, 91.67, 91.67, 91.66, 91.66,
    ]);
    expect(
      allocationPreview({ ...draft, mode: 'REDISTRIBUTE' }).quantities,
    ).toEqual([110, 110, 110, 110, 110]);
  });
  it('balances pieces as whole units', () => {
    const p = allocationPreview({
      ...emptyAllocation('PIECES'),
      target: '100',
      total: '550',
      mode: 'EQUAL',
    });
    expect(p.quantities).toEqual([92, 92, 92, 92, 91, 91]);
    expect(p.valid).toBe(true);
  });
  it('requires exact manual sums and rejects excess precision, zero lots and limits', () => {
    const draft = {
      ...emptyAllocation('KG'),
      target: '100',
      total: '100',
      mode: 'MANUAL' as const,
      quantities: ['60', '39.99'],
    };
    expect(allocationPreview(draft).unallocated).toBe(0.01);
    expect(allocationPreview(draft).valid).toBe(false);
    expect(
      allocationPreview({ ...draft, quantities: ['60', '40'] }).valid,
    ).toBe(true);
    expect(
      allocationPreview({ ...draft, quantities: ['100', '0'] }).valid,
    ).toBe(false);
    expect(minorQuantity('1.001', 'KG')).toBeNull();
    expect(minorQuantity('1.5', 'PIECES')).toBeNull();
    expect(
      allocationPreview({
        ...emptyAllocation('KG'),
        target: '100',
        total: '100001',
      }).valid,
    ).toBe(false);
  });
});
