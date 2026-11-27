/**
 * PRD 07 §5 — Michaud (1989) hesap katmaninin ortak tipleri.
 *
 * SAF TypeScript. React, DOM, tarayici API'si ve worker kablolamasi YOK: is
 * bittiginde bu klasor repo'ya kopyalanacak (PRD 03 §9). Kural
 * `eslint.config.mjs` icinde makineye de anlatildi.
 *
 * BIRIMLER. Evren yillik parametrelerle tarif edilir (yillik μ, yillik σ),
 * ornek ise AYLIK uretilir: T donem = T ay. Optimizer olcekten bagimsiz
 * (μ ve Σ ayni katsayiyla bolununce `μ'w − w'Σw/(2τ)` ayni agirliklari verir),
 * dolayisiyla agirliklar birimden etkilenmez. Tahmin hatalari YILLIK birimde
 * raporlanir ki figurdeki sayi okunabilsin.
 */

/** Ornek frekansi: yilda kac donem. */
export const PERIODS_PER_YEAR = 12;

export interface UniverseParams {
  /** Varlik sayisi n. */
  assets: number;
  /** Butun varlik ciftleri arasindaki korelasyon ρ (esit korelasyonlu evren). */
  correlation: number;
  /** Yillik beklenen getirilerin ortalamasi. */
  meanReturn: number;
  /** En yuksek ile en dusuk yillik beklenen getiri arasindaki fark. */
  meanSpread: number;
  /** Her varligin yillik standart sapmasi; hepsinde ayni (plan 07 §2.4). */
  volatility: number;
}

/** "Gercek" dunya; ziyaretcinin degil, optimizerin bilmedigi sey. */
export interface Universe {
  params: UniverseParams;
  /** Donem basina (aylik) beklenen getiri μ. */
  means: number[];
  /** Donem basina (aylik) kovaryans Σ. */
  covariance: number[][];
}

export interface SampleMoments {
  /** μ̂ = (1/T) Σₜ rₜ */
  means: number[];
  /** Σ̂ = (1/(T−1)) Σₜ (rₜ − μ̂)(rₜ − μ̂)ᵀ */
  covariance: number[][];
}
