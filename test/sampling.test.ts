import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { makeNormal, makeRandom } from '../src/random';
import { solve } from '../src/linalg';
import {
  PERIODS_PER_YEAR,
  buildUniverse,
  choleskyOf,
  drawSample,
  inverseInflation,
  optimalWeights,
  riskyDirection,
  sampleMoments,
  standardError,
  yearsForPrecision,
  type UniverseParams,
} from '../src/index';

/**
 * PRD 07 §6 — DOGRULAMA.
 *
 * Makalede dogrulanacak kapali form bir sonuc yok; dogrulama simulasyonun
 * KENDISININ dogru kuruldugunu sinar. Dort madde + plan 07 D3:
 *
 *   1. μ̂ ve Σ̂'nin ortalamasi gercek degerlere yakinsiyor.
 *   2. μ̂'nin orneklem dagiliminin standart sapmasi σ/√T.
 *   3. Gercek optimum ile ornek agirliklarinin ortalamasi arasindaki sapma:
 *      yonu VE buyuklugu kapali formda, `E[τΣ̂⁻¹μ̂] = (T−1)/(T−n−2)·τΣ⁻¹μ`.
 *   4. Pozitif tanimli olmayan Σ reddediliyor.
 *
 * Testler Monte Carlo; toleranslar standart hatalara gore secildi ve tohumlar
 * sabit, yani her kosu ayni sayiyi verir.
 */

const BASE: UniverseParams = {
  assets: 5,
  correlation: 0.3,
  meanReturn: 0.1,
  meanSpread: 0.08,
  volatility: 0.2,
};

const universeArb = fc.record({
  assets: fc.integer({ min: 2, max: 6 }),
  correlation: fc.double({ min: 0, max: 0.85, noNaN: true }),
  meanReturn: fc.double({ min: 0.02, max: 0.15, noNaN: true }),
  meanSpread: fc.double({ min: 0, max: 0.16, noNaN: true }),
  volatility: fc.double({ min: 0.05, max: 0.4, noNaN: true }),
});

describe('evren', () => {
  it('her kol konumunda Σ pozitif tanimli', () => {
    fc.assert(
      fc.property(universeArb, (params) => {
        expect(choleskyOf(buildUniverse(params).covariance)).not.toBeNull();
      }),
      { numRuns: 200 },
    );
  });

  it('esit korelasyon ve tek σ: kosegen disi her eleman ρσ²', () => {
    const universe = buildUniverse(BASE);
    const variance = BASE.volatility ** 2 / PERIODS_PER_YEAR;
    for (let i = 0; i < BASE.assets; i += 1) {
      for (let j = 0; j < BASE.assets; j += 1) {
        const expected = i === j ? variance : BASE.correlation * variance;
        expect(universe.covariance[i]?.[j]).toBeCloseTo(expected, 15);
      }
    }
  });

  it('pozitif tanimli bir Σ vermeyen ρ reddediliyor', () => {
    expect(() => buildUniverse({ ...BASE, correlation: -0.3 })).toThrow(/pozitif tanimli/);
    expect(() => buildUniverse({ ...BASE, correlation: 1 })).toThrow(/pozitif tanimli/);
  });
});

describe('§6 madde 1 — tahminciler yakinsiyor', () => {
  it('μ̂ ve Σ̂ ortalamalari gercek degerlere yakin (property)', () => {
    fc.assert(
      fc.property(universeArb, fc.integer({ min: 1, max: 1e6 }), (params, seed) => {
        const universe = buildUniverse(params);
        const lower = choleskyOf(universe.covariance);
        expect(lower).not.toBeNull();
        if (lower === null) return;

        const normal = makeNormal(makeRandom(seed));
        const periods = 48;
        const samples = 300;
        const n = params.assets;
        const meanSum = Array.from({ length: n }, () => 0);
        const covSum = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));

        for (let k = 0; k < samples; k += 1) {
          const sample = drawSample(universe.means, lower, periods, normal);
          for (let i = 0; i < n; i += 1) {
            meanSum[i] = (meanSum[i] ?? 0) + (sample.means[i] ?? 0);
            for (let j = 0; j < n; j += 1) {
              const row = covSum[i];
              if (row !== undefined) row[j] = (row[j] ?? 0) + (sample.covariance[i]?.[j] ?? 0);
            }
          }
        }

        const variance = universe.covariance[0]?.[0] ?? 0;
        // μ̂ ortalamasinin standart hatasi: σ/√(T·samples). 5 SE tolerans.
        const meanTolerance = 5 * Math.sqrt(variance / (periods * samples));
        // Σ̂ elemanlarinin ortalamasinin standart hatasi en fazla ~σ²√(2/(T−1))/√samples.
        const covTolerance = 5 * variance * Math.sqrt(2 / (periods - 1) / samples);

        for (let i = 0; i < n; i += 1) {
          expect(Math.abs((meanSum[i] ?? 0) / samples - (universe.means[i] ?? 0))).toBeLessThan(
            meanTolerance,
          );
          for (let j = 0; j < n; j += 1) {
            const estimate = (covSum[i]?.[j] ?? 0) / samples;
            expect(Math.abs(estimate - (universe.covariance[i]?.[j] ?? 0))).toBeLessThan(
              covTolerance,
            );
          }
        }
      }),
      { numRuns: 12 },
    );
  });

  it('Σ̂ yansiz: paydada T − 1, T degil', () => {
    // Elle kurulmus iki noktalik ornek: ortalama 1, sapmalar ±1.
    const { means, covariance } = sampleMoments([[0], [2]]);
    expect(means[0]).toBe(1);
    // Σ(r − μ̂)² = 2; T − 1 = 1 → 2. T ile bolunseydi 1 cikardi.
    expect(covariance[0]?.[0]).toBe(2);
  });
});

describe('§6 madde 2 — SE(μ̂) = σ/√T', () => {
  it('μ̂ dagiliminin standart sapmasi σ/√T ile %5 icinde', () => {
    const universe = buildUniverse({ ...BASE, assets: 3 });
    const lower = choleskyOf(universe.covariance);
    if (lower === null) throw new Error('Σ gecersiz');
    const normal = makeNormal(makeRandom(1989));

    for (const periods of [12, 60, 240]) {
      const values: number[] = [];
      for (let k = 0; k < 3000; k += 1) {
        values.push(drawSample(universe.means, lower, periods, normal).means[0] ?? 0);
      }
      const mean = values.reduce((a, v) => a + v, 0) / values.length;
      const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
      const expected = Math.sqrt(universe.covariance[0]?.[0] ?? 0) / Math.sqrt(periods);
      // SD tahmininin bagil standart hatasi ~1/√(2·3000) = %1,3; 5% ≈ 4 SE.
      expect(Math.abs(sd / expected - 1), `T = ${String(periods)}`).toBeLessThan(0.05);
    }
  });

  it('Figur 3: gereken sure (σ/SE)² yil ve sikliktan bagimsiz', () => {
    expect(yearsForPrecision(0.2, 0.05)).toBeCloseTo(16, 12);
    expect(yearsForPrecision(0.2, 0.02)).toBeCloseTo(100, 12);
    expect(yearsForPrecision(0.2, 0.01)).toBeCloseTo(400, 12);
    expect(standardError(0.2, yearsForPrecision(0.2, 0.03))).toBeCloseTo(0.03, 14);

    // Aylik ornekte 12·Y ay: yillik ortalamanin standart hatasi yine σ/√Y.
    const monthlySigma = 0.2 / Math.sqrt(12);
    const years = 25;
    const annualSe = (monthlySigma / Math.sqrt(12 * years)) * 12;
    expect(annualSe).toBeCloseTo(standardError(0.2, years), 14);
  });
});

/**
 * Σ̂'nin tersinin beklenen degeri: `E[Σ̂⁻¹] = (T−1)/(T−n−2)·Σ⁻¹`.
 *
 * `tr(Σ̂⁻¹Σ)/n` bunun dusuk varyansli olcusu; beklenen degeri tam olarak
 * faktorun kendisi. Plan 07'de olculdu: standart hatasi %0,13–0,33.
 */
function inverseTrace(
  sampleCov: readonly (readonly number[])[],
  trueCov: readonly (readonly number[])[],
): number {
  const n = trueCov.length;
  let trace = 0;
  for (let j = 0; j < n; j += 1) {
    const column = solve(
      sampleCov,
      trueCov.map((row) => row[j] ?? 0),
    );
    if (column === null) return Number.NaN;
    trace += column[j] ?? 0;
  }
  return trace / n;
}

describe('§6 madde 3 / plan 07 D3 — sapmanin yonu ve buyuklugu', () => {
  const CASES = [
    { assets: 3, periods: 30, correlation: 0.3 },
    { assets: 5, periods: 40, correlation: 0.6 },
    { assets: 8, periods: 60, correlation: 0.3 },
    { assets: 8, periods: 36, correlation: 0.9 },
  ] as const;

  it('E[Σ̂⁻¹] kapali formla %1 icinde', () => {
    for (const { assets, periods, correlation } of CASES) {
      const universe = buildUniverse({ ...BASE, assets, correlation });
      const lower = choleskyOf(universe.covariance);
      if (lower === null) throw new Error('Σ gecersiz');
      const normal = makeNormal(makeRandom(assets * 1000 + periods));

      let total = 0;
      const samples = 2000;
      for (let k = 0; k < samples; k += 1) {
        const sample = drawSample(universe.means, lower, periods, normal);
        total += inverseTrace(sample.covariance, universe.covariance);
      }
      const measured = total / samples;
      const expected = inverseInflation(periods, assets);
      expect(
        Math.abs(measured / expected - 1),
        `n=${String(assets)} T=${String(periods)}`,
      ).toBeLessThan(0.01);
    }
  });

  it('ornek agirliklari ortalamada gercek optimumdan DAHA UC: faktor (T−1)/(T−n−2)', () => {
    const assets = 8;
    const periods = 60;
    const universe = buildUniverse({ ...BASE, assets });
    const lower = choleskyOf(universe.covariance);
    if (lower === null) throw new Error('Σ gecersiz');
    const truth = riskyDirection(universe.means, universe.covariance, 0.5);
    if (truth === null) throw new Error('cozum yok');

    // Yon istatistigi: d̂'Σd* / d*'Σd*. E = faktor, cunku d̂ dogrusal ve μ̂ ⟂ Σ̂.
    const sigmaTruth = universe.covariance.map((row) =>
      row.reduce((total, value, j) => total + value * (truth[j] ?? 0), 0),
    );
    const scale = truth.reduce((total, value, i) => total + value * (sigmaTruth[i] ?? 0), 0);

    const normal = makeNormal(makeRandom(60_008));
    const values: number[] = [];
    for (let k = 0; k < 4000; k += 1) {
      const sample = drawSample(universe.means, lower, periods, normal);
      const direction = riskyDirection(sample.means, sample.covariance, 0.5);
      if (direction === null) continue;
      values.push(
        direction.reduce((total, value, i) => total + value * (sigmaTruth[i] ?? 0), 0) / scale,
      );
    }
    const mean = values.reduce((a, v) => a + v, 0) / values.length;
    const se =
      Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length) /
      Math.sqrt(values.length);
    const expected = inverseInflation(periods, assets);

    // Yon: 1'in ustunde, yani daha uc. Buyukluk: kapali formdan 4 SE icinde.
    expect(mean).toBeGreaterThan(1 + 4 * se);
    expect(Math.abs(mean - expected)).toBeLessThan(4 * se);
  });
});

describe('§6 madde 4 — gecersiz Σ reddediliyor', () => {
  it('pozitif tanimli olmayan Σ icin ornek uretilmiyor', () => {
    expect(
      choleskyOf([
        [1, 2],
        [2, 1],
      ]),
    ).toBeNull();
    // Tekil: satirlar ayni.
    expect(
      choleskyOf([
        [0.04, 0.04],
        [0.04, 0.04],
      ]),
    ).toBeNull();
  });
});

describe('optimizer', () => {
  it('KKT: butce tutuyor ve μ − Σw/τ butun varliklarda ayni (property)', () => {
    fc.assert(
      fc.property(universeArb, fc.double({ min: 0.05, max: 2, noNaN: true }), (params, tau) => {
        const universe = buildUniverse(params);
        const weights = optimalWeights(universe.means, universe.covariance, tau);
        expect(weights).not.toBeNull();
        if (weights === null) return;

        expect(Math.abs(weights.reduce((a, v) => a + v, 0) - 1)).toBeLessThan(1e-10);
        const gradients = universe.means.map(
          (mu, i) =>
            mu -
            (universe.covariance[i] ?? []).reduce((a, v, j) => a + v * (weights[j] ?? 0), 0) / tau,
        );
        const spread = Math.max(...gradients) - Math.min(...gradients);
        expect(spread).toBeLessThan(1e-12);
      }),
      { numRuns: 300 },
    );
  });

  it('tekil Σ̂ icin null', () => {
    expect(
      optimalWeights(
        [0.01, 0.01],
        [
          [0.04, 0.04],
          [0.04, 0.04],
        ],
        0.5,
      ),
    ).toBeNull();
  });
});
