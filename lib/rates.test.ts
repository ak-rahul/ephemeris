import { describe, expect, it } from 'vitest';
import { nextRate, RATES, rateLabel } from './rates';

describe('rates', () => {
  it('labels each speed', () => {
    expect(RATES.map(rateLabel)).toEqual(['1×', '10×', '1 min/s', '10 min/s', '1 h/s']);
  });

  it('steps through the speeds and wraps round', () => {
    expect(nextRate(1)).toBe(10);
    expect(nextRate(600)).toBe(3600);
    expect(nextRate(3600)).toBe(1);
  });

  it('starts from the first speed when the current one is not in the list', () => {
    expect(nextRate(42)).toBe(1);
  });
});
