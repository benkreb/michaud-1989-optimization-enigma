/**
 * PRD 07 §5 — public API.
 *
 * PRNG, normal uretimi, Cholesky ve dogrusal sistem cozucu `markowitz-1952`'den
 * PAYLASILIYOR (plan 07 D6, plan 06 D7 ile ayni desen); o klasor okunuyor,
 * degistirilmiyor. Repo cikarildiginda bu moduller
 * `michaud-1989-optimization-enigma` icine kopyalanacak ve PRD §5'in "repo'lar
 * birbirine referans vermez" kurali orada saglanacak.
 */

export { buildUniverse } from './universe';
export {
  choleskyOf,
  drawSample,
  sampleMoments,
  standardError,
  yearsForPrecision,
} from './sampling';
export { equalWeights, inverseInflation, optimalWeights, riskyDirection } from './optimize';
export {
  dispersion,
  resampleAll,
  runResampling,
  weightSpread,
  type ResampleParams,
  type ResampleResult,
  type WeightSpread,
} from './resample';
export {
  errorPoints,
  fitSlope,
  relativeErrors,
  theoreticalSlope,
  type ErrorPoint,
  type ErrorSlope,
} from './errorslope';
export { PERIODS_PER_YEAR, type SampleMoments, type Universe, type UniverseParams } from './types';
