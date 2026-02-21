import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  runForecastPipeline,
  runMultiOutcomeForecastPipeline,
  getForecastForPipeline,
  type OutcomeDefinition,
} from "@/lib/oracle/pipeline";
import { recoverStaleRunningForecasts } from "@/lib/oracle/maintenance";
import { createScopedLogger } from "@/lib/oracle/terminal-ui";

const API_DEBUG = process.env.DEBUG_API === "true" || process.env.DEBUG === "true";
const runRouteLogger = createScopedLogger({ scope: "API-RUN", debug: API_DEBUG });

/**
 * Safely parse and validate outcomes from JSON string
 */
function parseOutcomes(outcomesJson: string): OutcomeDefinition[] | null {
  try {
    const parsed = JSON.parse(outcomesJson);

    // Validate it's an array
    if (!Array.isArray(parsed)) {
      runRouteLogger.error("parseOutcomes", "Outcomes is not an array");
      return null;
    }

    if (parsed.length < 2 || parsed.length > 8) {
      runRouteLogger.error("parseOutcomes", "Invalid outcomes count", { count: parsed.length });
      return null;
    }

    const ids = new Set<string>();
    let otherCount = 0;

    // Validate each outcome has required fields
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
        runRouteLogger.error("parseOutcomes", "Invalid outcome structure", outcome);
        return null;
      }

      if (ids.has(outcome.id)) {
        runRouteLogger.error("parseOutcomes", "Duplicate outcome ID detected", { outcomeId: outcome.id });
        return null;
      }
      ids.add(outcome.id);

      if (outcome.isOther) {
        otherCount += 1;
      }
    }

    if (otherCount !== 1) {
      runRouteLogger.error("parseOutcomes", "Invalid Other outcome count", { otherCount });
      return null;
    }

    return parsed as OutcomeDefinition[];
  } catch (error) {
    runRouteLogger.error("parseOutcomes", "Failed to parse outcomes JSON", error);
    return null;
  }
}

/**
 * Update forecast status to FAILED with error message
 */
async function markForecastFailed(id: string, errorMessage: string): Promise<void> {
  try {
    await db.forecast.update({
      where: { id },
      data: {
        status: "FAILED",
        errorMessage: errorMessage.slice(0, 1000), // Limit error message length
      },
    });
  } catch (dbError) {
    runRouteLogger.error("markForecastFailed", `Failed to update forecast ${id} status to FAILED`, dbError);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    runRouteLogger.banner("POST", "FORECAST RUN REQUEST RECEIVED", [`Forecast ID: ${id}`], "info");
    await recoverStaleRunningForecasts({ forecastId: id });

    // Fetch forecast
    const forecast = await getForecastForPipeline(id);

    if (!forecast) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Forecast not found" },
        },
        { status: 404 }
      );
    }

    // Check status - only run PENDING forecasts
    if (forecast.status !== "PENDING") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_STATUS",
            message: `Cannot run forecast with status '${forecast.status}'. Only PENDING forecasts can be started.`,
          },
        },
        { status: 400 }
      );
    }

    // Determine pipeline type based on questionType
    const isMultiOutcome = forecast.questionType === "multi_outcome";
    runRouteLogger.info("POST", "Dispatching forecast execution mode", {
      forecastId: id,
      mode: isMultiOutcome ? "multi_outcome" : "binary",
      enableBlackSwan: forecast.enableBlackSwan,
    });

    if (isMultiOutcome) {
      if (!forecast.outcomes) {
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

      // Parse and validate outcomes from JSON string
      const outcomes = parseOutcomes(forecast.outcomes);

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

      // Start multi-outcome pipeline in background (non-blocking)
      runMultiOutcomeForecastPipeline(
        id,
        forecast.statusQuo,
        forecast.resolutionConditions,
        forecast.webResearchModel,
        forecast.reasoningModel,
        outcomes,
        { enableBlackSwan: forecast.enableBlackSwan }
      ).catch(async (error) => {
        const errorMessage = error instanceof Error ? error.message : "Unknown pipeline error";
        runRouteLogger.error("POST", `Multi-outcome pipeline failed for forecast ${id}`, { errorMessage });
        await markForecastFailed(id, errorMessage);
      });
    } else {
      // Start binary pipeline in background (non-blocking)
      // Note: In production, this should use a job queue (Bull/Redis, etc.)
      runForecastPipeline(
        id,
        forecast.statusQuo,
        forecast.resolutionConditions,
        forecast.webResearchModel,
        forecast.reasoningModel,
        { enableBlackSwan: forecast.enableBlackSwan }
      ).catch(async (error) => {
        const errorMessage = error instanceof Error ? error.message : "Unknown pipeline error";
        runRouteLogger.error("POST", `Binary pipeline failed for forecast ${id}`, { errorMessage });
        await markForecastFailed(id, errorMessage);
      });
    }

    // Return immediately
    return NextResponse.json({
      success: true,
      message: `${isMultiOutcome ? "Multi-outcome" : "Binary"} forecast processing started`,
      data: { id, status: "RUNNING", questionType: forecast.questionType || "binary" },
    });
  } catch (error) {
    runRouteLogger.error("POST", "Error starting forecast", error);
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

// GET endpoint to check if forecast can be run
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

    return NextResponse.json({
      success: true,
      data: {
        id: forecast.id,
        status: forecast.status,
        currentLayer: forecast.currentLayer,
        canRun: forecast.status === "PENDING",
      },
    });
  } catch (error) {
    runRouteLogger.error("GET", "Error checking forecast status", error);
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
