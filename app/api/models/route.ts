import { NextResponse } from "next/server";

import {
  WEB_RESEARCH_MODELS,
  REASONING_MODELS,
  DEFAULT_WEB_RESEARCH_MODEL,
  DEFAULT_REASONING_MODEL,
  AGENT_PERSONAS,
  CALIBRATION_DEFAULTS,
} from "@/lib/models";

export async function GET() {
  try {
    return NextResponse.json({
      success: true,
      data: {
        webResearchModels: WEB_RESEARCH_MODELS,
        reasoningModels: REASONING_MODELS,
        defaults: {
          webResearchModel: DEFAULT_WEB_RESEARCH_MODEL,
          reasoningModel: DEFAULT_REASONING_MODEL,
        },
        agentPersonas: AGENT_PERSONAS.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
        })),
        calibrationDefaults: CALIBRATION_DEFAULTS,
      },
    });
  } catch (error) {
    console.error("Error fetching models:", error);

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
