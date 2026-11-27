import { makeNormal, makeRandom } from './random';
import { equalWeights, optimalWeights } from './optimize';
import { choleskyOf, drawSample } from './sampling';
import { buildUniverse } from './universe';
import { PERIODS_PER_YEAR, type UniverseParams } from './types';

/**
 * PRD 07 §4.1 — ayni dunyayi N kez orneklemek.
 *
 * Gercek μ ve Σ sabit. Her denemede T donemlik bir ornek uretilir, ornek
 * tahmincileriyle optimize edilir ve agirliklar kaydedilir. Gercek
 * parametrelerle hesaplanan agirliklar referans; 1/N hicbir sey tahmin
 * etmedigi icin hic savrulmuyor.
 *
 * WORKER YOK. Modul bir GENERATOR donduruyor; ilerlemeyi cagiran taraf
 * suruyor. `postMessage` burada bilinseydi repo cikarma adimi bozulurdu
 * (Markowitz'in `runEstimation`'i ile ayni sinir).
 *
 * Deterministik: ayni parametreler ve ayni tohum ayni agirliklari verir
 * (PRD 07 §5). `Math.random` yok.
 */

export interface ResampleParams {
  universe: UniverseParams;
  /** Orneklem uzunlugu T, ay. */
  periods: number;
  /** Tekrar sayisi N. */
  trials: number;
  /** Risk toleransi τ. */
  tolerance: number;
  seed: number;
}

export interface ResampleResult {
  /** Gercek μ, Σ ile hesaplanan agirliklar. */
  trueWeights: number[];
  equalWeights: number[];
  /** Deneme basina ornek tabanli agirliklar. */
  weights: number[][];
  /** Deneme basina YILLIK tahmin hatasi `μ̂ᵢ − μᵢ`. */
  errors: number[][];
  completed: number;
  total: number;
  /** Ornek kovaryansi tekil cikip optimize edilemeyen deneme sayisi. */
  failed: number;
}

/** Kac denemede bir kismi sonuc verilecegi. */
const CHUNK = 25;

export function* runResampling(params: ResampleParams): Generator<ResampleResult> {
  const universe = buildUniverse(params.universe);
  const lower = choleskyOf(universe.covariance);
  if (lower === null) throw new Error('runResampling: gercek Σ pozitif tanimli degil');

  const trueWeights = optimalWeights(universe.means, universe.covariance, params.tolerance);
  if (trueWeights === null) throw new Error('runResampling: gercek parametrelerde cozum yok');

  const normal = makeNormal(makeRandom(params.seed));
  const result: ResampleResult = {
    trueWeights,
    equalWeights: equalWeights(universe.means.length),
    weights: [],
    errors: [],
    completed: 0,
    total: params.trials,
    failed: 0,
  };

  for (let trial = 0; trial < params.trials; trial += 1) {
    const sample = drawSample(universe.means, lower, params.periods, normal);
    const weights = optimalWeights(sample.means, sample.covariance, params.tolerance);

    if (weights === null) {
      result.failed += 1;
    } else {
      result.weights.push(weights);
      result.errors.push(
        sample.means.map((mean, i) => (mean - (universe.means[i] ?? 0)) * PERIODS_PER_YEAR),
      );
    }
    result.completed = trial + 1;

    if (result.completed % CHUNK === 0 || result.completed === params.trials) yield result;
  }
}

/** Tek seferde, kismi sonuc istemeyen cagiranlar icin (testler, dogrulama). */
export function resampleAll(params: ResampleParams): ResampleResult {
  let last: ResampleResult | null = null;
  for (const partial of runResampling(params)) last = partial;
  if (last === null) throw new Error('resampleAll: hic deneme yok');
  return last;
}

export interface WeightSpread {
  mean: number;
  sd: number;
  /** 5, 25, 50, 75, 95. yuzdelikler. */
  quantiles: [number, number, number, number, number];
}

function quantile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return Number.NaN;
  const position = (sorted.length - 1) * p;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  const a = sorted[low] ?? 0;
  const b = sorted[high] ?? a;
  return a + (b - a) * (position - low);
}

/** Varlik basina agirlik dagilimi. */
export function weightSpread(weights: readonly (readonly number[])[]): WeightSpread[] {
  const assets = weights[0]?.length ?? 0;
  return Array.from({ length: assets }, (_, i) => {
    const column = weights.map((row) => row[i] ?? 0);
    const mean = column.reduce((total, value) => total + value, 0) / Math.max(1, column.length);
    const sd = Math.sqrt(
      column.reduce((total, value) => total + (value - mean) ** 2, 0) / Math.max(1, column.length),
    );
    const sorted = [...column].sort((a, b) => a - b);
    return {
      mean,
      sd,
      quantiles: [
        quantile(sorted, 0.05),
        quantile(sorted, 0.25),
        quantile(sorted, 0.5),
        quantile(sorted, 0.75),
        quantile(sorted, 0.95),
      ],
    };
  });
}

/** Savrulma tek sayida: varlik basina standart sapmanin ortalamasi. */
export function dispersion(weights: readonly (readonly number[])[]): number {
  const spread = weightSpread(weights);
  if (spread.length === 0) return 0;
  return spread.reduce((total, item) => total + item.sd, 0) / spread.length;
}
