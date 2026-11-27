import { describe, expect, it } from 'vitest';
import {
  dispersion,
  errorPoints,
  fitSlope,
  relativeErrors,
  resampleAll,
  runResampling,
  theoreticalSlope,
  weightSpread,
  type ResampleParams,
} from '../src/index';

/**
 * PRD 07 §4 — figurlerin tasidigi iddialar, ve plan 07'nin olcumleri.
 *
 * Bu testler uygulamanin ciktisini degil SAYFANIN IDDIALARINI dogruluyor:
 * savrulma korelasyonla artiyor, T ile daraliyor ama kapanmiyor; egim
 * pozitif ve goreli hata ekseninde korelasyonla dikleşiyor. Biri bozulursa
 * sayfa olculmeyen bir sey soyluyor demektir.
 */

const BASE: ResampleParams = {
  universe: { assets: 8, correlation: 0.3, meanReturn: 0.1, meanSpread: 0.08, volatility: 0.2 },
  periods: 60,
  trials: 400,
  tolerance: 0.5,
  seed: 1989,
};

function at(overrides: Partial<ResampleParams['universe']> & { periods?: number }) {
  const { periods, ...universe } = overrides;
  return resampleAll({
    ...BASE,
    periods: periods ?? BASE.periods,
    universe: { ...BASE.universe, ...universe },
  });
}

describe('deney', () => {
  it('ayni tohum ayni agirliklar, farkli tohum farkli', () => {
    const a = resampleAll({ ...BASE, trials: 30 });
    const b = resampleAll({ ...BASE, trials: 30 });
    const c = resampleAll({ ...BASE, trials: 30, seed: 7 });
    expect(a.weights).toEqual(b.weights);
    expect(a.weights).not.toEqual(c.weights);
  });

  it('kademeli: kismi sonuclar artarak geliyor, sonuncusu tam', () => {
    const fractions: number[] = [];
    for (const partial of runResampling({ ...BASE, trials: 100 })) {
      fractions.push(partial.completed / partial.total);
    }
    expect(fractions.length).toBeGreaterThan(1);
    expect(fractions).toEqual([...fractions].sort((x, y) => x - y));
    expect(fractions.at(-1)).toBe(1);
  });

  it('1/N hic savrulmuyor; ornek agirliklari savruluyor', () => {
    const result = at({});
    expect(result.equalWeights.every((w) => w === 1 / 8)).toBe(true);
    expect(dispersion(result.weights)).toBeGreaterThan(0.5);
    expect(result.failed).toBe(0);
  });

  it('yuzdelikler sirali', () => {
    for (const item of weightSpread(at({}).weights)) {
      const [p5, p25, p50, p75, p95] = item.quantiles;
      expect(p5).toBeLessThanOrEqual(p25);
      expect(p25).toBeLessThanOrEqual(p50);
      expect(p50).toBeLessThanOrEqual(p75);
      expect(p75).toBeLessThanOrEqual(p95);
    }
  });
});

describe('Figur 1 — savrulma', () => {
  it('T buyudukce dagilim daraliyor ama kapanmiyor', () => {
    const values = [24, 60, 240, 600].map((periods) => dispersion(at({ periods }).weights));
    for (let k = 1; k < values.length; k += 1) {
      expect(values[k]).toBeLessThan(values[k - 1] ?? Number.POSITIVE_INFINITY);
    }
    // 50 yillik aylik veride bile agirlik standart sapmasi 0,2'nin ustunde.
    expect(values.at(-1)).toBeGreaterThan(0.2);
  });

  it('korelasyon arttikca savrulma artiyor', () => {
    const values = [0, 0.3, 0.6, 0.9].map((correlation) => dispersion(at({ correlation }).weights));
    for (let k = 1; k < values.length; k += 1) {
      expect(values[k]).toBeGreaterThan(values[k - 1] ?? 0);
    }
  });
});

describe('Figur 2 — hata nereye yigiliyor', () => {
  const slopeAt = (correlation: number) => {
    const result = at({ correlation });
    return fitSlope(errorPoints(result.weights, result.errors, result.trueWeights));
  };

  it('goreli hatalarin toplami sifir', () => {
    const relative = relativeErrors([0.03, -0.01, 0.05, 0.02]);
    expect(relative.reduce((a, v) => a + v, 0)).toBeCloseTo(0, 15);
  });

  it('egim pozitif ve korelasyonla dikleşiyor (plan 07 D2)', () => {
    const slopes = [0, 0.3, 0.6, 0.9].map((correlation) => slopeAt(correlation).slope);
    for (const slope of slopes) expect(slope).toBeGreaterThan(0);
    for (let k = 1; k < slopes.length; k += 1) {
      expect(slopes[k]).toBeGreaterThan(slopes[k - 1] ?? 0);
    }
    // ρ = 0,9'da ρ = 0'in en az yedi kati (teoride on kat).
    expect((slopes[3] ?? 0) / (slopes[0] ?? 1)).toBeGreaterThan(7);
  });

  it('olculen egim teoriyi Σ̂⁻¹ sisme faktoru kadar asiyor', () => {
    for (const correlation of [0, 0.6]) {
      const ratio = slopeAt(correlation).slope / theoreticalSlope(0.5, 0.2, correlation);
      // n = 8, T = 60: (T−1)/(T−n−2) = 1,18; olculen 1,16 civari.
      expect(ratio).toBeGreaterThan(1.05);
      expect(ratio).toBeLessThan(1.3);
    }
  });

  /**
   * D2'nin gerekcesi teste bagli. PRD'nin ekseninde (varligin kendi hatasi)
   * egim `τ/σ²` ve ρ'dan bagimsiz. Bu test gecmeye basladigi gun D2'nin
   * gerekcesi de dusmus demektir.
   */
  it("PRD'nin ekseninde egim korelasyondan bagimsiz", () => {
    const ownSlope = (correlation: number) => {
      const result = at({ correlation });
      let sxy = 0;
      let sxx = 0;
      const means = weightSpread(result.weights).map((item) => item.mean);
      for (let k = 0; k < result.weights.length; k += 1) {
        for (let i = 0; i < 8; i += 1) {
          const x = result.errors[k]?.[i] ?? 0;
          const y = (result.weights[k]?.[i] ?? 0) - (means[i] ?? 0);
          sxy += x * y;
          sxx += x * x;
        }
      }
      return sxy / sxx;
    };
    const low = ownSlope(0);
    const high = ownSlope(0.9);
    expect(Math.abs(high / low - 1)).toBeLessThan(0.1);
  });
});
