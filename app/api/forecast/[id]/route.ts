import { NextRequest, NextResponse } from "next/server";

import { db } from "@/lib/db";
import { safeJsonParse } from "@/lib/utils";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    // Fetch forecast from database
    const forecast = await db.forecast.findUnique({
      where: { id },
    });

    if (!forecast) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `Forecast with ID '${id}' not found`,
          },
        },
        { status: 404 }
      );
    }

    // Parse JSON fields
    const response = {
      id: forecast.id,
      createdAt: forecast.createdAt,
      updatedAt: forecast.updatedAt,
      statusQuo: forecast.statusQuo,
      resolutionConditions: forecast.resolutionConditions,
      webResearchModel: forecast.webResearchModel,
      reasoningModel: forecast.reasoningModel,
      enableBlackSwan: forecast.enableBlackSwan,
      questionType: forecast.questionType || "binary",
      outcomes: forecast.outcomes ? safeJsonParse(forecast.outcomes, null) : null,
      outcomeCount: forecast.outcomeCount,
      includesOther: forecast.includesOther,
      status: forecast.status,
      currentLayer: forecast.currentLayer,
      errorMessage: forecast.errorMessage,
      decomposition: forecast.decomposition
        ? safeJsonParse(forecast.decomposition, null)
        : null,
      swarmEstimates: forecast.swarmEstimates
        ? safeJsonParse(forecast.swarmEstimates, null)
        : null,
      debateTranscript: forecast.debateTranscript
        ? safeJsonParse(forecast.debateTranscript, null)
        : null,
      blackSwans: forecast.blackSwans
        ? safeJsonParse(forecast.blackSwans, null)
        : null,
      calibration: forecast.calibration
        ? safeJsonParse(forecast.calibration, null)
        : null,
      finalDistribution: forecast.finalDistribution
        ? safeJsonParse(forecast.finalDistribution, null)
        : null,
      startedAt: forecast.startedAt,
      completedAt: forecast.completedAt,
      totalTokensUsed: forecast.totalTokensUsed,
    };

    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    console.error("Error fetching forecast:", error);

    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "An unexpected error occurred",
        },
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    // Check if forecast exists
    const forecast = await db.forecast.findUnique({
      where: { id },
    });

    if (!forecast) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `Forecast with ID '${id}' not found`,
          },
        },
        { status: 404 }
      );
    }

    // Don't allow deletion of running forecasts
    if (forecast.status === "RUNNING") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "INVALID_OPERATION",
            message: "Cannot delete a forecast that is currently running",
          },
        },
        { status: 400 }
      );
    }

    // Delete the forecast
    await db.forecast.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Forecast deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting forecast:", error);

    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "An unexpected error occurred",
        },
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();

    // Check if forecast exists
    const forecast = await db.forecast.findUnique({
      where: { id },
    });

    if (!forecast) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: `Forecast with ID '${id}' not found`,
          },
        },
        { status: 404 }
      );
    }

    // Only allow updating certain fields
    const allowedUpdates: Record<string, unknown> = {};

    // Update status
    if (body.status && ["PENDING", "RUNNING", "COMPLETED", "FAILED"].includes(body.status)) {
      allowedUpdates.status = body.status;
    }

    // Update current layer
    if (typeof body.currentLayer === "number" && body.currentLayer >= 0 && body.currentLayer <= 5) {
      allowedUpdates.currentLayer = body.currentLayer;
    }

    // Update error message
    if (body.errorMessage !== undefined) {
      allowedUpdates.errorMessage = body.errorMessage;
    }

    // Update layer outputs (as JSON strings)
    if (body.decomposition) {
      allowedUpdates.decomposition = JSON.stringify(body.decomposition);
    }
    if (body.swarmEstimates) {
      allowedUpdates.swarmEstimates = JSON.stringify(body.swarmEstimates);
    }
    if (body.debateTranscript) {
      allowedUpdates.debateTranscript = JSON.stringify(body.debateTranscript);
    }
    if (body.blackSwans) {
      allowedUpdates.blackSwans = JSON.stringify(body.blackSwans);
    }
    if (body.calibration) {
      allowedUpdates.calibration = JSON.stringify(body.calibration);
    }
    if (body.finalDistribution) {
      allowedUpdates.finalDistribution = JSON.stringify(body.finalDistribution);
    }

    // Update timing
    if (body.startedAt) {
      allowedUpdates.startedAt = new Date(body.startedAt);
    }
    if (body.completedAt) {
      allowedUpdates.completedAt = new Date(body.completedAt);
    }

    // Update token usage
    if (typeof body.totalTokensUsed === "number") {
      allowedUpdates.totalTokensUsed = body.totalTokensUsed;
    }

    // Perform update
    const updatedForecast = await db.forecast.update({
      where: { id },
      data: allowedUpdates,
    });

    return NextResponse.json({
      success: true,
      data: {
        id: updatedForecast.id,
        status: updatedForecast.status,
        currentLayer: updatedForecast.currentLayer,
        updatedAt: updatedForecast.updatedAt,
      },
    });
  } catch (error) {
    console.error("Error updating forecast:", error);

    return NextResponse.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "An unexpected error occurred",
        },
      },
      { status: 500 }
    );
  }
}
