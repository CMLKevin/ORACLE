import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { runForecastPipeline, getForecastForPipeline } from "@/lib/oracle/pipeline";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const { resetToLayer } = body as { resetToLayer?: number };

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

    // Determine what to reset based on resetToLayer parameter
    const updateData: Record<string, unknown> = {
      status: "PENDING",
      errorMessage: null,
      updatedAt: new Date(),
    };

    // If resetToLayer is specified and valid, preserve data from completed layers
    if (resetToLayer !== undefined && resetToLayer >= 0 && resetToLayer <= 5) {
      updateData.currentLayer = resetToLayer;

      // Clear data from failed layer onwards
      if (resetToLayer <= 1) {
        updateData.decomposition = null;
        updateData.swarmEstimates = null;
        updateData.debateTranscript = null;
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resetToLayer <= 2) {
        updateData.swarmEstimates = null;
        updateData.debateTranscript = null;
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resetToLayer <= 3) {
        updateData.debateTranscript = null;
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resetToLayer <= 4) {
        updateData.blackSwans = null;
        updateData.calibration = null;
        updateData.finalDistribution = null;
      } else if (resetToLayer <= 5) {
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
      updateData.finalDistribution = null;
      updateData.startedAt = null;
      updateData.completedAt = null;
      updateData.totalTokensUsed = 0;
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

    // Start pipeline in background (non-blocking)
    runForecastPipeline(
      id,
      updatedForecast.statusQuo,
      updatedForecast.resolutionConditions,
      updatedForecast.webResearchModel,
      updatedForecast.reasoningModel,
      { enableBlackSwan: updatedForecast.enableBlackSwan }
    ).catch((error) => {
      console.error(`Pipeline retry failed for forecast ${id}:`, error);
    });

    return NextResponse.json({
      success: true,
      message: resetToLayer !== undefined
        ? `Forecast retry started from layer ${resetToLayer}`
        : "Forecast retry started from beginning",
      data: {
        id,
        status: "RUNNING",
        resetFromLayer: resetToLayer ?? 0,
      },
    });
  } catch (error) {
    console.error("Error retrying forecast:", error);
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

    const forecast = await db.forecast.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        currentLayer: true,
        errorMessage: true,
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
    const retryOptions = canRetry
      ? [
          { layer: 0, label: "Retry from beginning", description: "Start the entire forecast process over" },
          ...(completedLayers.includes(1)
            ? [{ layer: 2, label: "Retry from Swarm", description: "Keep decomposition, retry estimation" }]
            : []),
          ...(completedLayers.includes(2)
            ? [{ layer: 3, label: "Retry from Debate", description: "Keep swarm estimates, retry debate" }]
            : []),
          ...(completedLayers.includes(3)
            ? [{ layer: 4, label: "Retry from Black Swan", description: "Keep debate results, retry black swan" }]
            : []),
          ...(completedLayers.includes(3)
            ? [{ layer: 5, label: "Retry from Calibration", description: "Keep all analysis, retry final calibration" }]
            : []),
        ]
      : [];

    return NextResponse.json({
      success: true,
      data: {
        id: forecast.id,
        status: forecast.status,
        currentLayer: forecast.currentLayer,
        errorMessage: forecast.errorMessage,
        canRetry,
        completedLayers,
        retryOptions,
      },
    });
  } catch (error) {
    console.error("Error checking retry eligibility:", error);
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
