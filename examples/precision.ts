/**
 * How much data a mean needs.
 *
 * SE(mu-hat) = sigma / sqrt(T). With annual sigma and a target precision in
 * annual terms, the required length is (sigma / SE)^2 years, whatever the
 * sampling frequency. Monthly or daily data improves the estimate of variance;
 * it does not improve the estimate of the mean.
 */
import { yearsForPrecision } from '../src/index';

console.log('Years of data needed to estimate an expected return\n');
console.log(['sigma / target', '5 pts', '2 pts', '1 pt'].map((c) => c.padStart(16)).join(''));
for (const sigma of [0.1, 0.2, 0.3]) {
  const row = [0.05, 0.02, 0.01].map((target) => yearsForPrecision(sigma, target).toFixed(0));
  console.log([`${(sigma * 100).toFixed(0)}%`, ...row].map((c) => c.padStart(16)).join(''));
}
