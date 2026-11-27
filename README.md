# The Markowitz Optimization Enigma — Michaud (1989)

Richard O. Michaud, "The Markowitz Optimization Enigma: Is 'Optimized' Optimal?", _Financial Analysts Journal_ 45(1), January–February 1989, pp. 31–42.
[doi:10.2469/faj.v45.n1.31](https://doi.org/10.2469/faj.v45.n1.31)

**This repository is a simulation study.** The paper proves no theorem and there is no closed-form result to implement. What is implemented is the experiment the paper's argument rests on, and what is verified is that the simulation itself is built correctly.

## What the paper says

Markowitz, Roy, Tobin and Sharpe all take the expected returns `mu` and the covariance matrix `Sigma` as known. In practice both are estimated from past returns, and the estimates are wrong.

Michaud's point is about what optimisation does with that error. It does not average it out. The optimiser piles weight onto assets whose returns happen to come out high in the sample and shorts the ones that happen to come out low; it selects exactly the positions that carry the largest estimation error. He calls this error maximization. The optimised portfolio is optimal for the inputs, and the inputs are noise-shaped.

The paper is a critique of practice, not of the theory. Markowitz's solution is correct for a given `mu` and `Sigma`; the problem is that they are not given.

## What is implemented

All of it in TypeScript, with no runtime dependencies.

- `universe.ts` — the true world: `n` assets with equal pairwise correlation `rho`, a common volatility, and expected returns spread evenly around a mean. Equal correlation makes the "average correlation" a single exact number; a common volatility makes the error slope a single number rather than one per asset.
- `sampling.ts` — sample estimators, `mu-hat = (1/T) sum r_t` and `Sigma-hat = (1/(T-1)) sum (r_t - mu-hat)(r_t - mu-hat)'`, correlated normal samples through a Cholesky factor, and `SE(mu-hat) = sigma / sqrt(T)`.
- `optimize.ts` — mean-variance weights with the budget constraint only, `w = Sigma^-1 1 / c + tau (Sigma^-1 mu - (b/c) Sigma^-1 1)`, solved without forming an inverse.
- `resample.ts` — the experiment: the true world is fixed, a T-month sample is drawn, the optimiser sees only the estimates, the weights are recorded, N times over. It is a generator, so progress can be reported without the module knowing anything about where it runs.
- `errorslope.ts` — the relation between each asset's estimation error and the weight it receives.
- `linalg.ts`, `random.ts` — from the Markowitz (1952) implementation, copied in so this repository stands alone.

### Why the optimiser has no lower bound

This is a modelling decision and it is not taken from the paper's text, so it is stated here.

With a long-only constraint most weights pile up at zero (58 to 85 per cent of them in the setting used here), and a distribution squeezed into `[0, 1]` cannot show what the error does. Measured, long-only scatter does not grow with correlation and even falls at `rho = 0.9`; with only the budget constraint it grows from 1.30 to 4.39. The budget-only problem is where error maximization appears in its plain form, so that is the one implemented.

### Why the error axis is relative

On each asset's own estimation error the slope of weight on error is `tau / sigma^2`, independent of correlation. Correlation makes the optimiser more sensitive and also ties the errors together, and the two effects cancel exactly; measured, the slope stays between 11.9 and 12.5 for `rho` from 0 to 0.9.

On the relative error — the asset's error minus the average error of all assets — the slope is `tau / (sigma^2 (1 - rho))` and grows tenfold over the same range. That is the mechanism: under high correlation the optimiser looks at differences between assets and turns a small relative error into a large position. `pnpm example:error-slope` prints both.

## What is deliberately left out

- **Resampled efficiency.** Michaud's own proposed remedy, which averages optimised weights across many resampled inputs. This repository's job is to show the problem; the remedies come later in the series, and resampling carries its own disputed claims that deserve a separate treatment.
- **Shrinkage and Black-Litterman.** Separate papers (Ledoit-Wolf 2004, Black-Litterman 1992).
- **The cost of the error.** What estimation error costs in certainty-equivalent terms, and which input's error costs most, are measured in the Markowitz (1952) and Chopra-Ziemba (1993) implementations. Here the question is how the optimiser reacts, not what it costs.
- **Real market data and backtests.** Every input is synthetic and every result is reproducible from a seed.

## Verification

The paper offers nothing in closed form to verify against, so the checks are on the simulation.

- **The estimators converge.** Over many samples the averages of `mu-hat` and `Sigma-hat` approach the true values, within five standard errors. Property-based over random worlds.
- **The standard error of the mean is `sigma / sqrt(T)`**, within 5 per cent at T = 12, 60 and 240.
- **The direction and size of the bias have a closed form.** With normal returns `mu-hat` and `Sigma-hat` are independent and `E[Sigma-hat^-1] = (T-1)/(T-n-2) Sigma^-1`. So on average the sample-based weights are not just noisier than the true ones but more extreme, by that factor. Measured on `tr(Sigma-hat^-1 Sigma)/n`, whose expectation is the factor itself, across 8 random set-ups with 2,000 samples each: largest relative deviation **0.00179**, against a statistical tolerance of 0.01. The weight direction itself is tested too, against its own standard error.
- **A covariance matrix that is not positive definite is rejected**, and no sample is produced from it.

Every check was confirmed to fail when the code it protects is broken on purpose: nine deliberate mutations, nine failures.

```
pnpm install
pnpm test               # 22 tests
pnpm typecheck
pnpm lint
pnpm example:resampling
pnpm example:error-slope
pnpm example:precision
```

Source comments cite this project's own requirement and plan documents by number, in Turkish; those are not part of this repository.

The interactive version, where the sample length and the correlation can be dragged and the weights watched as they scatter, is at
[berkgunberk.me/en/work/quant-papers/michaud-1989](https://berkgunberk.me/en/work/quant-papers/michaud-1989).
