import { db } from "@/lib/db";

const DEFAULT_STALE_RUNNING_TIMEOUT_MS = 45 * 60 * 1000;

function getStaleTimeoutMs(): number {
  const raw = process.env.ORACLE_STALE_RUNNING_TIMEOUT_MS;
  if (!raw) return DEFAULT_STALE_RUNNING_TIMEOUT_MS;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_STALE_RUNNING_TIMEOUT_MS;
  }
  return parsed;
}

export async function recoverStaleRunningForecasts(options?: { forecastId?: string }): Promise<number> {
  const staleTimeoutMs = getStaleTimeoutMs();
  const cutoff = new Date(Date.now() - staleTimeoutMs);
  const scopedId = options?.forecastId;
  const staleMessage =
    `Execution timed out after ${Math.round(staleTimeoutMs / 60000)} minutes without progress. ` +
    `Marked FAILED automatically to allow retry.`;

  const result = await db.forecast.updateMany({
    where: {
      status: "RUNNING",
      updatedAt: { lt: cutoff },
      ...(scopedId ? { id: scopedId } : {}),
    },
    data: {
      status: "FAILED",
      completedAt: new Date(),
      errorMessage: staleMessage,
    },
  });

  return result.count;
}

