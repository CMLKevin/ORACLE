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
  // Multi-outcome types
  OutcomeDefinition,
  QuestionType,
  MultiOutcomeLayer1Output,
  MultiOutcomeLayer2Output,
  MultiOutcomeLayer3Output,
  MultiOutcomeLayer4Output,
  MultiOutcomeLayer5Output,
} from "./types";
import {
  executeLayer1,
  executeMultiOutcomeLayer1,
  MultiOutcomeLayer1Context,
} from "./layer1-decomposition";
import {
  executeLayer2,
  executeMultiOutcomeLayer2,
  MultiOutcomeLayer2Context,
} from "./layer2-swarm";
import {
  executeLayer3,
  executeMultiOutcomeLayer3,
  MultiOutcomeLayer3Context,
} from "./layer3-debate";
import {
  executeLayer4,
  executeMultiOutcomeLayer4,
  MultiOutcomeLayer4Context,
} from "./layer4-blackswan";
import {
  executeLayer5,
  executeMultiOutcomeLayer5,
  MultiOutcomeLayer5Context,
} from "./layer5-calibration";
import { createScopedLogger } from "./terminal-ui";

// ============================================================
// Progress Callback Type
// ============================================================

export type ProgressCallback = (
  layer: number,
  step: Layer1Step | Layer2Step | Layer3Step | Layer4Step | Layer5Step,
  detail?: string
) => void;

const PIPELINE_DEBUG = process.env.DEBUG_PIPELINE === "true" || process.env.DEBUG === "true";
const pipelineLogger = createScopedLogger({ scope: "PIPELINE", debug: PIPELINE_DEBUG });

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
  pipelineLogger.info("runLayer1", "Initializing Layer 1 decomposition", {
    forecastId,
    webResearchModel,
    reasoningModel,
  });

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

    pipelineLogger.success("runLayer1", "Layer 1 completed", {
      forecastId,
      tokensUsed: output.researchMetadata?.tokensUsed || 0,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 1 failed: ${message}`,
    });
    pipelineLogger.error("runLayer1", `Layer 1 failed for forecast ${forecastId}`, error);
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
  pipelineLogger.info("runLayer2", "Initializing Layer 2 swarm estimation", {
    forecastId,
    reasoningModel,
  });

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

    pipelineLogger.success("runLayer2", "Layer 2 completed", {
      forecastId,
      tokensUsed: output.metadata.tokensUsed,
      successfulAgents: output.metadata.successfulAgents,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer2Error = error instanceof Layer2Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 2 failed: ${message}`,
    });
    pipelineLogger.error("runLayer2", `Layer 2 failed for forecast ${forecastId}`, error);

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
  pipelineLogger.info("runLayer3", "Initializing Layer 3 adversarial debate", {
    forecastId,
    reasoningModel,
  });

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

    pipelineLogger.success("runLayer3", "Layer 3 completed", {
      forecastId,
      tokensUsed: output.metadata.tokensUsed,
      successfulAgents: output.metadata.successfulAgents,
      convergenceScore: output.convergenceMetrics.convergenceScore,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer3Error = error instanceof Layer3Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 3 failed: ${message}`,
    });
    pipelineLogger.error("runLayer3", `Layer 3 failed for forecast ${forecastId}`, error);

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
  pipelineLogger.info("runLayer4", "Initializing Layer 4 black swan analysis", {
    forecastId,
    webResearchModel,
    reasoningModel,
  });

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

    pipelineLogger.success("runLayer4", "Layer 4 completed", {
      forecastId,
      scenarios: output.scenarios.length,
      tokensUsed: output.metadata.tokensUsed,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer4Error = error instanceof Layer4Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 4 failed: ${message}`,
    });
    pipelineLogger.error("runLayer4", `Layer 4 failed for forecast ${forecastId}`, error);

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
  pipelineLogger.info("runLayer5", "Initializing Layer 5 calibration", {
    forecastId,
    reasoningModel,
    withBlackSwan: Boolean(layer4Output),
  });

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

    pipelineLogger.success("runLayer5", "Layer 5 completed", {
      forecastId,
      synthesisTokensUsed: output.metadata.synthesisTokensUsed,
      pointEstimate: output.finalDistribution.pointEstimate,
    });

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const isLayer5Error = error instanceof Layer5Error;

    await updateForecast(forecastId, {
      status: "FAILED",
      errorMessage: `Layer 5 failed: ${message}`,
    });
    pipelineLogger.error("runLayer5", `Layer 5 failed for forecast ${forecastId}`, error);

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
  options?: {
    enableBlackSwan?: boolean;
    startFromLayer?: 1 | 2 | 3 | 4 | 5;
    layer1Output?: Layer1Output;
    layer2Output?: Layer2Output;
    layer3Output?: Layer3Output;
    layer4Output?: Layer4Output | null;
  },
  onProgress?: ProgressCallback
): Promise<void> {
  const enableBlackSwan = options?.enableBlackSwan ?? true;
  const startFromLayer = options?.startFromLayer ?? 1;

  if (!Number.isInteger(startFromLayer) || startFromLayer < 1 || startFromLayer > 5) {
    throw new Error(`Invalid startFromLayer: ${startFromLayer}`);
  }

  try {
    pipelineLogger.banner(
      "runForecastPipeline",
      "ORACLE PIPELINE: BINARY FORECAST EXECUTION",
      [
        `Forecast ID: ${forecastId}`,
        `Start Layer: ${startFromLayer}`,
        `Black Swan Enabled: ${String(enableBlackSwan)}`,
        `Reasoning Model: ${reasoningModel}`,
        `Research Model: ${webResearchModel}`,
      ],
      "info"
    );

    // If resuming from later layer, explicitly reset runtime status/timer.
    if (startFromLayer > 1) {
      pipelineLogger.warn("runForecastPipeline", "Resuming from intermediate layer", {
        forecastId,
        startFromLayer,
      });
      await updateForecast(forecastId, {
        status: "RUNNING",
        currentLayer: startFromLayer,
        startedAt: new Date(),
      });
    }

    // Run Layer 1: Decomposition & Research (or reuse cached output)
    let layer1Output: Layer1Output;
    if (startFromLayer <= 1) {
      layer1Output = await runLayer1(
        forecastId,
        statusQuo,
        resolutionConditions,
        webResearchModel,
        reasoningModel,
        onProgress
      );
    } else {
      if (!options?.layer1Output) {
        throw new Error("Layer 1 output is required when resuming from layer 2 or later");
      }
      layer1Output = options.layer1Output;
    }

    // Run Layer 2: Parallel Estimation Swarm (or reuse cached output)
    let layer2Output: Layer2Output;
    if (startFromLayer <= 2) {
      layer2Output = await runLayer2(
        forecastId,
        layer1Output,
        reasoningModel,
        onProgress
      );
    } else {
      if (!options?.layer2Output) {
        throw new Error("Layer 2 output is required when resuming from layer 3 or later");
      }
      layer2Output = options.layer2Output;
    }

    // Run Layer 3: Adversarial Debate (or reuse cached output)
    let layer3Output: Layer3Output;
    if (startFromLayer <= 3) {
      layer3Output = await runLayer3(
        forecastId,
        layer1Output,
        layer2Output,
        reasoningModel,
        onProgress
      );
    } else {
      if (!options?.layer3Output) {
        throw new Error("Layer 3 output is required when resuming from layer 4 or later");
      }
      layer3Output = options.layer3Output;
    }

    // Run Layer 4: Black Swan Detection (optional, or reuse cached output)
    let layer4Output: Layer4Output | null = null;
    if (enableBlackSwan) {
      if (startFromLayer <= 4) {
        layer4Output = await runLayer4(
          forecastId,
          layer1Output,
          layer3Output,
          webResearchModel,
          reasoningModel,
          onProgress
        );
      } else {
        if (!options?.layer4Output) {
          throw new Error("Layer 4 output is required when resuming from layer 5 with black swan enabled");
        }
        layer4Output = options.layer4Output;
      }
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

    pipelineLogger.banner(
      "runForecastPipeline",
      "ORACLE PIPELINE: BINARY FORECAST COMPLETED",
      [
        `Forecast ID: ${forecastId}`,
        `Total Tokens: ${totalTokens}`,
        `Point Estimate: ${(layer5Output.finalDistribution.pointEstimate * 100).toFixed(2)}%`,
        `Black Swan Path: ${enableBlackSwan ? "enabled" : "skipped"}`,
      ],
      "success"
    );
  } catch (error) {
    // Error already logged by runLayer1/runLayer2/runLayer3/runLayer4
    pipelineLogger.banner(
      "runForecastPipeline",
      "ORACLE PIPELINE: BINARY FORECAST FAILED",
      [`Forecast ID: ${forecastId}`],
      "error"
    );
    pipelineLogger.error("runForecastPipeline", `Pipeline failed for forecast ${forecastId}`, error);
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
      pipelineLogger.error("runForecastPipeline", "Failed to update forecast status after pipeline failure", updateError);
    }

    throw error;
  }
}

// ============================================================
// Multi-Outcome Pipeline (Layers 1-5)
// ============================================================

export async function runMultiOutcomeForecastPipeline(
  forecastId: string,
  statusQuo: string,
  resolutionConditions: string,
  webResearchModel: string,
  reasoningModel: string,
  outcomes: OutcomeDefinition[],
  options?: { enableBlackSwan?: boolean },
  onProgress?: ProgressCallback
): Promise<void> {
  const enableBlackSwan = options?.enableBlackSwan ?? true;

  try {
    pipelineLogger.banner(
      "runMultiOutcomeForecastPipeline",
      "ORACLE PIPELINE: MULTI-OUTCOME EXECUTION",
      [
        `Forecast ID: ${forecastId}`,
        `Outcomes: ${outcomes.length}`,
        `Black Swan Enabled: ${String(enableBlackSwan)}`,
        `Reasoning Model: ${reasoningModel}`,
        `Research Model: ${webResearchModel}`,
      ],
      "info"
    );

    // Update status to RUNNING
    await updateForecast(forecastId, {
      status: "RUNNING",
      currentLayer: 1,
      startedAt: new Date(),
    });

    // Run Layer 1: Multi-Outcome Decomposition
    onProgress?.(1, "research_planning", "Starting multi-outcome research...");
    const layer1Ctx: MultiOutcomeLayer1Context = {
      statusQuo,
      resolutionConditions,
      outcomes,
      webResearchModel,
      reasoningModel,
      onProgress: (stage, message) => onProgress?.(1, "research_round" as Layer1Step, message),
    };
    const layer1Output = await executeMultiOutcomeLayer1(layer1Ctx);
    await updateForecast(forecastId, {
      decomposition: layer1Output as unknown as Layer1Output,
      currentLayer: 1,
    });

    // Run Layer 2: Multi-Outcome Swarm
    onProgress?.(2, "swarm_start", "Starting multi-outcome swarm estimation...");
    await updateForecast(forecastId, { currentLayer: 2 });
    const layer2Ctx: MultiOutcomeLayer2Context = {
      reasoningModel,
      outcomes,
      onProgress: (stage, message) => onProgress?.(2, "agent_estimation" as Layer2Step, message),
    };
    const layer2Output = await executeMultiOutcomeLayer2(layer2Ctx, layer1Output);
    await updateForecast(forecastId, {
      swarmEstimates: layer2Output as unknown as Layer2Output,
      currentLayer: 2,
    });

    // Run Layer 3: Pairwise Debate
    onProgress?.(3, "debate_start", "Starting pairwise debates...");
    await updateForecast(forecastId, { currentLayer: 3 });
    const layer3Ctx: MultiOutcomeLayer3Context = {
      reasoningModel,
      outcomes,
      onProgress: (stage, message) => onProgress?.(3, "debate_start" as Layer3Step, message),
    };
    const layer3Output = await executeMultiOutcomeLayer3(layer3Ctx, layer1Output, layer2Output);
    await updateForecast(forecastId, {
      debateTranscript: layer3Output as unknown as Layer3Output,
      currentLayer: 3,
    });

    // Run Layer 4: Black Swan (optional)
    let layer4Output: MultiOutcomeLayer4Output | null = null;
    if (enableBlackSwan) {
      onProgress?.(4, "scenario_generation", "Analyzing black swan scenarios...");
      await updateForecast(forecastId, { currentLayer: 4 });
      const layer4Ctx: MultiOutcomeLayer4Context = {
        forecastId,
        webResearchModel,
        reasoningModel,
        outcomes,
        onProgress: (stage, message) => onProgress?.(4, "scenario_generation" as Layer4Step, message),
      };
      layer4Output = await executeMultiOutcomeLayer4(
        layer4Ctx,
        layer1Output,
        layer3Output
      );
      await updateForecast(forecastId, {
        blackSwans: layer4Output as unknown as Layer4Output,
        currentLayer: 4,
      });
    }

    // Run Layer 5: Dirichlet Calibration
    onProgress?.(5, "calibration_start", "Running Dirichlet calibration...");
    await updateForecast(forecastId, { currentLayer: 5 });
    const layer5Ctx: MultiOutcomeLayer5Context = {
      forecastId,
      reasoningModel,
      outcomes,
      onProgress: (stage, message) => onProgress?.(5, "calibration_start" as Layer5Step, message),
    };
    const layer5Output = await executeMultiOutcomeLayer5(
      layer5Ctx,
      layer1Output,
      layer3Output,
      layer4Output
    );
    await updateForecast(forecastId, {
      calibration: layer5Output as unknown as Layer5Output,
      currentLayer: 5,
    });

    // Calculate total tokens (multi-outcome layers have different metadata structures)
    const totalTokens =
      (layer1Output.researchMetadata?.tokensUsed || 0) +
      (layer2Output.metadata?.tokensUsed || 0) +
      (layer3Output.metadata?.tokensUsed || 0) +
      (layer4Output?.metadata?.tokensUsed || 0) +
      (layer5Output.metadata?.synthesisTokensUsed || 0);

    // Build multi-outcome final distribution
    const multiOutcomeFinalDistribution = {
      questionType: "multi_outcome" as QuestionType,
      outcomes: outcomes.map((o) => o.id),
      distribution: layer5Output.finalDistribution.outcomes.map((p) => ({
        outcomeId: p.outcomeId,
        probability: p.probability,
        confidence: p.confidence,
      })),
      confidenceIntervals: layer5Output.outcomeIntervals,
      dirichletParams: layer5Output.dirichletParams,
      calibrationMetrics: layer5Output.calibrationMetrics,
      layerProgression: layer5Output.layerProgression,
      synthesis: layer5Output.synthesis,
      entropyScore: layer5Output.finalDistribution.entropyScore,
    };

    // Update final status
    await updateForecast(forecastId, {
      status: "COMPLETED",
      completedAt: new Date(),
      totalTokensUsed: totalTokens,
      finalDistribution: multiOutcomeFinalDistribution,
    });

    pipelineLogger.banner(
      "runMultiOutcomeForecastPipeline",
      "ORACLE PIPELINE: MULTI-OUTCOME COMPLETED",
      [
        `Forecast ID: ${forecastId}`,
        `Total Tokens: ${totalTokens}`,
        `Entropy Score: ${(layer5Output.finalDistribution.entropyScore ?? 0).toFixed(4)}`,
      ],
      "success"
    );

  } catch (error) {
    pipelineLogger.banner(
      "runMultiOutcomeForecastPipeline",
      "ORACLE PIPELINE: MULTI-OUTCOME FAILED",
      [`Forecast ID: ${forecastId}`],
      "error"
    );
    pipelineLogger.error(
      "runMultiOutcomeForecastPipeline",
      `Multi-outcome pipeline failed for forecast ${forecastId}`,
      error
    );
    try {
      await updateForecast(forecastId, {
        status: "FAILED",
        errorMessage:
          error instanceof Error
            ? `Multi-outcome pipeline failed: ${error.message}`
            : "Multi-outcome pipeline failed with unknown error",
      });
    } catch (updateError) {
      pipelineLogger.error(
        "runMultiOutcomeForecastPipeline",
        "Failed to update forecast status after multi-outcome failure",
        updateError
      );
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
  questionType?: string;
  outcomes?: string;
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
      questionType: true,
      outcomes: true,
    },
  });

  if (!forecast) return null;

  // Convert Prisma's null values to undefined for optional fields
  return {
    ...forecast,
    questionType: forecast.questionType ?? undefined,
    outcomes: forecast.outcomes ?? undefined,
  };
}

// ============================================================
// Export Types
// ============================================================

export type { Layer1Output, Layer2Output, Layer3Output, Layer4Output, Layer5Output };
export type {
  MultiOutcomeLayer1Output,
  MultiOutcomeLayer2Output,
  MultiOutcomeLayer3Output,
  MultiOutcomeLayer4Output,
  MultiOutcomeLayer5Output,
  OutcomeDefinition,
};
export { Layer1Error, Layer2Error, Layer3Error, Layer4Error, Layer5Error };
