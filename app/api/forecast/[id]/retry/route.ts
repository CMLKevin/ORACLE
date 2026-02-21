import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  runForecastPipeline,
  runMultiOutcomeForecastPipeline,
  getForecastForPipeline,
  type OutcomeDefinition,
} from "@/lib/oracle/pipeline";
import {
  safeParseLayer1Output,
  safeParseLayer2Output,
  safeParseLayer3Output,
  safeParseLayer4Output,
  type Layer1Output,
  type Layer2Output,
  type Layer3Output,
  type Layer4Output,
} from "@/lib/oracle/types";
import { safeJsonParse } from "@/lib/utils";
import { createScopedLogger } from "@/lib/oracle/terminal-ui";
import { recoverStaleRunningForecasts } from "@/lib/oracle/maintenance";

const API_DEBUG = process.env.DEBUG_API === "true" || process.env.DEBUG === "true";
const retryRouteLogger = createScopedLogger({ scope: "API-RETRY", debug: API_DEBUG });

type ValidatedLayerParse<T> = { success: true; data: T } | { success: false; error: string };

function isValidResetLayer(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 5;
}

function parseOutcomes(outcomesJson: string): OutcomeDefinition[] | null {
  try {
    const parsed = JSON.parse(outcomesJson);
    if (!Array.isArray(parsed)) return null;
    if (parsed.length < 2 || parsed.length > 8) return null;

    const ids = new Set<string>();
    let otherCount = 0;

    for (const outcome of parsed) {
      if (
        typeof outcome?.id !== "string" ||
        !outcome.id.trim() ||
        typeof outcome?.label !== "string" ||
        !outcome.label.trim() ||
        typeof outcome?.order !== "number" ||
        !Number.isInteger(outcome.order) ||
        typeof outcome?.isOther !== "boolean"
      ) {
        return null;
      }

      if (ids.has(outcome.id)) return null;
      ids.add(outcome.id);

      if (outcome?.isOther === true) {
        otherCount += 1;
      }
    }

    if (otherCount !== 1) return null;

    return parsed as OutcomeDefinition[];
  } catch {
    return null;
  }
}

async function markForecastFailed(id: string, errorMessage: string): Promise<void> {
  try {
    await db.forecast.update({
      where: { id },
      data: {
        status: "FAILED",
        errorMessage: errorMessage.slice(0, 1000),
      },
    });
  } catch (dbError) {
    retryRouteLogger.error("markForecastFailed", `Failed to update forecast ${id} status to FAILED`, dbError);
  }
}

function parseStoredLayer<T>(
  raw: string | null,
  layerName: string,
  parser: (data: unknown) => { success: true; data: T } | { success: false; error: unknown }
): ValidatedLayerParse<T> {
  if (!raw) {
    return { success: false, error: `Missing required ${layerName} output for retry` };
  }

  const parsedJson = safeJsonParse<unknown>(raw, null);
  const parsed = parser(parsedJson);

  if (!parsed.success) {
    return { success: false, error: `Invalid ${layerName} output format; retry from an earlier layer` };
  }

  return { success: true, data: parsed.data };
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    retryRouteLogger.banner("POST", "FORECAST RETRY REQUEST RECEIVED", [`Forecast ID: ${id}`], "info");
    await recoverStaleRunningForecasts({ forecastId: id });
    const body = await request.json().catch(() => ({}));
    const { resetToLayer } = body as { resetToLayer?: unknown };

    // Fetch forecast
    const forecast = await db.forecast.findUnique({
      where: { id },
    });

    if (!forecast) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Forecast not found" },
        },
        { status: 404 }
      );
    }

    // Only allow retry on FAILED forecasts
    if (forecast.status !== "FAILED") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_STATUS",
            message: `Cannot retry forecast with status '${forecast.status}'. Only FAILED forecasts can be retried.`,
          },
        },
        { status: 400 }
      );
    }

    // Validate reset layer input
    if (resetToLayer !== undefined && !isValidResetLayer(resetToLayer)) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_INPUT",
            message: "resetToLayer must be an integer between 0 and 5",
          },
        },
        { status: 400 }
      );
    }

    const resolvedResetLayer = (resetToLayer as number | undefined) ?? 0;
    const isMultiOutcome = forecast.questionType === "multi_outcome";
    retryRouteLogger.info("POST", "Resolved retry parameters", {
      forecastId: id,
      resetToLayer: resolvedResetLayer,
      mode: isMultiOutcome ? "multi_outcome" : "binary",
    });

    // Multi-outcome pipeline does not currently support partial layer resume.
    if (isMultiOutcome && resolvedResetLayer > 0) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "UNSUPPORTED_OPERATION",
            message:
              "Layer-specific retry is not supported for multi-outcome forecasts. Retry from beginning.",
          },
        },
        { status: 400 }
      );
    }

    // Validate and cache prerequisite layer outputs BEFORE we clear fields.
    let layer1Output: Layer1Output | undefined;
    let layer2Output: Layer2Output | undefined;
    let layer3Output: Layer3Output | undefined;
    let layer4Output: Layer4Output | undefined;

    if (!isMultiOutcome && resolvedResetLayer >= 2) {
      const parsed = parseStoredLayer(forecast.decomposition, "Layer 1", safeParseLayer1Output);
      if (!parsed.success) {
        return NextResponse.json(
          { success: false, error: { code: "MISSING_LAYER_DATA", message: parsed.error } },
          { status: 400 }
        );
      }
      layer1Output = parsed.data;
    }

    if (!isMultiOutcome && resolvedResetLayer >= 3) {
      const parsed = parseStoredLayer(forecast.swarmEstimates, "Layer 2", safeParseLayer2Output);
      if (!parsed.success) {
        return NextResponse.json(
          { success: false, error: { code: "MISSING_LAYER_DATA", message: parsed.error } },
          { status: 400 }
        );
      }
      layer2Output = parsed.data;
    }

    if (!isMultiOutcome && resolvedResetLayer >= 4) {
      const parsed = parseStoredLayer(forecast.debateTranscript, "Layer 3", safeParseLayer3Output);
      if (!parsed.success) {
        return NextResponse.json(
          { success: false, error: { code: "MISSING_LAYER_DATA", message: parsed.error } },
          { status: 400 }
        );
      }
      layer3Output = parsed.data;
    }

    if (!isMultiOutcome && resolvedResetLayer >= 5 && forecast.enableBlackSwan) {
      const parsed = parseStoredLayer(forecast.blackSwans, "Layer 4", safeParseLayer4Output);
      if (!parsed.success) {
        return NextResponse.json(
          { success: false, error: { code: "MISSING_LAYER_DATA", message: parsed.error } },
          { status: 400 }
        );
      }
      layer4Output = parsed.data;
    }

    // Determine what to reset based on resetToLayer parameter
    const updateData: Record<string, unknown> = {
      status: "PENDING",
      errorMessage: null,
      startedAt: null,
      completedAt: null,
      totalTokensUsed: 0,
      finalDistribution: null,
    };

    // If resetToLayer is specified and valid, preserve data from completed layers
    if (resolvedResetLayer > 0) {
      updateData.currentLayer = resolvedResetLayer;

      // Clear data from failed layer onwards
      if (resolvedResetLayer <= 1) {
        updateData.decomposition = null;
        updateData.swarmEstimates = null;
        updateData.debateTranscript = null;
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resolvedResetLayer <= 2) {
        updateData.swarmEstimates = null;
        updateData.debateTranscript = null;
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resolvedResetLayer <= 3) {
        updateData.debateTranscript = null;
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resolvedResetLayer <= 4) {
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resolvedResetLayer <= 5) {
        updateData.calibration = null;
        updateData.finalDistribution = null;
      }
    } else {
      // Full reset - start from beginning
      updateData.currentLayer = 0;
      updateData.decomposition = null;
      updateData.swarmEstimates = null;
      updateData.debateTranscript = null;
      updateData.blackSwans = null;
      updateData.calibration = null;
    }

    // Update forecast to reset state
    await db.forecast.update({
      where: { id },
      data: updateData,
    });

    // Fetch updated forecast for pipeline
    const updatedForecast = await getForecastForPipeline(id);

    if (!updatedForecast) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Forecast not found after update" },
        },
        { status: 404 }
      );
    }

    // Start appropriate pipeline in background (non-blocking)
    if (isMultiOutcome) {
      if (!updatedForecast.outcomes) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "INVALID_OUTCOMES",
              message: "Missing outcomes configuration for multi-outcome forecast",
            },
          },
          { status: 400 }
        );
      }

      const outcomes = parseOutcomes(updatedForecast.outcomes);
      if (!outcomes || outcomes.length < 2) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "INVALID_OUTCOMES",
              message: "Failed to parse outcomes configuration or insufficient outcomes",
            },
          },
          { status: 400 }
        );
      }

      runMultiOutcomeForecastPipeline(
        id,
        updatedForecast.statusQuo,
        updatedForecast.resolutionConditions,
        updatedForecast.webResearchModel,
        updatedForecast.reasoningModel,
        outcomes,
        { enableBlackSwan: updatedForecast.enableBlackSwan }
      ).catch(async (error) => {
        const errorMessage = error instanceof Error ? error.message : "Unknown pipeline error";
        retryRouteLogger.error("POST", `Multi-outcome retry failed for forecast ${id}`, { errorMessage });
        await markForecastFailed(id, errorMessage);
      });
    } else {
      runForecastPipeline(
        id,
        updatedForecast.statusQuo,
        updatedForecast.resolutionConditions,
        updatedForecast.webResearchModel,
        updatedForecast.reasoningModel,
        {
          enableBlackSwan: updatedForecast.enableBlackSwan,
          ...(resolvedResetLayer > 0
            ? {
                startFromLayer: resolvedResetLayer as 1 | 2 | 3 | 4 | 5,
                layer1Output,
                layer2Output,
                layer3Output,
                layer4Output,
              }
            : {}),
        }
      ).catch(async (error) => {
        const errorMessage = error instanceof Error ? error.message : "Unknown pipeline error";
        retryRouteLogger.error("POST", `Binary retry failed for forecast ${id}`, { errorMessage });
        await markForecastFailed(id, errorMessage);
      });
    }

    return NextResponse.json({
      success: true,
      message: resolvedResetLayer > 0
        ? `Forecast retry started from layer ${resolvedResetLayer}`
        : "Forecast retry started from beginning",
      data: {
        id,
        status: "RUNNING",
        questionType: isMultiOutcome ? "multi_outcome" : "binary",
        resetFromLayer: resolvedResetLayer,
      },
    });
  } catch (error) {
    retryRouteLogger.error("POST", "Error retrying forecast", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: error instanceof Error ? error.message : "Unknown error",
        },
      },
      { status: 500 }
    );
  }
}

// GET endpoint to check retry eligibility
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    await recoverStaleRunningForecasts({ forecastId: id });

    const forecast = await db.forecast.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        currentLayer: true,
        errorMessage: true,
        questionType: true,
        enableBlackSwan: true,
        decomposition: true,
        swarmEstimates: true,
        debateTranscript: true,
        blackSwans: true,
        calibration: true,
      },
    });

    if (!forecast) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Forecast not found" },
        },
        { status: 404 }
      );
    }

    // Determine which layers have data
    const completedLayers: number[] = [];
    if (forecast.decomposition) completedLayers.push(1);
    if (forecast.swarmEstimates) completedLayers.push(2);
    if (forecast.debateTranscript) completedLayers.push(3);
    if (forecast.blackSwans) completedLayers.push(4);
    if (forecast.calibration) completedLayers.push(5);

    // Determine retry options
    const canRetry = forecast.status === "FAILED";
    let retryOptions: Array<{ layer: number; label: string; description: string }> = [];

    if (canRetry) {
      // Multi-outcome currently supports full restart only.
      if (forecast.questionType === "multi_outcome") {
        retryOptions = [
          {
            layer: 0,
            label: "Retry from beginning",
            description: "Restart the full multi-outcome pipeline",
          },
        ];
      } else {
        retryOptions = [
          {
            layer: 0,
            label: "Retry from beginning",
            description: "Start the entire forecast process over",
          },
          ...(completedLayers.includes(1)
            ? [{ layer: 2, label: "Retry from Swarm", description: "Keep decomposition, retry estimation" }]
            : []),
          ...(completedLayers.includes(2)
            ? [{ layer: 3, label: "Retry from Debate", description: "Keep swarm estimates, retry debate" }]
            : []),
          ...(completedLayers.includes(3)
            ? [{
                layer: 4,
                label: forecast.enableBlackSwan ? "Retry from Black Swan" : "Retry from Calibration",
                description: forecast.enableBlackSwan
                  ? "Keep debate results, retry black swan"
                  : "Keep debate results, retry final calibration",
              }]
            : []),
          ...(forecast.enableBlackSwan && completedLayers.includes(4)
            ? [{ layer: 5, label: "Retry from Calibration", description: "Keep all analysis, retry final calibration" }]
            : []),
        ];
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        id: forecast.id,
        status: forecast.status,
        currentLayer: forecast.currentLayer,
        errorMessage: forecast.errorMessage,
        canRetry,
        completedLayers,
        questionType: forecast.questionType || "binary",
        retryOptions,
      },
    });
  } catch (error) {
    retryRouteLogger.error("GET", "Error checking retry eligibility", error);
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: error instanceof Error ? error.message : "Unknown error",
        },
      },
      { status: 500 }
    );
  }
}
