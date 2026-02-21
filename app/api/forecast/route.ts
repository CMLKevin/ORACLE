import { NextRequest, NextResponse } from "next/server";

import { db } from "@/lib/db";
import { forecastInputSchema } from "@/lib/validations";
import { ForecastStatus } from "@/lib/types";
import { safeJsonParse } from "@/lib/utils";
import { recoverStaleRunningForecasts } from "@/lib/oracle/maintenance";

function deriveQuestionSummaryFromResolution(resolutionConditions: string): string {
  const cleaned = resolutionConditions.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Forecast question";
  const firstSentence = cleaned.split(/(?<=[.?!])\s+/)[0] || cleaned;
  return firstSentence.slice(0, 500);
}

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

    const {
      resolutionConditions,
      webResearchModel,
      reasoningModel,
      enableBlackSwan,
      questionType,
      outcomes,
    } = validationResult.data;

    // Determine if multi-outcome and validate
    const isMultiOutcome = questionType === "multi_outcome" && outcomes && outcomes.length > 0;
    const questionSummary = deriveQuestionSummaryFromResolution(resolutionConditions);

    // Create forecast record in database
    const forecast = await db.forecast.create({
      data: {
        statusQuo: questionSummary,
        resolutionConditions,
        webResearchModel,
        reasoningModel,
        enableBlackSwan,
        status: "PENDING",
        currentLayer: 0,
        questionType: questionType || "binary",
        outcomes: isMultiOutcome ? JSON.stringify(outcomes) : null,
        outcomeCount: isMultiOutcome ? outcomes.length : 2,
        includesOther: isMultiOutcome ? outcomes.some((o) => o.isOther) : false,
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
    await recoverStaleRunningForecasts();

    const { searchParams } = new URL(request.url);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "10", 10);
    const rawOffset = Number.parseInt(searchParams.get("offset") || "0", 10);
    const statusParam = searchParams.get("status");
    const validStatuses: ForecastStatus[] = ["PENDING", "RUNNING", "COMPLETED", "FAILED"];

    // Defensive sanitization to prevent Prisma runtime errors from NaN/negative inputs.
    const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 10;
    const offset = Number.isInteger(rawOffset) ? Math.max(rawOffset, 0) : 0;

    if (statusParam && !validStatuses.includes(statusParam as ForecastStatus)) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
          },
        },
        { status: 400 }
      );
    }

    const status = (statusParam as ForecastStatus | null) || null;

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
          enableBlackSwan: true,
          webResearchModel: true,
          reasoningModel: true,
          finalDistribution: true,
          completedAt: true,
          questionType: true,
          outcomeCount: true,
          outcomes: true,
        },
      }),
      db.forecast.count({ where }),
    ]);

    // Parse finalDistribution for point estimate if available
    const forecastsWithSummary = forecasts.map((f) => {
      let pointEstimate = null;
      let ci90 = null;
      let topOutcome: { id: string; label: string; probability: number } | null = null;
      const parsedConfiguredOutcomes =
        f.outcomes && f.questionType === "multi_outcome"
          ? safeJsonParse<Array<{ id?: string; label?: string }>>(f.outcomes, [])
          : [];
      const outcomeLabelMap =
        parsedConfiguredOutcomes.length > 0
          ? Object.fromEntries(
              parsedConfiguredOutcomes
                .filter((o) => typeof o.id === "string" && typeof o.label === "string")
                .map((o) => [o.id as string, o.label as string])
            )
          : {};

      if (f.finalDistribution) {
        try {
          const distribution = JSON.parse(f.finalDistribution);

          if (f.questionType === "multi_outcome" && distribution.distribution) {
            // Multi-outcome: find highest probability outcome
            const outcomes = distribution.distribution as Array<{
              outcomeId: string;
              probability: number;
            }>;
            if (Array.isArray(outcomes) && outcomes.length > 0) {
              // Validate outcome structure before sorting
              const validOutcomes = outcomes.filter(
                (o) => o && typeof o.probability === "number" && typeof o.outcomeId === "string"
              );
              if (validOutcomes.length > 0) {
                const sorted = [...validOutcomes].sort((a, b) => b.probability - a.probability);
                topOutcome = {
                  id: sorted[0].outcomeId,
                  label: outcomeLabelMap[sorted[0].outcomeId] || sorted[0].outcomeId,
                  probability: sorted[0].probability,
                };
              }
            }
          } else {
            // Binary: use existing pointEstimate/ci90
            pointEstimate = distribution.finalDistribution?.pointEstimate ?? null;
            ci90 = distribution.finalDistribution?.ci90 ?? null;
          }
        } catch (error) {
          // Log parsing errors for debugging but don't fail the request
          console.warn(`Failed to parse finalDistribution for forecast ${f.id}:`, error);
        }
      }

      return {
        id: f.id,
        createdAt: f.createdAt,
        statusQuo: f.statusQuo.slice(0, 200) + (f.statusQuo.length > 200 ? "..." : ""),
        status: f.status,
        currentLayer: f.currentLayer,
        totalLayers: f.enableBlackSwan ? 5 : 4,
        questionType: f.questionType || "binary",
        outcomeCount: f.outcomeCount || 2,
        pointEstimate,
        ci90,
        topOutcome,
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
