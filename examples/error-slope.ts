/**
 * Error maximization, measured.
 *
 * Each point is one asset in one trial: its estimation error against the
 * weight the optimiser gave it, minus the weight it would have had with the
 * true parameters. The pooled least-squares slope is printed on two axes.
 *
 * On the asset's own error the slope is tau / sigma^2 and does not depend on
 * correlation at all: correlation makes the optimiser more sensitive, and it
 * also ties the errors together, and the two effects cancel exactly.
 *
 * On the relative error (the asset's error minus the average error of all
 * assets) the slope is tau / (sigma^2 (1 - rho)) and grows tenfold between
 * rho = 0 and rho = 0.9. That is the mechanism: under high correlation the
 * optimiser looks at the differences between assets and turns a small
 * relative error into a large position.
 *
 * The measured slope sits above the formula by about (T-1)/(T-n-2), because
 * the covariance matrix is estimated too and the inverse of a sample
 * covariance is inflated by exactly that factor on average.
 */
import { errorPoints, fitSlope, inverseInflation, resampleAll, theoreticalSlope } from '../src/index';

const base = { assets: 8, meanReturn: 0.1, meanSpread: 0.08, volatility: 0.2 };
const tolerance = 0.5;
const periods = 60;

console.log(`Slope of weight deviation on estimation error (8 assets, T = ${String(periods)}, 500 trials)\n`);
console.log(['rho', 'own error', 'relative', 'formula', 'ratio'].map((c) => c.padStart(12)).join(''));

for (const correlation of [0, 0.3, 0.6, 0.9]) {
  const result = resampleAll({
    universe: { ...base, correlation },
    periods,
    trials: 500,
    tolerance,
    seed: 1989,
  });
  const relative = fitSlope(errorPoints(result.weights, result.errors, result.trueWeights)).slope;
  const own = fitSlope(
    result.weights.flatMap((row, trial) =>
      row.map((weight, i) => ({
        x: result.errors[trial]?.[i] ?? 0,
        y: weight - (result.trueWeights[i] ?? 0),
      })),
    ),
  ).slope;
  const formula = theoreticalSlope(tolerance, base.volatility, correlation);
  console.log(
    [correlation.toFixed(1), own.toFixed(1), relative.toFixed(1), formula.toFixed(1), (relative / formula).toFixed(3)]
      .map((c) => c.padStart(12))
      .join(''),
  );
}
console.log(`\n(T-1)/(T-n-2) = ${inverseInflation(periods, base.assets).toFixed(3)}`);
