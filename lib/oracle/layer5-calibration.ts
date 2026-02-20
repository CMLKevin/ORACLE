import { callReasoningModel, extractJson } from "../openrouter";
import {
  Layer5Context,
  Layer5Output,
  Layer5Error,
  Layer5Step,
  Layer1Output,
  Layer3Output,
  Layer4Output,
  Layer5Aggregation,
  TemperatureScalingParams,
  ExtremizationParams,
  Layer5ConfidenceIntervals,
  ConfidenceInterval,
  TailIntegrationResult,
  Layer5DistributionCurve,
  DistributionPoint,
  BetaDistributionParams,
  Layer5FinalDistribution,
  Layer5QualityMetrics,
  CalibrationSynthesisOutput,
  Layer5Metadata,
  // Multi-outcome types
  MultiOutcomeLayer1Output,
  MultiOutcomeLayer3Output,
  MultiOutcomeLayer4Output,
  MultiOutcomeLayer5Output,
  DirichletParameters,
  OutcomeInterval,
  MultiOutcomeCalibrationMetrics,
  LayerDistributionProgression,
  OutcomeDefinition,
  ProbabilityDistribution,
  normalizeProbabilities,
} from "./types";
import {
  CALIBRATION_SYNTHESIS_SYSTEM,
  calibrationSynthesisUser,
  // Multi-outcome prompts
  MULTI_OUTCOME_CALIBRATION_SYSTEM,
  multiOutcomeCalibrationUser,
} from "./prompts";

// ============================================================
// Debug Logging
// ============================================================

const DEBUG = process.env.DEBUG_LAYER5 === "true" || process.env.DEBUG === "true";

function debugLog(context: string, message: string, data?: unknown): void {
  if (!DEBUG) return;
  const timestamp = new Date().toISOString();
  const prefix = `[Layer5:${context}]`;
  if (data !== undefined) {
    console.log(`${timestamp} ${prefix} ${message}`, JSON.stringify(data, null, 2));
  } else {
    console.log(`${timestamp} ${prefix} ${message}`);
  }
}

// ============================================================
// Configuration
// ============================================================

const CONFIG = {
  defaultTemperature: 0.90,  // Shrinkage factor (0.85-0.95 typical)
  minTemperature: 0.80,
  maxTemperature: 0.98,
  extremizationBase: 1.2,    // Base extremization factor
  maxExtremizationD: 1.8,    // Maximum extremization
  minExtremizationD: 0.5,    // Minimum (shrinkage toward 50%)
  outlierThresholdSigma: 2.0, // Standard deviations for outlier detection
  distributionPoints: 101,    // Points for distribution curve
  ci50Sigma: 0.674,          // Z-score for 50% CI
  ci90Sigma: 1.645,          // Z-score for 90% CI
  ci95Sigma: 1.960,          // Z-score for 95% CI
  synthesisTimeout: 45000,
  synthesisTemperature: 0.3,
};

// ============================================================
// Mathematical Utilities
// ============================================================

function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0.5;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function calculateMean(values: number[]): number {
  if (values.length === 0) return 0.5;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function calculateStdDev(values: number[], mean?: number): number {
  if (values.length < 2) return 0;
  const m = mean ?? calculateMean(values);
  const squaredDiffs = values.map(v => Math.pow(v - m, 2));
  const variance = squaredDiffs.reduce((sum, v) => sum + v, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function detectOutliers(values: number[], threshold: number = CONFIG.outlierThresholdSigma): number[] {
  const mean = calculateMean(values);
  const stdDev = calculateStdDev(values, mean);
  if (stdDev === 0) return [];

  const outlierIndices: number[] = [];
  values.forEach((v, i) => {
    if (Math.abs(v - mean) > threshold * stdDev) {
      outlierIndices.push(i);
    }
  });
  return outlierIndices;
}

// Stirling's approximation for log-gamma
function logGamma(x: number): number {
  if (x <= 0) return 0;
  if (x < 1) {
    // Reflection formula (avoid infinite recursion with guard)
    if (x < 0.5) {
      return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
    }
    // Use recurrence relation: Gamma(x) = Gamma(x+1)/x
    return logGamma(x + 1) - Math.log(x);
  }
  // Stirling's approximation for x >= 1
  return 0.5 * Math.log(2 * Math.PI / x) + x * (Math.log(x + 1 / (12 * x - 1 / (10 * x))) - 1);
}

// Beta distribution PDF calculation
function betaPdf(x: number, alpha: number, beta: number): number {
  if (x <= 0 || x >= 1) return 0;
  if (alpha <= 0 || beta <= 0) return 0;

  // Use log-space to avoid overflow
  const logBeta = logGamma(alpha) + logGamma(beta) - logGamma(alpha + beta);
  const logPdf = (alpha - 1) * Math.log(x) + (beta - 1) * Math.log(1 - x) - logBeta;

  const result = Math.exp(logPdf);
  return isFinite(result) ? result : 0;
}

// Regularized incomplete beta function (continued fraction approximation)
function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  // For numerical stability, use symmetry if needed
  if (x > (a + 1) / (a + b + 2)) {
    return 1 - regularizedIncompleteBeta(1 - x, b, a);
  }

  // Lentz's algorithm for continued fraction
  const epsilon = 1e-10;
  const maxIterations = 200;

  const logPrefix = a * Math.log(x) + b * Math.log(1 - x) -
    Math.log(a) - logGamma(a) - logGamma(b) + logGamma(a + b);
  const prefix = Math.exp(logPrefix);

  if (!isFinite(prefix) || prefix === 0) {
    return x < 0.5 ? 0 : 1;
  }

  let f = 1;
  let c = 1;
  let d = 0;

  for (let m = 0; m <= maxIterations; m++) {
    const m2 = 2 * m;

    // Even term
    let an = m === 0 ? 1 : (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + an * d;
    if (Math.abs(d) < epsilon) d = epsilon;
    c = 1 + an / c;
    if (Math.abs(c) < epsilon) c = epsilon;
    d = 1 / d;
    f *= c * d;

    // Odd term
    an = -((a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + an * d;
    if (Math.abs(d) < epsilon) d = epsilon;
    c = 1 + an / c;
    if (Math.abs(c) < epsilon) c = epsilon;
    d = 1 / d;
    const delta = c * d;
    f *= delta;

    if (Math.abs(delta - 1) < epsilon) break;
  }

  const result = prefix * f;
  return isFinite(result) ? Math.max(0, Math.min(1, result)) : (x < 0.5 ? 0 : 1);
}

// Beta distribution CDF calculation
function betaCdf(x: number, alpha: number, beta: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return regularizedIncompleteBeta(x, alpha, beta);
}

// Calculate beta distribution parameters from mean and variance
function fitBetaDistribution(mean: number, variance: number): BetaDistributionParams {
  // Ensure valid inputs
  const mu = Math.max(0.01, Math.min(0.99, mean));
  const maxVariance = mu * (1 - mu); // Maximum possible variance for this mean
  const v = Math.max(0.0001, Math.min(variance, maxVariance * 0.99)); // Cap variance

  // Method of moments
  const commonFactor = (mu * (1 - mu) / v) - 1;
  let alpha = mu * commonFactor;
  let beta = (1 - mu) * commonFactor;

  // Ensure valid alpha and beta (at least 0.1)
  alpha = Math.max(0.1, Math.min(100, alpha));
  beta = Math.max(0.1, Math.min(100, beta));

  // Calculate mode (only valid for alpha > 1 and beta > 1)
  let mode: number | undefined;
  if (alpha > 1 && beta > 1) {
    mode = (alpha - 1) / (alpha + beta - 2);
  }

  return {
    alpha,
    beta,
    mode,
    variance: v,
  };
}

// Calculate percentile from beta distribution using binary search
function betaPercentile(p: number, alpha: number, beta: number): number {
  let low = 0;
  let high = 1;
  const epsilon = 0.0001;

  for (let i = 0; i < 50; i++) {
    const mid = (low + high) / 2;
    const cdf = betaCdf(mid, alpha, beta);
    if (Math.abs(cdf - p) < epsilon) return mid;
    if (cdf < p) low = mid;
    else high = mid;
  }

  return (low + high) / 2;
}

// Convert probability to log-odds
function toLogOdds(p: number): number {
  const clampedP = Math.max(0.001, Math.min(0.999, p));
  return Math.log(clampedP / (1 - clampedP));
}

// Convert log-odds to probability
function fromLogOdds(logOdds: number): number {
  // Cap log-odds to prevent overflow
  const cappedLogOdds = Math.max(-10, Math.min(10, logOdds));
  const p = 1 / (1 + Math.exp(-cappedLogOdds));
  return Math.max(0, Math.min(1, p));
}

// ============================================================
// Step 1: Median Aggregation
// ============================================================

function runMedianAggregation(
  ctx: Layer5Context,
  agentEstimates: Array<{ agentId: string; estimate: number }>
): Layer5Aggregation {
  ctx.onProgress?.("median_aggregation", "Aggregating agent estimates...");

  const estimates = agentEstimates.map(a => a.estimate);
  const rawMedian = calculateMedian(estimates);
  const rawMean = calculateMean(estimates);
  const rawStdDev = calculateStdDev(estimates, rawMean);

  // Detect outliers
  const outlierIndices = detectOutliers(estimates);
  const outlierAgents = outlierIndices.map(i => agentEstimates[i].agentId);

  // Calculate effective sample size (accounting for correlation)
  // Simple heuristic: reduce if estimates are too similar or too different
  const normalizedStdDev = rawStdDev / 0.15; // Normalize by expected std dev
  const correlationPenalty = Math.exp(-normalizedStdDev);
  const effectiveSampleSize = Math.max(1, agentEstimates.length * (1 - correlationPenalty * 0.5));

  debugLog("aggregation", "Median aggregation complete", {
    rawMedian,
    rawMean,
    rawStdDev,
    outlierCount: outlierAgents.length,
    effectiveSampleSize,
  });

  return {
    rawMedian,
    rawMean,
    rawStdDev,
    agentEstimates: agentEstimates.map(a => ({ ...a, weight: 1 })),
    outlierAgents,
    effectiveSampleSize,
  };
}

// ============================================================
// Step 2: Temperature Scaling
// ============================================================

function runTemperatureScaling(
  ctx: Layer5Context,
  aggregation: Layer5Aggregation
): TemperatureScalingParams {
  ctx.onProgress?.("temperature_scaling", "Applying temperature scaling...");

  // Calculate temperature based on effective sample size and variance
  // Higher ESS and lower variance → temperature closer to 1 (less shrinkage)
  const essFactor = Math.min(1, aggregation.effectiveSampleSize / 5);
  const varianceFactor = 1 - Math.min(1, aggregation.rawStdDev / 0.3);

  const temperature = CONFIG.minTemperature +
    (CONFIG.maxTemperature - CONFIG.minTemperature) * essFactor * varianceFactor;

  // Apply shrinkage toward 50%
  const shrinkageTarget = 0.5;
  const scaledEstimate = shrinkageTarget + (aggregation.rawMedian - shrinkageTarget) * temperature;
  const shrinkageApplied = aggregation.rawMedian - scaledEstimate;

  debugLog("temperatureScaling", "Temperature scaling applied", {
    temperature,
    rawMedian: aggregation.rawMedian,
    scaledEstimate,
    shrinkageApplied,
  });

  return {
    temperature,
    shrinkageTarget,
    scaledEstimate,
    shrinkageApplied,
  };
}

// ============================================================
// Step 3: Extremization
// ============================================================

function runExtremization(
  ctx: Layer5Context,
  aggregation: Layer5Aggregation,
  scaledEstimate: number
): ExtremizationParams {
  ctx.onProgress?.("extremization", "Calculating extremization...");

  // Calculate convergence factor (how much agents agree)
  // Low std dev → high convergence → extremize
  // High std dev → low convergence → shrink toward 50%
  const expectedStdDev = 0.12; // Expected std dev for moderate disagreement
  const convergenceFactor = Math.max(0, 1 - (aggregation.rawStdDev / expectedStdDev));

  // Calculate extremization parameter d
  // d > 1 → extremize (push away from 50%)
  // d < 1 → anti-extremize (push toward 50%)
  // d = 1 → no change
  const extremizationD = CONFIG.minExtremizationD +
    (CONFIG.maxExtremizationD - CONFIG.minExtremizationD) * convergenceFactor;

  // Apply extremization using geometric mean of odds
  // extremized = exp(d * ln(p/(1-p))) / (1 + exp(d * ln(p/(1-p))))
  const logOdds = toLogOdds(scaledEstimate);
  const extremizedLogOdds = extremizationD * logOdds;
  const extremizedEstimate = fromLogOdds(extremizedLogOdds);

  // Determine direction
  let direction: "toward_extreme" | "toward_center" | "neutral";
  if (Math.abs(extremizedEstimate - 0.5) > Math.abs(scaledEstimate - 0.5) + 0.01) {
    direction = "toward_extreme";
  } else if (Math.abs(extremizedEstimate - 0.5) < Math.abs(scaledEstimate - 0.5) - 0.01) {
    direction = "toward_center";
  } else {
    direction = "neutral";
  }

  debugLog("extremization", "Extremization applied", {
    convergenceFactor,
    extremizationD,
    scaledEstimate,
    extremizedEstimate,
    direction,
  });

  return {
    convergenceFactor,
    extremizationD,
    extremizedEstimate,
    direction,
  };
}

// ============================================================
// Step 4: Confidence Interval Generation
// ============================================================

function runConfidenceIntervalGeneration(
  ctx: Layer5Context,
  aggregation: Layer5Aggregation,
  pointEstimate: number
): Layer5ConfidenceIntervals {
  ctx.onProgress?.("confidence_intervals", "Generating confidence intervals...");

  // Use agent disagreement to inform CI width
  // Transform to ensure CIs stay in [0, 1]
  const baseStdDev = Math.max(0.02, aggregation.rawStdDev);

  // Apply logit transformation for CI calculation
  const logitEstimate = toLogOdds(pointEstimate);

  // CI in logit space (wider near 0 and 1 in probability space)
  const logitStdDev = baseStdDev / (pointEstimate * (1 - pointEstimate));
  const cappedLogitStdDev = Math.min(2, logitStdDev);

  // Calculate CIs
  const ci50: ConfidenceInterval = {
    lower: fromLogOdds(logitEstimate - CONFIG.ci50Sigma * cappedLogitStdDev),
    upper: fromLogOdds(logitEstimate + CONFIG.ci50Sigma * cappedLogitStdDev),
    level: 0.5,
  };

  const ci90: ConfidenceInterval = {
    lower: fromLogOdds(logitEstimate - CONFIG.ci90Sigma * cappedLogitStdDev),
    upper: fromLogOdds(logitEstimate + CONFIG.ci90Sigma * cappedLogitStdDev),
    level: 0.9,
  };

  const ci95: ConfidenceInterval = {
    lower: fromLogOdds(logitEstimate - CONFIG.ci95Sigma * cappedLogitStdDev),
    upper: fromLogOdds(logitEstimate + CONFIG.ci95Sigma * cappedLogitStdDev),
    level: 0.95,
  };

  // Calculate IQR and agreement level
  const interquartileRange = ci50.upper - ci50.lower;
  let agentAgreementLevel: "high" | "medium" | "low";
  if (aggregation.rawStdDev < 0.05) {
    agentAgreementLevel = "high";
  } else if (aggregation.rawStdDev < 0.12) {
    agentAgreementLevel = "medium";
  } else {
    agentAgreementLevel = "low";
  }

  debugLog("confidenceIntervals", "CIs generated", {
    ci50,
    ci90,
    interquartileRange,
    agentAgreementLevel,
  });

  return {
    ci50,
    ci90,
    ci95,
    interquartileRange,
    agentAgreementLevel,
  };
}

// ============================================================
// Step 5: Tail Integration
// ============================================================

function runTailIntegration(
  ctx: Layer5Context,
  confidenceIntervals: Layer5ConfidenceIntervals,
  layer4Output: Layer4Output | null
): TailIntegrationResult {
  ctx.onProgress?.("tail_integration", "Integrating tail risks...");

  const originalCI90: ConfidenceInterval = { ...confidenceIntervals.ci90 };
  let leftTailAdjustment = 0;
  let rightTailAdjustment = 0;
  let blackSwanScenarioCount = 0;
  let highImpactScenarioCount = 0;
  let tailRiskSummary = "No tail risk adjustments applied.";

  if (layer4Output) {
    blackSwanScenarioCount = layer4Output.scenarios.length;
    highImpactScenarioCount = layer4Output.integrationRecommendations.highImpactScenarios.length;

    // Apply tail adjustments from Layer 4
    for (const adj of layer4Output.integrationRecommendations.tailDistributionAdjustments) {
      if (adj.direction === "left_tail") {
        leftTailAdjustment += adj.magnitude;
      } else if (adj.direction === "right_tail") {
        rightTailAdjustment += adj.magnitude;
      }
    }

    // Cap adjustments
    leftTailAdjustment = Math.min(0.15, leftTailAdjustment);
    rightTailAdjustment = Math.min(0.15, rightTailAdjustment);

    if (leftTailAdjustment > 0 || rightTailAdjustment > 0) {
      tailRiskSummary = `Tail risks from ${blackSwanScenarioCount} scenarios identified. ` +
        `${highImpactScenarioCount} high-impact scenarios incorporated.`;
    }
  }

  // Apply adjustments to CI90
  const adjustedCI90: ConfidenceInterval = {
    lower: Math.max(0, originalCI90.lower - leftTailAdjustment),
    upper: Math.min(1, originalCI90.upper + rightTailAdjustment),
    level: 0.9,
  };

  debugLog("tailIntegration", "Tail integration complete", {
    leftTailAdjustment,
    rightTailAdjustment,
    originalCI90,
    adjustedCI90,
  });

  return {
    originalCI90,
    adjustedCI90,
    leftTailAdjustment,
    rightTailAdjustment,
    blackSwanScenarioCount,
    highImpactScenarioCount,
    tailRiskSummary,
  };
}

// ============================================================
// Step 6: Distribution Curve Generation
// ============================================================

function runDistributionCurveGeneration(
  ctx: Layer5Context,
  pointEstimate: number,
  confidenceIntervals: Layer5ConfidenceIntervals,
  tailIntegration: TailIntegrationResult
): Layer5DistributionCurve {
  ctx.onProgress?.("distribution_curve", "Generating distribution curve...");

  // Use adjusted CI90 width to estimate variance
  const ci90Width = tailIntegration.adjustedCI90.upper - tailIntegration.adjustedCI90.lower;
  const approximateStdDev = ci90Width / (2 * CONFIG.ci90Sigma);
  const variance = approximateStdDev * approximateStdDev;

  // Fit beta distribution
  const betaParams = fitBetaDistribution(pointEstimate, variance);

  // Generate distribution points
  const points: DistributionPoint[] = [];
  for (let i = 0; i < CONFIG.distributionPoints; i++) {
    const x = i / (CONFIG.distributionPoints - 1);
    points.push({
      x,
      pdf: betaPdf(x, betaParams.alpha, betaParams.beta),
      cdf: betaCdf(x, betaParams.alpha, betaParams.beta),
    });
  }

  // Calculate percentiles
  const percentiles = {
    p5: betaPercentile(0.05, betaParams.alpha, betaParams.beta),
    p10: betaPercentile(0.10, betaParams.alpha, betaParams.beta),
    p25: betaPercentile(0.25, betaParams.alpha, betaParams.beta),
    p50: betaPercentile(0.50, betaParams.alpha, betaParams.beta),
    p75: betaPercentile(0.75, betaParams.alpha, betaParams.beta),
    p90: betaPercentile(0.90, betaParams.alpha, betaParams.beta),
    p95: betaPercentile(0.95, betaParams.alpha, betaParams.beta),
  };

  debugLog("distributionCurve", "Distribution curve generated", {
    betaParams,
    percentiles,
  });

  return {
    betaParams,
    points,
    percentiles,
  };
}

// ============================================================
// Step 7: Calibration Synthesis (LLM Call)
// ============================================================

async function runCalibrationSynthesis(
  ctx: Layer5Context,
  question: string,
  timeframe: string,
  aggregation: Layer5Aggregation,
  temperatureScaling: TemperatureScalingParams,
  extremization: ExtremizationParams,
  confidenceIntervals: Layer5ConfidenceIntervals,
  tailIntegration: TailIntegrationResult,
  layer3Output: Layer3Output
): Promise<{ synthesis: CalibrationSynthesisOutput; tokens: number }> {
  ctx.onProgress?.("synthesis", "Generating calibration synthesis...");

  // Extract key arguments from Layer 3
  const keyArgumentsYes = layer3Output.round3.finalEstimates
    .filter(e => e.finalEstimate > 0.5)
    .map(e => e.updateReasoning)
    .slice(0, 5);

  const keyArgumentsNo = layer3Output.round3.finalEstimates
    .filter(e => e.finalEstimate <= 0.5)
    .map(e => e.updateReasoning)
    .slice(0, 5);

  try {
    const result = await callReasoningModel(
      ctx.reasoningModel,
      CALIBRATION_SYNTHESIS_SYSTEM,
      calibrationSynthesisUser(
        question,
        timeframe,
        aggregation.agentEstimates,
        {
          rawMedian: aggregation.rawMedian,
          scaledEstimate: temperatureScaling.scaledEstimate,
          extremizedEstimate: extremization.extremizedEstimate,
          temperature: temperatureScaling.temperature,
          convergenceFactor: extremization.convergenceFactor,
        },
        {
          ci50: { lower: confidenceIntervals.ci50.lower, upper: confidenceIntervals.ci50.upper },
          ci90: { lower: tailIntegration.adjustedCI90.lower, upper: tailIntegration.adjustedCI90.upper },
        },
        {
          leftTailAdjustment: tailIntegration.leftTailAdjustment,
          rightTailAdjustment: tailIntegration.rightTailAdjustment,
          highImpactScenarioCount: tailIntegration.highImpactScenarioCount,
        },
        keyArgumentsYes,
        keyArgumentsNo
      ),
      { temperature: CONFIG.synthesisTemperature }
    );

    const parsed = extractJson<CalibrationSynthesisOutput>(result.content);

    if (!parsed) {
      debugLog("synthesis", "Failed to parse synthesis output, using fallback");
      return {
        synthesis: createFallbackSynthesis(aggregation, extremization, confidenceIntervals),
        tokens: result.usage?.totalTokens ?? 0,
      };
    }

    return {
      synthesis: parsed,
      tokens: result.usage?.totalTokens ?? 0,
    };
  } catch (error) {
    debugLog("synthesis", "Synthesis call failed, using fallback", error);
    return {
      synthesis: createFallbackSynthesis(aggregation, extremization, confidenceIntervals),
      tokens: 0,
    };
  }
}

function createFallbackSynthesis(
  aggregation: Layer5Aggregation,
  extremization: ExtremizationParams,
  confidenceIntervals: Layer5ConfidenceIntervals
): CalibrationSynthesisOutput {
  return {
    methodologySummary: `The forecast was derived by aggregating ${aggregation.agentEstimates.length} agent estimates ` +
      `with a median of ${(aggregation.rawMedian * 100).toFixed(0)}%. ` +
      `After calibration adjustments, the final estimate is ${(extremization.extremizedEstimate * 100).toFixed(0)}%.`,
    keyFactors: [
      { factor: "Agent consensus", direction: "uncertain" as const, strength: "moderate" as const },
    ],
    uncertaintySources: [
      "Limited historical precedent",
      "Model uncertainty",
    ],
    confidenceStatement: `The 90% confidence interval spans from ` +
      `${(confidenceIntervals.ci90.lower * 100).toFixed(0)}% to ${(confidenceIntervals.ci90.upper * 100).toFixed(0)}%.`,
    caveats: [
      "This forecast is based on available information at time of analysis",
      "Black swan events could significantly alter the outcome",
    ],
  };
}

// ============================================================
// Quality Metrics Calculation
// ============================================================

function calculateQualityMetrics(
  aggregation: Layer5Aggregation,
  extremization: ExtremizationParams,
  tailIntegration: TailIntegrationResult
): Layer5QualityMetrics {
  // Agent agreement (inverse of std dev, normalized)
  const agentAgreement = Math.max(0, 1 - aggregation.rawStdDev / 0.25);

  // Estimate stability (based on how much calibration changed the estimate)
  const calibrationShift = Math.abs(extremization.extremizedEstimate - aggregation.rawMedian);
  const estimateStability = Math.max(0, 1 - calibrationShift / 0.2);

  // Calibration confidence
  let calibrationConfidence: "high" | "medium" | "low";
  if (agentAgreement > 0.7 && aggregation.effectiveSampleSize >= 4) {
    calibrationConfidence = "high";
  } else if (agentAgreement > 0.4 || aggregation.effectiveSampleSize >= 3) {
    calibrationConfidence = "medium";
  } else {
    calibrationConfidence = "low";
  }

  // Data quality
  let dataQuality: "excellent" | "good" | "fair" | "poor";
  if (aggregation.outlierAgents.length === 0 && agentAgreement > 0.6) {
    dataQuality = "excellent";
  } else if (aggregation.outlierAgents.length <= 1 && agentAgreement > 0.4) {
    dataQuality = "good";
  } else if (aggregation.outlierAgents.length <= 2) {
    dataQuality = "fair";
  } else {
    dataQuality = "poor";
  }

  // Generate warnings
  const warnings: string[] = [];
  if (aggregation.outlierAgents.length > 0) {
    warnings.push(`${aggregation.outlierAgents.length} agent(s) were statistical outliers`);
  }
  if (aggregation.rawStdDev > 0.15) {
    warnings.push("High disagreement among agents");
  }
  if (tailIntegration.highImpactScenarioCount > 3) {
    warnings.push("Multiple high-impact black swan scenarios identified");
  }
  if (extremization.direction === "toward_center") {
    warnings.push("Low agent convergence led to shrinkage toward 50%");
  }

  return {
    agentAgreement,
    estimateStability,
    calibrationConfidence,
    dataQuality,
    warnings,
  };
}

// ============================================================
// Main Entry Point
// ============================================================

export async function executeLayer5(
  ctx: Layer5Context,
  layer1Output: Layer1Output,
  layer3Output: Layer3Output,
  layer4Output: Layer4Output | null
): Promise<Layer5Output> {
  const startTime = Date.now();
  const stepsCompleted: string[] = [];

  ctx.onProgress?.("calibration_start", "Starting calibration and distribution synthesis...");

  const question = layer1Output.parsedQuestion.target;
  const timeframe = layer1Output.parsedQuestion.timeframe;

  // Extract agent estimates from Layer 3
  const agentEstimates = layer3Output.round3.finalEstimates.map(e => ({
    agentId: e.agentId,
    estimate: e.finalEstimate,
  }));

  if (agentEstimates.length === 0) {
    throw new Layer5Error(
      "No agent estimates available from Layer 3",
      "median_aggregation",
      false
    );
  }

  // Step 1: Median Aggregation
  const aggregationStart = Date.now();
  const aggregation = runMedianAggregation(ctx, agentEstimates);
  stepsCompleted.push("median_aggregation");

  // Step 2: Temperature Scaling
  const temperatureScaling = runTemperatureScaling(ctx, aggregation);
  stepsCompleted.push("temperature_scaling");

  // Step 3: Extremization
  const extremization = runExtremization(ctx, aggregation, temperatureScaling.scaledEstimate);
  stepsCompleted.push("extremization");

  // Step 4: Confidence Interval Generation
  const confidenceIntervals = runConfidenceIntervalGeneration(
    ctx, aggregation, extremization.extremizedEstimate
  );
  stepsCompleted.push("confidence_intervals");

  // Step 5: Tail Integration
  const tailIntegration = runTailIntegration(ctx, confidenceIntervals, layer4Output);
  stepsCompleted.push("tail_integration");

  const calibrationDuration = Date.now() - aggregationStart;

  // Step 6: Distribution Curve Generation
  const distributionCurve = runDistributionCurveGeneration(
    ctx, extremization.extremizedEstimate, confidenceIntervals, tailIntegration
  );
  stepsCompleted.push("distribution_curve");

  // Step 7: Calibration Synthesis (LLM call)
  const { synthesis, tokens: synthesisTokens } = await runCalibrationSynthesis(
    ctx, question, timeframe, aggregation, temperatureScaling,
    extremization, confidenceIntervals, tailIntegration, layer3Output
  );
  stepsCompleted.push("synthesis");

  // Calculate quality metrics
  const qualityMetrics = calculateQualityMetrics(aggregation, extremization, tailIntegration);

  // Build final distribution
  const finalDistribution: Layer5FinalDistribution = {
    pointEstimate: extremization.extremizedEstimate,
    ci50: confidenceIntervals.ci50,
    ci90: tailIntegration.adjustedCI90,
    distribution: distributionCurve,
    calibrationApplied: true,
    extremizationApplied: extremization.direction !== "neutral",
    tailIntegrationApplied: layer4Output !== null,
  };

  const totalDuration = Date.now() - startTime;
  ctx.onProgress?.("layer5_complete", `Calibration complete in ${(totalDuration / 1000).toFixed(1)}s`);

  const metadata: Layer5Metadata = {
    aggregationDurationMs: calibrationDuration,
    calibrationDurationMs: calibrationDuration,
    synthesisTokensUsed: synthesisTokens,
    totalDurationMs: totalDuration,
    stepsCompleted,
  };

  return {
    aggregation,
    temperatureScaling,
    extremization,
    confidenceIntervals,
    tailIntegration,
    distributionCurve,
    finalDistribution,
    qualityMetrics,
    synthesis,
    metadata,
  };
}

// ============================================================
// MULTI-OUTCOME LAYER 5: DIRICHLET CALIBRATION
// ============================================================

export interface MultiOutcomeLayer5Context {
  forecastId: string;
  reasoningModel: string;
  outcomes: OutcomeDefinition[];
  onProgress?: (stage: string, message: string) => void;
}

// Dirichlet-related mathematical utilities

/**
 * Compute Dirichlet alpha parameters from probabilities and concentration
 * Alpha_i = concentration * probability_i
 */
function computeDirichletAlphas(
  probs: Array<{ outcomeId: string; probability: number }>,
  concentrationSum: number
): DirichletParameters {
  const alphas = probs.map((p) => ({
    outcomeId: p.outcomeId,
    alpha: Math.max(0.1, concentrationSum * p.probability), // Minimum alpha of 0.1
  }));

  return {
    alphas,
    concentrationSum,
  };
}

/**
 * Compute confidence intervals for each outcome from Dirichlet parameters
 * Using the marginal Beta distribution for each outcome
 */
function computeOutcomeIntervals(
  dirichletParams: DirichletParameters,
  ciLevels: { ci50Sigma: number; ci90Sigma: number }
): OutcomeInterval[] {
  const totalAlpha = dirichletParams.concentrationSum;

  return dirichletParams.alphas.map((a) => {
    const alpha = a.alpha;
    const beta = totalAlpha - alpha;

    // Mean of the marginal Beta distribution
    const mean = alpha / totalAlpha;

    // Variance of the marginal Beta: alpha*beta / (totalAlpha^2 * (totalAlpha + 1))
    const variance = (alpha * beta) / (totalAlpha * totalAlpha * (totalAlpha + 1));
    const stdDev = Math.sqrt(variance);

    // Use normal approximation for confidence intervals (valid for moderate alpha)
    const ci50Lower = Math.max(0, mean - ciLevels.ci50Sigma * stdDev);
    const ci50Upper = Math.min(1, mean + ciLevels.ci50Sigma * stdDev);
    const ci90Lower = Math.max(0, mean - ciLevels.ci90Sigma * stdDev);
    const ci90Upper = Math.min(1, mean + ciLevels.ci90Sigma * stdDev);

    return {
      outcomeId: a.outcomeId,
      pointEstimate: mean,
      ci50: { lower: ci50Lower, upper: ci50Upper },
      ci90: { lower: ci90Lower, upper: ci90Upper },
    };
  });
}

/**
 * Calculate entropy ratio (0 = max entropy/uniform, 1 = deterministic)
 */
function calculateEntropyRatio(probs: number[]): number {
  const n = probs.length;
  if (n <= 1) return 1;

  // Calculate entropy
  let entropy = 0;
  for (const p of probs) {
    if (p > 0) {
      entropy -= p * Math.log(p);
    }
  }

  // Maximum entropy for n outcomes
  const maxEntropy = Math.log(n);

  // Return 1 - normalized entropy (so 0 = uniform, 1 = deterministic)
  return 1 - entropy / maxEntropy;
}

/**
 * Build layer progression from all layer outputs
 */
function buildLayerProgression(
  layer1: MultiOutcomeLayer1Output,
  layer3: MultiOutcomeLayer3Output,
  layer4: MultiOutcomeLayer4Output | null
): LayerDistributionProgression[] {
  const progression: LayerDistributionProgression[] = [];

  // Layer 1 initial distribution
  progression.push({
    layer: "Layer 1: Decomposition",
    distribution: layer1.initialDistribution,
    majorShift: undefined,
  });

  // Layer 3 synthesized distribution
  progression.push({
    layer: "Layer 3: Debate",
    distribution: layer3.synthesizedDistribution,
    majorShift: "After pairwise debate synthesis",
  });

  // Layer 4 tail-risk adjusted distribution (if available)
  if (layer4?.tailRiskAdjustedDistribution) {
    progression.push({
      layer: "Layer 4: Black Swan",
      distribution: layer4.tailRiskAdjustedDistribution,
      majorShift: "After tail risk adjustment",
    });
  }

  return progression;
}

/**
 * Run calibration synthesis to assess quality and get recommendations
 */
async function runMultiOutcomeCalibrationSynthesis(
  ctx: MultiOutcomeLayer5Context,
  questionContext: string,
  layerProgression: LayerDistributionProgression[],
  finalDistribution: Array<{ id: string; label: string; prob: number; isOther?: boolean }>
): Promise<{
  synthesis: CalibrationSynthesisOutput;
  recommendedConcentration: number;
  effectiveSampleSize: number;
  tokens: number;
}> {
  debugLog("runMultiOutcomeCalibrationSynthesis", "Starting calibration synthesis");

  ctx.onProgress?.("multi_calibration_synthesis", "Synthesizing calibration...");

  try {
    // Convert layer progression to simpler format for the prompt
    const layerProgressionSimple = layerProgression.map((lp) => ({
      layer: lp.layer,
      distribution: lp.distribution.outcomes.map((o) => ({
        id: o.outcomeId,
        prob: o.probability,
      })),
    }));

    const result = await callReasoningModel(
      ctx.reasoningModel,
      MULTI_OUTCOME_CALIBRATION_SYSTEM,
      multiOutcomeCalibrationUser(questionContext, layerProgressionSimple, finalDistribution),
      {
        temperature: 0.3,
        maxTokens: 2048,
        reasoning: true,
      }
    );

    interface RawCalibrationResult {
      qualityAssessment?: {
        convergenceLevel?: string;
        confidencePattern?: string;
        majorShifts?: string[];
        overallQuality?: number;
      };
      dirichletRecommendation?: {
        concentrationSum?: number;
        reasoning?: string;
        effectiveSampleSize?: number;
      };
      calibrationAdjustments?: Array<{
        outcomeId?: string;
        adjustmentDirection?: string;
        adjustmentReason?: string;
      }>;
      synthesisNarrative?: string;
    }

    const parsed = extractJson<RawCalibrationResult>(result.content);

    // Build keyFactors from calibration adjustments
    const keyFactors = (parsed?.calibrationAdjustments || []).map((adj) => ({
      factor: adj.adjustmentReason || "Unknown factor",
      direction: (adj.adjustmentDirection === "increase" ? "increases"
        : adj.adjustmentDirection === "decrease" ? "decreases"
        : "uncertain") as "increases" | "decreases" | "uncertain",
      strength: "moderate" as const,
    }));

    const synthesis: CalibrationSynthesisOutput = {
      methodologySummary: parsed?.synthesisNarrative ||
        `Multi-outcome Dirichlet calibration with concentration sum of ${parsed?.dirichletRecommendation?.concentrationSum || 10}`,
      keyFactors: keyFactors.length > 0 ? keyFactors : [
        { factor: "Base rate analysis", direction: "uncertain" as const, strength: "moderate" as const }
      ],
      uncertaintySources: parsed?.qualityAssessment?.majorShifts || [
        "Multi-outcome probability estimation inherent uncertainty"
      ],
      confidenceStatement: parsed?.qualityAssessment?.confidencePattern === "well-calibrated"
        ? "The distribution appears well-calibrated across all outcomes"
        : `Confidence pattern: ${parsed?.qualityAssessment?.confidencePattern || "moderate uncertainty"}`,
      caveats: [
        `Effective sample size: ${parsed?.dirichletRecommendation?.effectiveSampleSize || 10}`,
        "Probabilities represent AI-synthesized estimates, not ground truth",
      ],
    };

    return {
      synthesis,
      recommendedConcentration: parsed?.dirichletRecommendation?.concentrationSum || 10,
      effectiveSampleSize: parsed?.dirichletRecommendation?.effectiveSampleSize || 10,
      tokens: result.usage.totalTokens,
    };
  } catch (error) {
    debugLog("runMultiOutcomeCalibrationSynthesis", "Synthesis failed, using defaults", error);
    return {
      synthesis: {
        methodologySummary: "Calibration synthesis failed, using default Dirichlet parameters",
        keyFactors: [
          { factor: "Default parameters applied", direction: "uncertain" as const, strength: "weak" as const }
        ],
        uncertaintySources: ["Synthesis failed - higher uncertainty than normal"],
        confidenceStatement: "Unable to assess confidence pattern due to synthesis failure",
        caveats: ["Default Dirichlet concentration of 10 applied", "Results should be interpreted with caution"],
      },
      recommendedConcentration: 10,
      effectiveSampleSize: 10,
      tokens: 0,
    };
  }
}

/**
 * Execute Multi-Outcome Layer 5: Dirichlet Calibration
 *
 * Phases:
 * 1. Track distribution evolution across layers
 * 2. Run calibration synthesis to assess quality
 * 3. Compute Dirichlet parameters based on recommendation
 * 4. Calculate per-outcome confidence intervals
 * 5. Build final output
 */
export async function executeMultiOutcomeLayer5(
  ctx: MultiOutcomeLayer5Context,
  layer1Output: MultiOutcomeLayer1Output,
  layer3Output: MultiOutcomeLayer3Output,
  layer4Output: MultiOutcomeLayer4Output | null
): Promise<MultiOutcomeLayer5Output> {
  const startTime = Date.now();

  debugLog("executeMultiOutcomeLayer5", "=== MULTI-OUTCOME LAYER 5 STARTED ===", {
    forecastId: ctx.forecastId,
    outcomeCount: ctx.outcomes.length,
  });

  ctx.onProgress?.("multi_calibration_start", "Starting multi-outcome calibration...");

  // Phase 1: Build layer progression
  const layerProgression = buildLayerProgression(layer1Output, layer3Output, layer4Output);

  debugLog("executeMultiOutcomeLayer5", "Layer progression built", {
    layerCount: layerProgression.length,
  });

  // Get final distribution from Layer 4 (or Layer 3 if Black Swan was skipped)
  const finalProbs = layer4Output?.tailRiskAdjustedDistribution?.outcomes
    ?? layer3Output.synthesizedDistribution.outcomes;
  const questionContext = layer1Output.parsedQuestion.clarifiedQuestion;

  // Build distribution info for synthesis
  const finalDistributionInfo = finalProbs.map((o) => {
    const def = ctx.outcomes.find((d) => d.id === o.outcomeId);
    return {
      id: o.outcomeId,
      label: def?.label || o.outcomeId,
      prob: o.probability,
      isOther: def?.isOther || false,
    };
  });

  // Phase 2: Run calibration synthesis
  const {
    synthesis,
    recommendedConcentration,
    effectiveSampleSize,
    tokens: synthesisTokens,
  } = await runMultiOutcomeCalibrationSynthesis(
    ctx,
    questionContext,
    layerProgression,
    finalDistributionInfo
  );

  debugLog("executeMultiOutcomeLayer5", "Calibration synthesis complete", {
    recommendedConcentration,
    effectiveSampleSize,
  });

  // Phase 3: Compute Dirichlet parameters
  const dirichletParams = computeDirichletAlphas(finalProbs, recommendedConcentration);

  debugLog("executeMultiOutcomeLayer5", "Dirichlet parameters computed", {
    concentrationSum: dirichletParams.concentrationSum,
    alphas: dirichletParams.alphas.map((a) => ({ id: a.outcomeId, alpha: a.alpha.toFixed(2) })),
  });

  // Phase 4: Calculate per-outcome confidence intervals
  const outcomeIntervals = computeOutcomeIntervals(dirichletParams, {
    ci50Sigma: CONFIG.ci50Sigma,
    ci90Sigma: CONFIG.ci90Sigma,
  });

  debugLog("executeMultiOutcomeLayer5", "Confidence intervals computed", {
    intervals: outcomeIntervals.map((oi) => ({
      id: oi.outcomeId,
      point: (oi.pointEstimate * 100).toFixed(1) + "%",
      ci90: `[${(oi.ci90.lower * 100).toFixed(1)}%, ${(oi.ci90.upper * 100).toFixed(1)}%]`,
    })),
  });

  // Phase 5: Build final output
  const entropyRatio = calculateEntropyRatio(finalProbs.map((p) => p.probability));

  // Calculate overconfidence adjustment based on Dirichlet analysis
  const avgCI90Width = outcomeIntervals.reduce(
    (sum, oi) => sum + (oi.ci90.upper - oi.ci90.lower),
    0
  ) / outcomeIntervals.length;
  const overconfidenceAdjustment = avgCI90Width < 0.1 ? 0.05 : 0; // Widen if too narrow

  const calibrationMetrics: MultiOutcomeCalibrationMetrics = {
    effectiveSampleSize,
    overconfidenceAdjustment,
    entropyRatio,
  };

  // Apply any overconfidence adjustment to final distribution
  const finalDistribution: ProbabilityDistribution = {
    outcomes: normalizeDistributionWithOther(finalProbs, overconfidenceAdjustment, ctx.outcomes),
  };

  const totalDuration = Date.now() - startTime;

  const output: MultiOutcomeLayer5Output = {
    finalDistribution,
    dirichletParams,
    outcomeIntervals,
    calibrationMetrics,
    layerProgression,
    synthesis,
    metadata: {
      aggregationDurationMs: 0,
      calibrationDurationMs: totalDuration,
      synthesisTokensUsed: synthesisTokens,
      totalDurationMs: totalDuration,
      stepsCompleted: [
        "layer_progression_build",
        "calibration_synthesis",
        "dirichlet_computation",
        "confidence_intervals",
        "final_aggregation",
      ],
    },
  };

  debugLog("executeMultiOutcomeLayer5", "=== MULTI-OUTCOME LAYER 5 COMPLETE ===", {
    durationMs: totalDuration,
    finalDistribution: output.finalDistribution.outcomes.map((o) => ({
      id: o.outcomeId,
      prob: (o.probability * 100).toFixed(1) + "%",
    })),
  });

  ctx.onProgress?.("multi_layer5_complete", "Multi-outcome calibration complete");

  return output;
}

/**
 * Apply overconfidence adjustment by shifting probability to "Other"
 */
function normalizeDistributionWithOther(
  probs: Array<{ outcomeId: string; probability: number; confidence?: number }>,
  overconfidenceAdjustment: number,
  outcomes: OutcomeDefinition[]
): Array<{ outcomeId: string; probability: number; confidence: number }> {
  if (overconfidenceAdjustment <= 0) {
    return probs.map((p) => ({
      outcomeId: p.outcomeId,
      probability: p.probability,
      confidence: p.confidence || 0.7,
    }));
  }

  // Find the "Other" outcome
  const otherOutcome = outcomes.find((o) => o.isOther);
  if (!otherOutcome) {
    return probs.map((p) => ({
      outcomeId: p.outcomeId,
      probability: p.probability,
      confidence: p.confidence || 0.7,
    }));
  }

  // Shift some probability to "Other"
  return probs.map((p) => {
    if (p.outcomeId === otherOutcome.id) {
      return {
        outcomeId: p.outcomeId,
        probability: Math.min(0.5, p.probability + overconfidenceAdjustment),
        confidence: 0.6,
      };
    }
    // Reduce non-Other probabilities proportionally
    const reduction = overconfidenceAdjustment / (probs.length - 1);
    return {
      outcomeId: p.outcomeId,
      probability: Math.max(0.01, p.probability - reduction),
      confidence: 0.7,
    };
  });
}
