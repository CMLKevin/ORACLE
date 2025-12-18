"use client";

import { useState, useEffect } from "react";
import { Clock, Timer, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimeEstimateProps {
  startedAt: Date | string;
  currentLayer: number;
  totalLayers?: number;
  className?: string;
}

// Average time per layer in milliseconds (based on typical forecast runs)
const LAYER_TIMES_MS = {
  1: 45000, // Decomposition: ~45s
  2: 90000, // Swarm: ~90s
  3: 60000, // Debate: ~60s
  4: 30000, // Black Swan: ~30s
  5: 15000, // Calibration: ~15s
};

const TOTAL_ESTIMATED_MS = Object.values(LAYER_TIMES_MS).reduce((a, b) => a + b, 0);

function formatDuration(ms: number): string {
  if (ms < 0) ms = 0;

  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes === 0) {
    return `${remainingSeconds}s`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}

function getEstimatedRemainingMs(currentLayer: number, elapsedMs: number): number {
  // Calculate time spent so far based on current layer
  let completedLayerTime = 0;
  for (let i = 1; i < currentLayer; i++) {
    completedLayerTime += LAYER_TIMES_MS[i as keyof typeof LAYER_TIMES_MS] || 0;
  }

  // Remaining estimated time for current and future layers
  let remainingEstimate = 0;
  for (let i = currentLayer; i <= 5; i++) {
    remainingEstimate += LAYER_TIMES_MS[i as keyof typeof LAYER_TIMES_MS] || 0;
  }

  // Adjust based on actual elapsed time vs expected
  const expectedElapsed = completedLayerTime;
  const timeDiff = elapsedMs - expectedElapsed;

  // If running faster than expected, reduce remaining estimate
  // If running slower, increase it proportionally
  if (expectedElapsed > 0) {
    const ratio = elapsedMs / expectedElapsed;
    remainingEstimate = remainingEstimate * ratio;
  }

  return Math.max(0, remainingEstimate);
}

function getProgressPercentage(currentLayer: number, elapsedMs: number): number {
  // Calculate base progress from completed layers
  let completedTime = 0;
  for (let i = 1; i < currentLayer; i++) {
    completedTime += LAYER_TIMES_MS[i as keyof typeof LAYER_TIMES_MS] || 0;
  }

  // Add partial progress within current layer
  const currentLayerTime = LAYER_TIMES_MS[currentLayer as keyof typeof LAYER_TIMES_MS] || 30000;
  const timeInCurrentLayer = elapsedMs - completedTime;
  const currentLayerProgress = Math.min(1, Math.max(0, timeInCurrentLayer / currentLayerTime));

  const totalProgress = (completedTime + currentLayerProgress * currentLayerTime) / TOTAL_ESTIMATED_MS;

  return Math.min(99, Math.max(0, totalProgress * 100));
}

export function TimeEstimate({
  startedAt,
  currentLayer,
  totalLayers = 5,
  className,
}: TimeEstimateProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const startTime = new Date(startedAt).getTime();

    const updateElapsed = () => {
      setElapsedMs(Date.now() - startTime);
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);

    return () => clearInterval(interval);
  }, [startedAt]);

  const remainingMs = getEstimatedRemainingMs(currentLayer, elapsedMs);
  const progress = getProgressPercentage(currentLayer, elapsedMs);

  return (
    <div className={cn("space-y-3", className)}>
      {/* Time Stats */}
      <div className="grid grid-cols-2 gap-4">
        {/* Elapsed Time */}
        <div className="flex items-center gap-2">
          <div className="rounded-full bg-blue-100 dark:bg-blue-900/30 p-1.5">
            <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Elapsed</p>
            <p className="text-sm font-medium tabular-nums">
              {formatDuration(elapsedMs)}
            </p>
          </div>
        </div>

        {/* Estimated Remaining */}
        <div className="flex items-center gap-2">
          <div className="rounded-full bg-amber-100 dark:bg-amber-900/30 p-1.5">
            <Timer className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Est. Remaining</p>
            <p className="text-sm font-medium tabular-nums">
              ~{formatDuration(remainingMs)}
            </p>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground flex items-center gap-1">
            <TrendingUp className="h-3 w-3" />
            Progress
          </span>
          <span className="font-medium tabular-nums">{progress.toFixed(0)}%</span>
        </div>
        <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-500 ease-out rounded-full"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Typical Duration Note */}
      <p className="text-xs text-muted-foreground text-center">
        Forecasts typically complete in 3-5 minutes
      </p>
    </div>
  );
}

export default TimeEstimate;
