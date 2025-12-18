import { NextRequest, NextResponse } from "next/server";

import { db } from "@/lib/db";
import { forecastInputSchema } from "@/lib/validations";
import { ForecastStatus } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();

    // Validate input
    const validationResult = forecastInputSchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid input",
            details: validationResult.error.flatten().fieldErrors,
          },
        },
        { status: 400 }
      );
    }

    const { statusQuo, resolutionConditions, webResearchModel, reasoningModel, enableBlackSwan } =
      validationResult.data;

    // Create forecast record in database
    const forecast = await db.forecast.create({
      data: {
        statusQuo,
        resolutionConditions,
        webResearchModel,
        reasoningModel,
        enableBlackSwan,
        status: "PENDING",
        currentLayer: 0,
      },
    });

    // Return success response with forecast ID
    return NextResponse.json(
      {
        success: true,
        id: forecast.id,
        status: forecast.status as ForecastStatus,
        message: "Forecast created successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating forecast:", error);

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

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit") || "10");
    const offset = parseInt(searchParams.get("offset") || "0");
    const status = searchParams.get("status") as ForecastStatus | null;

    // Build query filter
    const where = status ? { status } : {};

    // Fetch forecasts with pagination
    const [forecasts, total] = await Promise.all([
      db.forecast.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip: offset,
        select: {
          id: true,
          createdAt: true,
          statusQuo: true,
          status: true,
          currentLayer: true,
          webResearchModel: true,
          reasoningModel: true,
          finalDistribution: true,
          completedAt: true,
        },
      }),
      db.forecast.count({ where }),
    ]);

    // Parse finalDistribution for point estimate if available
    const forecastsWithSummary = forecasts.map((f) => {
      let pointEstimate = null;
      let ci90 = null;

      if (f.finalDistribution) {
        try {
          const distribution = JSON.parse(f.finalDistribution);
          pointEstimate = distribution.finalDistribution?.pointEstimate;
          ci90 = distribution.finalDistribution?.ci90;
        } catch {
          // Ignore parsing errors
        }
      }

      return {
        id: f.id,
        createdAt: f.createdAt,
        statusQuo: f.statusQuo.slice(0, 200) + (f.statusQuo.length > 200 ? "..." : ""),
        status: f.status,
        currentLayer: f.currentLayer,
        pointEstimate,
        ci90,
        completedAt: f.completedAt,
      };
    });

    return NextResponse.json({
      success: true,
      data: forecastsWithSummary,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + limit < total,
      },
    });
  } catch (error) {
    console.error("Error fetching forecasts:", error);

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
