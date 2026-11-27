import { solve } from './linalg';

/**
 * PRD 07 §5 — verilen μ̂, Σ̂ icin optimal agirliklar.
 *
 * KISITSIZ, YALNIZCA BUTCE (plan 07 D1). Problem
 *
 *     max  μ'w − w'Σw / (2τ)      s.t.  1'w = 1
 *
 * ve short serbest. Kapali formda:
 *
 *     w = Σ⁻¹1 / c + τ (Σ⁻¹μ − (b/c) Σ⁻¹1),   b = 1'Σ⁻¹μ,  c = 1'Σ⁻¹1
 *
 * Neden kisitsiz: Michaud'nun "error maximization" argumani Σ⁻¹'in tahmin
 * hatasini buyutmesi uzerine kurulu ve bu en saf haliyle burada gorunuyor.
 * Long-only'de agirliklarin cogu sifira yigiliyor ve PRD §4'un iki korelasyon
 * iddiasi gorunmez oluyor, hatta tersine donuyor (olculdu, plan 07 §2.1).
 *
 * Ters matris kurulmaz; iki sistem cozulur. Tekil Σ̂'de `null` doner.
 */
export function optimalWeights(
  means: readonly number[],
  covariance: readonly (readonly number[])[],
  tolerance: number,
): number[] | null {
  const ones = means.map(() => 1);
  const y = solve(covariance, means);
  const z = solve(covariance, ones);
  if (y === null || z === null) return null;

  let b = 0;
  let c = 0;
  for (let i = 0; i < means.length; i += 1) {
    b += y[i] ?? 0;
    c += z[i] ?? 0;
  }
  if (!Number.isFinite(c) || Math.abs(c) < 1e-300) return null;

  return z.map((zi, i) => zi / c + tolerance * ((y[i] ?? 0) - (b / c) * zi));
}

/**
 * Butce kisiti OLMAYAN kisim, `τ Σ⁻¹ μ`.
 *
 * Yalnizca dogrulama icin (plan 07 D3): normal ornekte μ̂ ile Σ̂ bagimsiz,
 * dolayisiyla `E[τ Σ̂⁻¹ μ̂] = (T−1)/(T−n−2) · τ Σ⁻¹ μ` kapali formda biliniyor.
 * Butceli agirliklarda b/c oranlari bu dogrusalligi bozuyor.
 */
export function riskyDirection(
  means: readonly number[],
  covariance: readonly (readonly number[])[],
  tolerance: number,
): number[] | null {
  const y = solve(covariance, means);
  return y === null ? null : y.map((value) => tolerance * value);
}

/**
 * Σ̂⁻¹'in beklenen degerinin Σ⁻¹'e orani: `(T−1)/(T−n−2)`.
 *
 * Yalnizca `T > n + 2` iken tanimli; altinda beklenen deger sonsuz.
 */
export function inverseInflation(periods: number, assets: number): number {
  if (periods <= assets + 2) return Number.POSITIVE_INFINITY;
  return (periods - 1) / (periods - assets - 2);
}

/** 1/N; hicbir sey tahmin etmeyen portfoy. */
export function equalWeights(assets: number): number[] {
  return Array.from({ length: assets }, () => 1 / assets);
}
