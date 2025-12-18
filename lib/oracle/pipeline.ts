import { db } from "../db";
import {
  Layer1Context,
  Layer1Output,
  Layer1Error,
  Layer1Step,
  Layer2Context,
  Layer2Output,
  Layer2Error,
  Layer2Step,
  Layer3Context,
  Layer3Output,
  Layer3Error,
  Layer3Step,
  Layer4Context,
  Layer4Output,
  Layer4Error,
  Layer4Step,
  Layer5Context,
  Layer5Output,
  Layer5Error,
  Layer5Step,
} from "./types";
import { executeLayer1 } from "./layer1-decomposition";
import { executeLayer2 } from "./layer2-swarm";
import { executeLayer3 } from "./layer3-debate";
import { executeLayer4 } from "./layer4-blackswan";
import { executeLayer5 } from "./layer5-calibration";

// ============================================================
// Progress Callback Type
// ============================================================

export type ProgressCallback = (
  layer: number,
  step: Layer1Step | Layer2Step | Layer3Step | Layer4Step | Layer5Step,
  detail?: string
) => void;

// ============================================================
// Update Forecast in Database
// ============================================================

async function updateForecast(
  forecastId: string,
  updates: {
    status?: string;
    currentLayer?: number;
    errorMessage?: string;
    decomposition?: Layer1Output;
    swarmEstimates?: Layer2Output;
    debateTranscript?: Layer3Output;
    blackSwans?: Layer4Output;
    calibration?: Layer5Output;
    startedAt?: Date;
    completedAt?: Date;
    totalTokensUsed?: number;
    finalDistribution?: object;
  }
): Promise<void> {
  const data: Record<string, unknown> = {};

  if (updates.status !== undefined) {
    data.status = updates.status;
  }
  if (updates.currentLayer !== undefined) {
    data.currentLayer = updates.currentLayer;
  }
  if (updates.errorMessage !== undefined) {
    data.errorMessage = updates.errorMessage;
  }
  if (updates.decomposition !== undefined) {
    data.decomposition = JSON.stringify(updates.decomposition);
  }
  if (updates.swarmEstimates !== undefined) {
    data.swarmEstimates = JSON.stringify(updates.swarmEstimates);
  }
  if (updates.debateTranscript !== undefined) {
    data.debateTranscript = JSON.stringify(updates.debateTranscript);
  }
  if (updates.blackSwans !== undefined) {
    data.blackSwans = JSON.stringify(updates.blackSwans);
  }
  if (updates.calibration !== undefined) {
    data.calibration = JSON.stringify(updates.calibration);
  }
  if (updates.startedAt !== undefined) {
    data.startedAt = updates.startedAt;
  }
  if (updates.completedAt !== undefined) {
    data.completedAt = updates.completedAt;
  }
  if (updates.totalTokensUsed !== undefined) {
    data.totalTokensUsed = updates.totalTokensUsed;
  }
  if (updates.finalDistribution !== undefined) {
    data.finalDistribution = JSON.stringify(updates.finalDistribution);
  }

  await db.forecast.update({
    where: { id: forecastId },
    data,
  });
}

// ============================================================
// Run Layer 1
// ============================================================

export async function runLayer1(
  forecastId: string,
  statusQuo: string,
  resolutionConditions: string,
  webResearchModel: string,
  reasoningModel: string,
  onProgress?: ProgressCallback
): Promise<Layer1Output> {
  const ctx: Layer1Context = {
    forecastId,
    statusQuo,
    resolutionConditions,
    webResearchModel,
    reasoningModel,
    onProgress: (step, detail) => onProgress?.(1, step, detail),
  };

  try {
    // Update status to RUNNING, layer 1
    await updateForecast(forecastId, {
      status: "RUNNING",
      currentLayer: 1,
      startedAt: new Date(),
    });

    const output = await executeLayer1(ctx);

    // Save Layer 1 output
    await updateForecast(forecastId, {
      decomposition: output,
      currentLayer: 1,
      totalTokensUsed: output.researchMetadata?.tokensUsed || 0,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 1 failed: ${message}`,
    });
    throw error;
  }
}

// ============================================================
// Run Layer 2
// ============================================================

export async function runLayer2(
  forecastId: string,
  layer1Output: Layer1Output,
  reasoningModel: string,
  onProgress?: ProgressCallback
): Promise<Layer2Output> {
  const ctx: Layer2Context = {
    forecastId,
    reasoningModel,
    onProgress: (step, detail) => onProgress?.(2, step, detail),
  };

  try {
    // Update status to layer 2
    await updateForecast(forecastId, {
      currentLayer: 2,
    });

    const output = await executeLayer2(ctx, layer1Output);

    // Save Layer 2 output
    await updateForecast(forecastId, {
      swarmEstimates: output,
      currentLayer: 2,
      totalTokensUsed: output.metadata.tokensUsed,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer2Error = error instanceof Layer2Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 2 failed: ${message}`,
    });

    // Re-throw with context
    if (isLayer2Error) {
      throw error;
    }
    throw new Layer2Error(message, "layer2_execution", false, error instanceof Error ? error : undefined);
  }
}

// ============================================================
// Run Layer 3
// ============================================================

export async function runLayer3(
  forecastId: string,
  layer1Output: Layer1Output,
  layer2Output: Layer2Output,
  reasoningModel: string,
  onProgress?: ProgressCallback
): Promise<Layer3Output> {
  const ctx: Layer3Context = {
    forecastId,
    reasoningModel,
    onProgress: (step, detail) => onProgress?.(3, step, detail),
  };

  try {
    // Update status to layer 3
    await updateForecast(forecastId, {
      currentLayer: 3,
    });

    const output = await executeLayer3(ctx, layer2Output, layer1Output);

    // Save Layer 3 output
    await updateForecast(forecastId, {
      debateTranscript: output,
      currentLayer: 3,
      totalTokensUsed: output.metadata.tokensUsed,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer3Error = error instanceof Layer3Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 3 failed: ${message}`,
    });

    // Re-throw with context
    if (isLayer3Error) {
      throw error;
    }
    throw new Layer3Error(message, "layer3_execution", 3, false, error instanceof Error ? error : undefined);
  }
}

// ============================================================
// Run Layer 4
// ============================================================

export async function runLayer4(
  forecastId: string,
  layer1Output: Layer1Output,
  layer3Output: Layer3Output,
  webResearchModel: string,
  reasoningModel: string,
  onProgress?: ProgressCallback
): Promise<Layer4Output> {
  const ctx: Layer4Context = {
    forecastId,
    webResearchModel,
    reasoningModel,
    onProgress: (step, detail) => onProgress?.(4, step, detail),
  };

  try {
    // Update status to layer 4
    await updateForecast(forecastId, {
      currentLayer: 4,
    });

    const output = await executeLayer4(ctx, layer1Output, layer3Output);

    // Save Layer 4 output
    await updateForecast(forecastId, {
      blackSwans: output,
      currentLayer: 4,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer4Error = error instanceof Layer4Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 4 failed: ${message}`,
    });

    // Re-throw with context
    if (isLayer4Error) {
      throw error;
    }
    throw new Layer4Error(message, "layer4_execution", 1, false, error instanceof Error ? error : undefined);
  }
}

// ============================================================
// Run Layer 5
// ============================================================

export async function runLayer5(
  forecastId: string,
  layer1Output: Layer1Output,
  layer3Output: Layer3Output,
  layer4Output: Layer4Output | null,
  reasoningModel: string,
  onProgress?: ProgressCallback
): Promise<Layer5Output> {
  const ctx: Layer5Context = {
    forecastId,
    reasoningModel,
    onProgress: (step, detail) => onProgress?.(5, step, detail),
  };

  try {
    // Update status to layer 5
    await updateForecast(forecastId, {
      currentLayer: 5,
    });

    const output = await executeLayer5(ctx, layer1Output, layer3Output, layer4Output);

    // Save Layer 5 output
    await updateForecast(forecastId, {
      calibration: output,
      currentLayer: 5,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer5Error = error instanceof Layer5Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 5 failed: ${message}`,
    });

    // Re-throw with context
    if (isLayer5Error) {
      throw error;
    }
    throw new Layer5Error(message, "calibration_start", false, error instanceof Error ? error : undefined);
  }
}

// ============================================================
// Full Pipeline (Layers 1-5)
// ============================================================

export async function runForecastPipeline(
  forecastId: string,
  statusQuo: string,
  resolutionConditions: string,
  webResearchModel: string,
  reasoningModel: string,
  options?: { enableBlackSwan?: boolean },
  onProgress?: ProgressCallback
): Promise<void> {
  const enableBlackSwan = options?.enableBlackSwan ?? true;

  try {
    // Run Layer 1: Decomposition & Research
    const layer1Output = await runLayer1(
      forecastId,
      statusQuo,
      resolutionConditions,
      webResearchModel,
      reasoningModel,
      onProgress
    );

    // Run Layer 2: Parallel Estimation Swarm
    const layer2Output = await runLayer2(
      forecastId,
      layer1Output,
      reasoningModel,
      onProgress
    );

    // Run Layer 3: Adversarial Debate
    const layer3Output = await runLayer3(
      forecastId,
      layer1Output,
      layer2Output,
      reasoningModel,
      onProgress
    );

    // Run Layer 4: Black Swan Detection (optional)
    let layer4Output: Layer4Output | null = null;
    if (enableBlackSwan) {
      layer4Output = await runLayer4(
        forecastId,
        layer1Output,
        layer3Output,
        webResearchModel,
        reasoningModel,
        onProgress
      );
    }

    // Run Layer 5: Calibration & Distribution Synthesis
    const layer5Output = await runLayer5(
      forecastId,
      layer1Output,
      layer3Output,
      layer4Output,
      reasoningModel,
      onProgress
    );

    // Calculate total tokens used across all layers
    const totalTokens =
      (layer1Output.researchMetadata?.tokensUsed || 0) +
      (layer2Output.metadata.tokensUsed || 0) +
      (layer3Output.metadata.tokensUsed || 0) +
      (layer4Output?.metadata.tokensUsed || 0) +
      (layer5Output.metadata.synthesisTokensUsed || 0);

    // Base rate from Layer 1 for reference
    const baseRate = layer1Output.synthesizedBaseRate.estimate;

    // Create finalDistribution from Layer 5 calibrated output
    // Black swan metrics are optional based on whether Layer 4 was run
    const blackSwanMetrics = layer4Output ? {
      blackSwanAdjusted: layer5Output.finalDistribution.tailIntegrationApplied,
      tailAdjustments: layer4Output.integrationRecommendations.tailDistributionAdjustments,
      highImpactScenarioCount: layer4Output.integrationRecommendations.highImpactScenarios.length,
      totalBlackSwanScenarios: layer4Output.scenarios.length,
      aggregateTailRisk: {
        leftTail: layer4Output.scenarios
          .filter(s => s.impactDirection === "decrease")
          .reduce((sum, s) => sum + s.probability * s.impactMagnitude, 0),
        rightTail: layer4Output.scenarios
          .filter(s => s.impactDirection === "increase")
          .reduce((sum, s) => sum + s.probability * s.impactMagnitude, 0),
      },
    } : {
      blackSwanAdjusted: false,
      blackSwanSkipped: true,
    };

    await updateForecast(forecastId, {
      status: "COMPLETED",
      completedAt: new Date(),
      totalTokensUsed: totalTokens,
      finalDistribution: {
        finalDistribution: {
          // Layer 5 calibrated point estimate and confidence intervals
          pointEstimate: layer5Output.finalDistribution.pointEstimate,
          ci50: [layer5Output.finalDistribution.ci50.lower, layer5Output.finalDistribution.ci50.upper],
          ci90: [layer5Output.finalDistribution.ci90.lower, layer5Output.finalDistribution.ci90.upper],
          // Source indicates which layer produced this estimate
          source: "layer5_calibration",
          // Layer 2 swarm stats (pre-debate)
          swarmMean: layer2Output.aggregateStats.mean,
          swarmMedian: layer2Output.aggregateStats.median,
          swarmStdDev: layer2Output.aggregateStats.standardDeviation,
          swarmRange: layer2Output.aggregateStats.range,
          // Layer 3 debate convergence metrics
          debateConvergenceScore: layer3Output.convergenceMetrics.convergenceScore,
          debateConvergenceInterpretation: layer3Output.convergenceMetrics.convergenceInterpretation,
          initialVariance: layer3Output.convergenceMetrics.initialVariance,
          finalVariance: layer3Output.convergenceMetrics.finalVariance,
          // Layer 4 black swan metrics (conditional)
          ...blackSwanMetrics,
          // Layer 5 calibration metrics
          calibrationApplied: layer5Output.finalDistribution.calibrationApplied,
          extremizationApplied: layer5Output.finalDistribution.extremizationApplied,
          temperatureScaling: layer5Output.temperatureScaling.temperature,
          extremizationD: layer5Output.extremization.extremizationD,
          agentAgreement: layer5Output.qualityMetrics.agentAgreement,
          calibrationConfidence: layer5Output.qualityMetrics.calibrationConfidence,
          // Beta distribution parameters for visualization
          betaAlpha: layer5Output.distributionCurve.betaParams.alpha,
          betaBeta: layer5Output.distributionCurve.betaParams.beta,
          distributionPoints: layer5Output.distributionCurve.points,
          percentiles: layer5Output.distributionCurve.percentiles,
          // Synthesis output
          methodologySummary: layer5Output.synthesis.methodologySummary,
          keyFactors: layer5Output.synthesis.keyFactors,
          uncertaintySources: layer5Output.synthesis.uncertaintySources,
          confidenceStatement: layer5Output.synthesis.confidenceStatement,
          caveats: layer5Output.synthesis.caveats,
          // Quality warnings
          qualityWarnings: layer5Output.qualityMetrics.warnings,
          dataQuality: layer5Output.qualityMetrics.dataQuality,
          // Reference values
          baseRate: baseRate,
          successfulAgents: layer3Output.metadata.successfulAgents,
        },
      },
    });
  } catch (error) {
    // Error already logged by runLayer1/runLayer2/runLayer3/runLayer4
    console.error(`Pipeline failed for forecast ${forecastId}:`, error);

    // Ensure status is FAILED even if Layers didn't set it
    try {
      await updateForecast(forecastId, {
        status: "FAILED",
        errorMessage:
          error instanceof Error
            ? `Pipeline failed: ${error.message}`
            : "Pipeline failed with unknown error",
      });
    } catch (updateError) {
      console.error("Failed to update forecast status:", updateError);
    }

    throw error;
  }
}

// ============================================================
// Get Forecast Data Helper
// ============================================================

export async function getForecastForPipeline(forecastId: string): Promise<{
  id: string;
  statusQuo: string;
  resolutionConditions: string;
  webResearchModel: string;
  reasoningModel: string;
  enableBlackSwan: boolean;
  status: string;
} | null> {
  const forecast = await db.forecast.findUnique({
    where: { id: forecastId },
    select: {
      id: true,
      statusQuo: true,
      resolutionConditions: true,
      webResearchModel: true,
      reasoningModel: true,
      enableBlackSwan: true,
      status: true,
    },
  });

  return forecast;
}

// ============================================================
// Export Types
// ============================================================

export type { Layer1Output, Layer2Output, Layer3Output, Layer4Output, Layer5Output };
export { Layer1Error, Layer2Error, Layer3Error, Layer4Error, Layer5Error };
