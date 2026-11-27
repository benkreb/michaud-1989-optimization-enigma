/**
 * The same world, sampled again and again.
 *
 * The true expected returns and covariance matrix stay fixed. Each trial draws
 * T months from that world, estimates the mean and covariance from the sample,
 * and optimises with the estimates. The table prints how far the weights
 * scatter across trials, as the average per-asset standard deviation.
 *
 * Two things to read off it. The scatter shrinks as T grows, roughly with
 * 1/sqrt(T), but at fifty years of monthly data it is still far from zero. And
 * it grows with correlation: choosing between assets that resemble each other
 * is fragile. The 1/N portfolio estimates nothing and does not move at all.
 */
import { dispersion, resampleAll } from '../src/index';

const universe = { assets: 8, correlation: 0.3, meanReturn: 0.1, meanSpread: 0.08, volatility: 0.2 };
const periods = [24, 60, 120, 240, 600];
const correlations = [0, 0.3, 0.6, 0.9];

console.log('Average per-asset standard deviation of the optimised weights');
console.log('(8 assets, 500 trials, risk tolerance 0.5; 1/N scatter is exactly 0)\n');
console.log(['rho / T (months)', ...periods.map(String)].map((cell) => cell.padStart(10)).join(''));

for (const correlation of correlations) {
  const row = periods.map((months) => {
    const result = resampleAll({
      universe: { ...universe, correlation },
      periods: months,
      trials: 500,
      tolerance: 0.5,
      seed: 1989,
    });
    return dispersion(result.weights).toFixed(2);
  });
  console.log([correlation.toFixed(1), ...row].map((cell) => cell.padStart(10)).join(''));
}
