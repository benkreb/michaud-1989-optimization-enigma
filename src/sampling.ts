import { cholesky, drawReturns } from './random';
import type { SampleMoments } from './types';

/**
 * PRD 07 §3 / §5 — orneklem uretimi ve tahminciler.
 *
 * PRNG, normal uretimi ve Cholesky Markowitz'ten geliyor (plan 07 D6: site
 * icinde import, repo cikarilirken kopya). `sampleMoments` ise YENIDEN
 * yaziliyor: Markowitz'in `estimation.ts`'i ayni hesabi yapiyor ama export
 * etmiyor ve o klasore dokunulmuyor. Kasitli ikileme.
 */

/**
 * Ornek tahmincileri; sayfadaki iki denklem.
 *
 *   μ̂ = (1/T) Σₜ rₜ
 *   Σ̂ = (1/(T−1)) Σₜ (rₜ − μ̂)(rₜ − μ̂)ᵀ
 *
 * Paydada T − 1: yansiz tahminci. Plan 07 §2.3'teki kapali form
 * `E[Σ̂⁻¹] = (T−1)/(T−n−2) Σ⁻¹` tam olarak bu tahminci icin gecerli.
 */
export function sampleMoments(draws: readonly (readonly number[])[]): SampleMoments {
  const periods = draws.length;
  const size = draws[0]?.length ?? 0;
  if (periods < 2) throw new Error('sampleMoments: en az iki donem gerekli');

  const means = Array.from({ length: size }, (_, i) => {
    let total = 0;
    for (const draw of draws) total += draw[i] ?? 0;
    return total / periods;
  });

  const covariance: number[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 0),
  );

  // Yalnizca ust ucgen hesaplanir, simetri kopyalanir: Σ̂ tanim geregi simetrik.
  for (let i = 0; i < size; i += 1) {
    for (let j = i; j < size; j += 1) {
      let total = 0;
      for (const draw of draws) {
        total += ((draw[i] ?? 0) - (means[i] ?? 0)) * ((draw[j] ?? 0) - (means[j] ?? 0));
      }
      const value = total / (periods - 1);
      const rowI = covariance[i];
      const rowJ = covariance[j];
      if (rowI !== undefined) rowI[j] = value;
      if (rowJ !== undefined) rowJ[i] = value;
    }
  }

  return { means, covariance };
}

/**
 * T donemlik bir ornek uretir ve tahmincileri dondurur.
 *
 * `lower` Σ'nin Cholesky carpani. Pozitif tanimli olmayan Σ burada degil,
 * `choleskyOf` icinde reddedilir; bir kez ayristirip binlerce ornekte
 * kullanmak icin ayri.
 */
export function drawSample(
  means: readonly number[],
  lower: readonly (readonly number[])[],
  periods: number,
  normal: () => number,
): SampleMoments {
  const draws: number[][] = [];
  for (let t = 0; t < periods; t += 1) draws.push(drawReturns(means, lower, normal));
  return sampleMoments(draws);
}

/**
 * PRD 07 §6 madde 4 — pozitif tanimli olmayan Σ REDDEDILIR.
 *
 * `null` doner; NaN uretip sessizce yaymak yerine hic ornek uretmemek.
 */
export function choleskyOf(covariance: readonly (readonly number[])[]): number[][] | null {
  return cholesky(covariance);
}

/**
 * PRD 07 §3 — ortalamanin standart hatasi, `SE(μ̂) = σ/√T`.
 *
 * Yillik σ ve YIL cinsinden sure ile cagrilir. Ornekleme sikligi sonucu
 * degistirmez: aylik veriyle 12T ay ayni hassasiyeti verir (plan 07 §2.9).
 */
export function standardError(volatility: number, years: number): number {
  return volatility / Math.sqrt(years);
}

/** Figur 3 — hedef hassasiyet icin gereken sure, yil: `(σ/SE)²`. */
export function yearsForPrecision(volatility: number, target: number): number {
  return (volatility / target) ** 2;
}
