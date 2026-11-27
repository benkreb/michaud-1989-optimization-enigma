import { PERIODS_PER_YEAR, type Universe, type UniverseParams } from './types';

/**
 * Plan 07 §2.4 / D4 — Michaud sayfasinin evreni.
 *
 * PRD 07 §5'in modul listesinde yok; gerekiyor, cunku PRD §4.1'in kollari
 * (varlik sayisi, ortalama korelasyon, gercek μ yayilimi) onceki uc evrenin
 * hicbirinde dogrudan yok. Roy μ'yu σ'ya bagli uretiyor, Sharpe odeme
 * uzayinda faktor yapili calisiyor.
 *
 * ESIT KORELASYON. Butun ciftler ayni ρ'yu tasiyor; "ortalama korelasyon"
 * kolu boylece tam olarak ortalama korelasyon oluyor. Matris ancak
 * `ρ > −1/(n−1)` iken pozitif tanimli; kol 0'dan basladigi icin her konumda
 * gecerli.
 *
 * TEK σ. Butun varliklar ayni volatiliteyi tasiyor. Figur 2'nin "egimin
 * sayisal degeri" ancak boyle TEK bir sayi: kisitsiz problemde egim
 * `τ/(σ²(1−ρ))` ve σ'lar farkli olsaydi her varligin kendi egimi olurdu
 * (plan 07 §2.2). Varliklari ayiran tek sey beklenen getirileri.
 */
export function buildUniverse(params: UniverseParams): Universe {
  const { assets, correlation, meanReturn, meanSpread, volatility } = params;

  if (!Number.isInteger(assets) || assets < 2) {
    throw new Error(`buildUniverse: varlik sayisi en az 2 olmali (${String(assets)})`);
  }
  if (correlation <= -1 / (assets - 1) || correlation >= 1) {
    throw new Error(`buildUniverse: ρ = ${String(correlation)} pozitif tanimli bir Σ vermiyor`);
  }

  // Yillik μ: ortalamanin etrafinda esit aralikli, en dusukten en yuksege.
  const annualMeans = Array.from(
    { length: assets },
    (_, i) => meanReturn + meanSpread * (i / (assets - 1) - 0.5),
  );

  const monthlyVariance = (volatility * volatility) / PERIODS_PER_YEAR;

  return {
    params,
    means: annualMeans.map((mu) => mu / PERIODS_PER_YEAR),
    covariance: Array.from({ length: assets }, (_, i) =>
      Array.from({ length: assets }, (_, j) => (i === j ? 1 : correlation) * monthlyVariance),
    ),
  };
}
