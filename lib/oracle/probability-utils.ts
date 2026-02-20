/**
 * Probability Distribution Utilities for Multi-Outcome Forecasting
 *
 * This module provides mathematical functions for:
 * - Bradley-Terry model synthesis from pairwise comparisons
 * - Jensen-Shannon divergence for distribution comparison
 * - Dirichlet distribution utilities for calibration
 * - Beta distribution quantiles for confidence intervals
 */

import type {
  OutcomeDefinition,
  OutcomeProbability,
  ProbabilityDistribution,
  PairwiseComparison,
  DirichletParameters,
  DirichletAlpha,
  OutcomeInterval,
} from "./types";

// ============================================================
// Bradley-Terry Model Implementation
// ============================================================

/**
 * Synthesize a probability distribution from pairwise comparison odds
 * using the Bradley-Terry model.
 *
 * The Bradley-Terry model finds strength parameters such that:
 * P(A beats B) = strength(A) / (strength(A) + strength(B))
 *
 * @param comparisons - Array of pairwise comparisons with odds ratios
 * @param outcomes - Array of outcome definitions
 * @param maxIterations - Maximum iterations for convergence
 * @param tolerance - Convergence tolerance
 */
export function bradleyTerrySynthesis(
  comparisons: PairwiseComparison[],
  outcomes: OutcomeDefinition[],
  maxIterations: number = 100,
  tolerance: number = 0.0001
): ProbabilityDistribution {
  const n = outcomes.length;
  const outcomeIds = outcomes.map(o => o.id);

  // Initialize strengths equally
  const strengths: Record<string, number> = {};
  outcomeIds.forEach(id => {
    strengths[id] = 1.0;
  });

  // Build odds matrix from comparisons
  const oddsMatrix: Record<string, Record<string, number>> = {};
  outcomeIds.forEach(id => {
    oddsMatrix[id] = {};
  });

  for (const comparison of comparisons) {
    const odds = comparison.finalRelativeOdds;
    oddsMatrix[comparison.outcomeA][comparison.outcomeB] = odds;
    oddsMatrix[comparison.outcomeB][comparison.outcomeA] = 1 / odds;
  }

  // Iterative update to find strengths
  for (let iter = 0; iter < maxIterations; iter++) {
    const newStrengths: Record<string, number> = {};
    let maxDelta = 0;

    for (const id of outcomeIds) {
      let numerator = 0;
      let denominator = 0;

      for (const otherId of outcomeIds) {
        if (id === otherId) continue;

        // Get the odds ratio (if comparison exists)
        const odds = oddsMatrix[id]?.[otherId];
        if (odds !== undefined) {
          // From Bradley-Terry: expected wins for i against j
          const pij = strengths[id] / (strengths[id] + strengths[otherId]);
          numerator += odds > 1 ? 1 : odds; // Weight by evidence
          denominator += 1 / (strengths[id] + strengths[otherId]);
        }
      }

      // Update strength
      if (denominator > 0) {
        newStrengths[id] = numerator / denominator;
      } else {
        newStrengths[id] = strengths[id];
      }

      maxDelta = Math.max(maxDelta, Math.abs(newStrengths[id] - strengths[id]));
    }

    // Normalize strengths to prevent overflow
    const sumStrengths = Object.values(newStrengths).reduce((a, b) => a + b, 0);
    outcomeIds.forEach(id => {
      strengths[id] = newStrengths[id] / sumStrengths;
    });

    // Check convergence
    if (maxDelta < tolerance) {
      break;
    }
  }

  // Convert strengths to probabilities
  const totalStrength = Object.values(strengths).reduce((a, b) => a + b, 0);
  const outcomeProbabilities: OutcomeProbability[] = outcomes.map(o => ({
    outcomeId: o.id,
    probability: strengths[o.id] / totalStrength,
    confidence: 0.75, // Base confidence from Bradley-Terry
  }));

  return {
    outcomes: outcomeProbabilities,
    dominantOutcome: outcomeProbabilities.reduce((a, b) =>
      a.probability > b.probability ? a : b
    ).outcomeId,
  };
}

/**
 * Check consistency of pairwise comparisons (transitivity)
 * Returns a score from 0 (inconsistent) to 1 (perfectly consistent)
 */
export function checkPairwiseConsistency(
  comparisons: PairwiseComparison[],
  outcomes: OutcomeDefinition[]
): number {
  if (comparisons.length < 3) return 1.0;

  const outcomeIds = outcomes.map(o => o.id);

  // Build odds matrix
  const odds: Record<string, Record<string, number>> = {};
  outcomeIds.forEach(id => { odds[id] = {}; });

  for (const c of comparisons) {
    odds[c.outcomeA][c.outcomeB] = c.finalRelativeOdds;
    odds[c.outcomeB][c.outcomeA] = 1 / c.finalRelativeOdds;
  }

  // Check transitivity for all triplets
  let consistentTriplets = 0;
  let totalTriplets = 0;

  for (let i = 0; i < outcomeIds.length; i++) {
    for (let j = i + 1; j < outcomeIds.length; j++) {
      for (let k = j + 1; k < outcomeIds.length; k++) {
        const a = outcomeIds[i];
        const b = outcomeIds[j];
        const c = outcomeIds[k];

        // Check if A>B and B>C implies A>C
        const ab = odds[a]?.[b];
        const bc = odds[b]?.[c];
        const ac = odds[a]?.[c];

        if (ab !== undefined && bc !== undefined && ac !== undefined) {
          totalTriplets++;

          // Expected: if ab > 1 and bc > 1, then ac should be > 1
          const expectedAC = ab * bc;
          const ratio = Math.min(ac / expectedAC, expectedAC / ac);

          // If ratio is close to 1, it's consistent
          if (ratio > 0.5) {
            consistentTriplets++;
          }
        }
      }
    }
  }

  return totalTriplets > 0 ? consistentTriplets / totalTriplets : 1.0;
}

// ============================================================
// Jensen-Shannon Divergence
// ============================================================

/**
 * Calculate Kullback-Leibler divergence from P to Q
 * KL(P || Q) = sum(P(x) * log(P(x) / Q(x)))
 *
 * Uses a small epsilon to prevent division by zero and numerical instability
 */
function klDivergence(p: number[], q: number[]): number {
  const EPSILON = 1e-10; // Small value to prevent log(0) and division by zero
  let sum = 0;

  for (let i = 0; i < p.length; i++) {
    // Add epsilon to both to ensure numerical stability
    const pVal = Math.max(p[i], EPSILON);
    const qVal = Math.max(q[i], EPSILON);

    if (pVal > EPSILON) {
      sum += pVal * Math.log(pVal / qVal);
    }
  }

  // Clamp result to reasonable bounds (KL divergence should be non-negative and finite)
  return Math.max(0, Math.min(sum, 100));
}

/**
 * Calculate Jensen-Shannon divergence between two distributions
 * JSD(P || Q) = 0.5 * KL(P || M) + 0.5 * KL(Q || M) where M = 0.5 * (P + Q)
 *
 * Returns a value between 0 (identical) and 1 (completely different)
 */
export function jensenShannonDivergence(
  dist1: ProbabilityDistribution,
  dist2: ProbabilityDistribution
): number {
  // Ensure same outcome order
  const outcomeIds = dist1.outcomes.map(o => o.outcomeId);

  const p = outcomeIds.map(id =>
    dist1.outcomes.find(o => o.outcomeId === id)?.probability || 0
  );
  const q = outcomeIds.map(id =>
    dist2.outcomes.find(o => o.outcomeId === id)?.probability || 0
  );

  // Calculate midpoint distribution
  const m = p.map((pi, i) => 0.5 * (pi + q[i]));

  // JSD = 0.5 * KL(P||M) + 0.5 * KL(Q||M)
  const jsd = 0.5 * klDivergence(p, m) + 0.5 * klDivergence(q, m);

  // Normalize to [0, 1] using log base 2
  return jsd / Math.log(2);
}

/**
 * Calculate average pairwise Jensen-Shannon divergence across multiple distributions
 * Useful for measuring swarm disagreement
 */
export function averageJSD(distributions: ProbabilityDistribution[]): number {
  if (distributions.length < 2) return 0;

  let totalJSD = 0;
  let count = 0;

  for (let i = 0; i < distributions.length; i++) {
    for (let j = i + 1; j < distributions.length; j++) {
      totalJSD += jensenShannonDivergence(distributions[i], distributions[j]);
      count++;
    }
  }

  return totalJSD / count;
}

// ============================================================
// Dirichlet Distribution Utilities
// ============================================================

/**
 * Fit Dirichlet parameters from a set of distributions
 * Uses method of moments estimation
 *
 * @param distributions - Array of probability distributions from different sources
 * @param baseConcentration - Base concentration parameter (higher = more confident)
 */
export function fitDirichletParameters(
  distributions: ProbabilityDistribution[],
  baseConcentration: number = 10
): DirichletParameters {
  if (distributions.length === 0) {
    throw new Error("Need at least one distribution to fit Dirichlet");
  }

  const outcomeIds = distributions[0].outcomes.map(o => o.outcomeId);
  const n = outcomeIds.length;

  // Calculate mean probability for each outcome
  const means: Record<string, number> = {};
  outcomeIds.forEach(id => {
    means[id] = distributions.reduce((sum, dist) => {
      const prob = dist.outcomes.find(o => o.outcomeId === id)?.probability || 0;
      return sum + prob;
    }, 0) / distributions.length;
  });

  // Calculate variance for each outcome
  const variances: Record<string, number> = {};
  outcomeIds.forEach(id => {
    const mean = means[id];
    variances[id] = distributions.reduce((sum, dist) => {
      const prob = dist.outcomes.find(o => o.outcomeId === id)?.probability || 0;
      return sum + (prob - mean) ** 2;
    }, 0) / distributions.length;
  });

  // Estimate concentration from variance
  // For Dirichlet: Var(X_i) = alpha_i * (sum - alpha_i) / (sum^2 * (sum + 1))
  // Simplified estimation: lower variance = higher concentration
  const avgVariance = Object.values(variances).reduce((a, b) => a + b, 0) / n;
  const varianceFactor = avgVariance > 0 ? Math.sqrt(0.01 / avgVariance) : 2;
  const adjustedConcentration = Math.max(2, Math.min(100, baseConcentration * varianceFactor));

  // Calculate alpha parameters
  const alphas: DirichletAlpha[] = outcomeIds.map(id => ({
    outcomeId: id,
    alpha: Math.max(0.5, means[id] * adjustedConcentration),
  }));

  const concentrationSum = alphas.reduce((sum, a) => sum + a.alpha, 0);

  return {
    alphas,
    concentrationSum,
  };
}

/**
 * Calculate the mean of a Dirichlet distribution
 * Mean(X_i) = alpha_i / sum(alpha)
 */
export function dirichletMean(params: DirichletParameters): ProbabilityDistribution {
  const sum = params.concentrationSum;

  return {
    outcomes: params.alphas.map(a => ({
      outcomeId: a.outcomeId,
      probability: a.alpha / sum,
      confidence: Math.min(0.95, sum / 50), // Higher concentration = higher confidence
    })),
  };
}

// ============================================================
// Beta Distribution Utilities (for marginal CIs)
// ============================================================

/**
 * Approximate Beta distribution quantile using Wilson-Hilferty approximation
 * This is a reasonable approximation for alpha, beta > 1
 */
function betaQuantile(alpha: number, beta: number, p: number): number {
  // Use normal approximation for beta distribution
  const mean = alpha / (alpha + beta);
  const variance = (alpha * beta) / ((alpha + beta) ** 2 * (alpha + beta + 1));
  const stdDev = Math.sqrt(variance);

  // Normal quantile approximation
  const z = normalQuantile(p);

  // Clamp to [0, 1]
  return Math.max(0, Math.min(1, mean + z * stdDev));
}

/**
 * Normal distribution quantile (inverse CDF)
 * Uses Hastings' approximation
 */
function normalQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;

  // Coefficients for Hastings' approximation
  const a0 = 2.515517;
  const a1 = 0.802853;
  const a2 = 0.010328;
  const b1 = 1.432788;
  const b2 = 0.189269;
  const b3 = 0.001308;

  const sign = p < 0.5 ? -1 : 1;
  const q = p < 0.5 ? p : 1 - p;
  const t = Math.sqrt(-2 * Math.log(q));

  const z = t - (a0 + a1 * t + a2 * t * t) / (1 + b1 * t + b2 * t * t + b3 * t * t * t);

  return sign * z;
}

/**
 * Calculate confidence intervals for each outcome from Dirichlet parameters
 * Each marginal of Dirichlet(alpha_1, ..., alpha_n) is Beta(alpha_i, sum - alpha_i)
 */
export function calculateOutcomeIntervals(
  params: DirichletParameters
): OutcomeInterval[] {
  const sum = params.concentrationSum;

  return params.alphas.map(({ outcomeId, alpha }) => {
    const beta = sum - alpha;
    const mean = alpha / sum;

    return {
      outcomeId,
      pointEstimate: mean,
      ci50: {
        lower: betaQuantile(alpha, beta, 0.25),
        upper: betaQuantile(alpha, beta, 0.75),
      },
      ci90: {
        lower: betaQuantile(alpha, beta, 0.05),
        upper: betaQuantile(alpha, beta, 0.95),
      },
    };
  });
}

// ============================================================
// Distribution Aggregation Utilities
// ============================================================

/**
 * Aggregate multiple distributions using geometric mean (log-odds averaging)
 * This is more appropriate for probability aggregation than arithmetic mean
 */
export function aggregateDistributionsGeometric(
  distributions: ProbabilityDistribution[]
): ProbabilityDistribution {
  if (distributions.length === 0) {
    throw new Error("Need at least one distribution to aggregate");
  }

  const outcomeIds = distributions[0].outcomes.map(o => o.outcomeId);

  // Calculate geometric mean for each outcome
  const geoMeans: Record<string, number> = {};

  for (const id of outcomeIds) {
    const logSum = distributions.reduce((sum, dist) => {
      const prob = dist.outcomes.find(o => o.outcomeId === id)?.probability || 0.001;
      return sum + Math.log(Math.max(prob, 0.001)); // Avoid log(0)
    }, 0);

    geoMeans[id] = Math.exp(logSum / distributions.length);
  }

  // Normalize to sum to 1
  const total = Object.values(geoMeans).reduce((a, b) => a + b, 0);

  const outcomes: OutcomeProbability[] = outcomeIds.map(id => ({
    outcomeId: id,
    probability: geoMeans[id] / total,
    confidence: 0.7,
  }));

  return {
    outcomes,
    dominantOutcome: outcomes.reduce((a, b) =>
      a.probability > b.probability ? a : b
    ).outcomeId,
  };
}

/**
 * Calculate per-outcome disagreement metrics across distributions
 */
export function calculateOutcomeDisagreement(
  distributions: ProbabilityDistribution[],
  outcomes: OutcomeDefinition[]
): Array<{ outcomeId: string; standardDeviation: number; range: { min: number; max: number }; coefficientOfVariation: number }> {
  return outcomes.map(outcome => {
    const probs = distributions.map(d =>
      d.outcomes.find(o => o.outcomeId === outcome.id)?.probability || 0
    );

    const mean = probs.reduce((a, b) => a + b, 0) / probs.length;
    const variance = probs.reduce((sum, p) => sum + (p - mean) ** 2, 0) / probs.length;
    const stdDev = Math.sqrt(variance);

    return {
      outcomeId: outcome.id,
      standardDeviation: stdDev,
      range: { min: Math.min(...probs), max: Math.max(...probs) },
      coefficientOfVariation: mean > 0 ? stdDev / mean : 0,
    };
  });
}

// ============================================================
// Probability Transfer Utilities (for Black Swan)
// ============================================================

/**
 * Apply probability transfers to a distribution
 * Ensures the result still sums to 1 and all probabilities are non-negative
 */
export function applyProbabilityTransfers(
  baseDistribution: ProbabilityDistribution,
  transfers: Array<{ fromOutcome: string; toOutcome: string; transferAmount: number; likelihood: number }>
): ProbabilityDistribution {
  // Clone probabilities
  const probs: Record<string, number> = {};
  baseDistribution.outcomes.forEach(o => {
    probs[o.outcomeId] = o.probability;
  });

  // Apply each transfer weighted by likelihood
  for (const transfer of transfers) {
    const amount = transfer.transferAmount * transfer.likelihood;
    const fromCurrent = probs[transfer.fromOutcome] || 0;

    // Can't transfer more than what's available
    const actualTransfer = Math.min(amount, fromCurrent * 0.9); // Keep at least 10%

    probs[transfer.fromOutcome] = Math.max(0, fromCurrent - actualTransfer);
    probs[transfer.toOutcome] = (probs[transfer.toOutcome] || 0) + actualTransfer;
  }

  // Renormalize
  const total = Object.values(probs).reduce((a, b) => a + b, 0);

  return {
    outcomes: baseDistribution.outcomes.map(o => ({
      outcomeId: o.outcomeId,
      probability: probs[o.outcomeId] / total,
      confidence: o.confidence * 0.95, // Slightly lower confidence after transfers
    })),
  };
}

// ============================================================
// Entropy Utilities
// ============================================================

/**
 * Calculate the entropy ratio (actual/maximum)
 * 0 = completely certain (one outcome has 100%)
 * 1 = maximum uncertainty (uniform distribution)
 */
export function entropyRatio(distribution: ProbabilityDistribution): number {
  const n = distribution.outcomes.length;
  const maxEntropy = Math.log2(n);

  if (maxEntropy === 0) return 1;

  const entropy = -distribution.outcomes.reduce((sum, o) => {
    if (o.probability <= 0) return sum;
    return sum + o.probability * Math.log2(o.probability);
  }, 0);

  return entropy / maxEntropy;
}
