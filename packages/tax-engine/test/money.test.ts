import { describe, expect, it } from 'vitest';
import { allocateByWeights, applyBasisPoints, cents, fromEuro, splitEvenly } from '../src/index.js';

describe('money', () => {
  it('converte euro in centesimi senza errori di virgola mobile', () => {
    expect(fromEuro(0.1 + 0.2)).toBe(30);
    expect(fromEuro(1234.565)).toBe(123457);
  });

  it('rifiuta centesimi non interi', () => {
    expect(() => cents(1.5)).toThrow(RangeError);
  });

  it('applica punti base con arrotondamento al centesimo', () => {
    expect(applyBasisPoints(cents(100000), 1500)).toBe(15000);
    expect(applyBasisPoints(cents(333), 500)).toBe(17); // 16,65 -> 17
    expect(applyBasisPoints(cents(10), 7800)).toBe(8); // 7,8 -> 8
  });

  it('divide in quote mensili che sommano esattamente al totale', () => {
    const parts = splitEvenly(cents(100001), 12);
    expect(parts).toHaveLength(12);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100001);
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
  });

  it('ripartisce per pesi (più ATECO) senza perdere centesimi', () => {
    const parts = allocateByWeights(cents(10000), [1, 1, 1]);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(allocateByWeights(cents(5000000), [70, 30])).toEqual([3500000, 1500000]);
  });
});
