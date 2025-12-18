import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { runForecastPipeline, getForecastForPipeline } from "@/lib/oracle/pipeline";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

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

    // Start pipeline in background (non-blocking)
    // Note: In production, this should use a job queue (Bull/Redis, etc.)
    // For Phase 2, we run directly but don't await
    runForecastPipeline(
      id,
      forecast.statusQuo,
      forecast.resolutionConditions,
      forecast.webResearchModel,
      forecast.reasoningModel,
      { enableBlackSwan: forecast.enableBlackSwan }
    ).catch((error) => {
      console.error(`Pipeline failed for forecast ${id}:`, error);
    });

    // Return immediately
    return NextResponse.json({
      success: true,
      message: "Forecast processing started",
      data: { id, status: "RUNNING" },
    });
  } catch (error) {
    console.error("Error starting forecast:", error);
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
    console.error("Error checking forecast status:", error);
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
