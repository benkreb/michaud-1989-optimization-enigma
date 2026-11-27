/**
 * PRD 07 §4.2 — tahmin hatasi ile agirlik arasindaki iliski.
 *
 * Error maximization'i dogrudan gosteren olcu: optimizer hatayi duzeltmiyor,
 * ona gore SECIYOR. Hatasi pozitif olan varlik yuksek agirlik aliyor.
 *
 * YATAY EKSEN GORELI HATA (plan 07 D2). PRD her varligin kendi hatasini
 * (`μ̂ᵢ − μᵢ`) koyuyordu. Kisitsiz problemde o eksenle egim analitik olarak
 * `τ/σ²` ve korelasyondan BAGIMSIZ: ρ bir yandan Σ⁻¹'i buyutuyor, ote yandan
 * hatalari birbirine bagliyor ve iki etki tam olarak birbirini goturuyor.
 * Olculdu: ρ = 0…0,9 boyunca 12,5–12,8 (teori 12,5).
 *
 * Goreli hatada, yani varligin hatasi eksi butun varliklarin ortalama hatasi,
 * egim `τ/(σ²(1−ρ))` ve ρ ile buyuyor: ρ = 0,9'da on kati. Mekanizma bu:
 * korelasyon yuksekken optimizer varliklar arasindaki FARKA bakiyor ve kucuk
 * bir goreli hatayi buyuk bir pozisyona ceviriyor.
 *
 * Olculen egim teorinin ~%16 ustunde ve bu bir hata degil: Σ̂ de tahmin
 * ediliyor ve `E[Σ̂⁻¹] = (T−1)/(T−n−2)·Σ⁻¹` (n = 8, T = 60'ta 1,18).
 */

/** Bir denemenin goreli hatalari: `eᵢ − ē`. Toplamlari tanim geregi sifir. */
export function relativeErrors(errors: readonly number[]): number[] {
  const mean = errors.reduce((total, value) => total + value, 0) / Math.max(1, errors.length);
  return errors.map((value) => value - mean);
}

export interface ErrorSlope {
  /** Havuzlanmis en kucuk kareler egimi: agirlik sapmasi / goreli hata. */
  slope: number;
  intercept: number;
  /** Pearson korelasyonu; bulutun dogruya ne kadar oturdugu. */
  correlation: number;
  /** Kac (varlik, deneme) noktasi. */
  count: number;
}

export interface ErrorPoint {
  /** Goreli yillik tahmin hatasi. */
  x: number;
  /** Agirligin gercek optimumdan sapmasi `ŵᵢ − w*ᵢ`. */
  y: number;
}

/**
 * Butun denemelerin butun varliklarini tek bulutta toplar.
 *
 * Dikey eksen `ŵᵢ − w*ᵢ`: gercek optimumlari farkli varliklar ayni bulutta
 * ancak boyle ust uste biniyor; yoksa bulut varlik basina ayri katmanlara
 * bolunurdu ve egim katmanlar arasindaki farki da olcerdi.
 */
export function errorPoints(
  weights: readonly (readonly number[])[],
  errors: readonly (readonly number[])[],
  trueWeights: readonly number[],
): ErrorPoint[] {
  const points: ErrorPoint[] = [];
  for (let trial = 0; trial < weights.length; trial += 1) {
    const relative = relativeErrors(errors[trial] ?? []);
    const row = weights[trial] ?? [];
    for (let i = 0; i < row.length; i += 1) {
      points.push({ x: relative[i] ?? 0, y: (row[i] ?? 0) - (trueWeights[i] ?? 0) });
    }
  }
  return points;
}

export function fitSlope(points: readonly ErrorPoint[]): ErrorSlope {
  const count = points.length;
  if (count < 2)
    return { slope: Number.NaN, intercept: Number.NaN, correlation: Number.NaN, count };

  let sx = 0;
  let sy = 0;
  for (const point of points) {
    sx += point.x;
    sy += point.y;
  }
  const mx = sx / count;
  const my = sy / count;

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const point of points) {
    const dx = point.x - mx;
    const dy = point.y - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  const slope = sxx === 0 ? Number.NaN : sxy / sxx;
  return {
    slope,
    intercept: my - slope * mx,
    correlation: sxx === 0 || syy === 0 ? Number.NaN : sxy / Math.sqrt(sxx * syy),
    count,
  };
}

/**
 * Σ biliniyor olsaydi egim: `τ/(σ²(1−ρ))`, YILLIK σ ile.
 *
 * Σ de tahmin edildiginde olculen egim bunun yaklasik `(T−1)/(T−n−2)` kati.
 */
export function theoreticalSlope(
  tolerance: number,
  volatility: number,
  correlation: number,
): number {
  return tolerance / (volatility * volatility * (1 - correlation));
}
