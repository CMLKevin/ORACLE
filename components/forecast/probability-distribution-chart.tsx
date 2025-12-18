"use client";

import { useMemo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  Layer5DistributionCurve,
  ConfidenceInterval,
} from "@/lib/oracle/types";

// ============================================================
// Types
// ============================================================

export interface ProbabilityDistributionChartProps {
  distributionCurve: Layer5DistributionCurve;
  pointEstimate: number;
  ci50: ConfidenceInterval;
  ci90: ConfidenceInterval;
  height?: number;
  showPercentiles?: boolean;
  showTitle?: boolean;
}

interface ChartDataPoint {
  x: number;
  pdf: number;
  xPercent: string;
}

// ============================================================
// Custom Tooltip Component
// ============================================================

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartDataPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;

  const data = payload[0].payload;

  return (
    <div className="bg-white border rounded-lg shadow-lg p-2 text-sm">
      <p className="font-medium">Probability: {data.xPercent}</p>
      <p className="text-muted-foreground">
        Density: {data.pdf.toFixed(3)}
      </p>
    </div>
  );
}

// ============================================================
// Percentiles Display Component
// ============================================================

function PercentilesDisplay({
  percentiles,
}: {
  percentiles: Layer5DistributionCurve["percentiles"];
}) {
  const items = [
    { label: "P5", value: percentiles.p5 },
    { label: "P25", value: percentiles.p25 },
    { label: "P50", value: percentiles.p50 },
    { label: "P75", value: percentiles.p75 },
    { label: "P95", value: percentiles.p95 },
  ];

  return (
    <div className="flex justify-between text-xs text-muted-foreground mt-4 px-2">
      {items.map((item) => (
        <div key={item.label} className="text-center">
          <span className="font-medium">{item.label}</span>
          <br />
          <span>{(item.value * 100).toFixed(0)}%</span>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// Main Component
// ============================================================

export function ProbabilityDistributionChart({
  distributionCurve,
  pointEstimate,
  ci50,
  ci90,
  height = 300,
  showPercentiles = true,
  showTitle = true,
}: ProbabilityDistributionChartProps) {
  // Transform distribution points to chart data
  const chartData = useMemo<ChartDataPoint[]>(() => {
    return distributionCurve.points.map((point) => ({
      x: point.x,
      pdf: point.pdf,
      xPercent: `${(point.x * 100).toFixed(0)}%`,
    }));
  }, [distributionCurve.points]);

  // Calculate max PDF for Y-axis domain
  const maxPdf = useMemo(() => {
    return Math.max(...chartData.map((d) => d.pdf)) * 1.1;
  }, [chartData]);

  // Format x-axis tick as percentage
  const formatXAxis = (value: number) => `${(value * 100).toFixed(0)}%`;

  return (
    <Card>
      {showTitle && (
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Probability Distribution</CardTitle>
        </CardHeader>
      )}
      <CardContent className={showTitle ? "pt-0" : "pt-4"}>
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart
            data={chartData}
            margin={{ top: 20, right: 30, left: 0, bottom: 5 }}
          >
            <defs>
              {/* Gradient for CI90 area */}
              <linearGradient id="ci90Gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#93c5fd" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#93c5fd" stopOpacity={0.05} />
              </linearGradient>
              {/* Gradient for CI50 area */}
              <linearGradient id="ci50Gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.1} />
              </linearGradient>
              {/* Gradient for main distribution */}
              <linearGradient id="pdfGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8} />
                <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.2} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />

            <XAxis
              dataKey="x"
              type="number"
              domain={[0, 1]}
              tickFormatter={formatXAxis}
              tick={{ fontSize: 11 }}
              ticks={[0, 0.25, 0.5, 0.75, 1]}
            />

            <YAxis
              domain={[0, maxPdf]}
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => v.toFixed(1)}
              width={40}
            />

            <Tooltip content={<CustomTooltip />} />

            {/* CI90 Reference Area */}
            <ReferenceArea
              x1={ci90.lower}
              x2={ci90.upper}
              fill="#93c5fd"
              fillOpacity={0.2}
              stroke="#3b82f6"
              strokeOpacity={0.3}
              strokeDasharray="3 3"
            />

            {/* CI50 Reference Area */}
            <ReferenceArea
              x1={ci50.lower}
              x2={ci50.upper}
              fill="#3b82f6"
              fillOpacity={0.3}
              stroke="#3b82f6"
              strokeOpacity={0.5}
            />

            {/* Main Distribution Curve */}
            <Area
              type="monotone"
              dataKey="pdf"
              stroke="#8b5cf6"
              strokeWidth={2}
              fill="url(#pdfGradient)"
              isAnimationActive={false}
            />

            {/* Point Estimate Reference Line */}
            <ReferenceLine
              x={pointEstimate}
              stroke="#7c3aed"
              strokeWidth={2}
              strokeDasharray="5 5"
              label={{
                value: `${(pointEstimate * 100).toFixed(0)}%`,
                position: "top",
                fill: "#7c3aed",
                fontSize: 12,
                fontWeight: "bold",
              }}
            />
          </AreaChart>
        </ResponsiveContainer>

        {/* Legend */}
        <div className="flex justify-center gap-6 text-xs mt-2">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-purple-500" />
            <span>Point Estimate</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-blue-500/50" />
            <span>50% CI</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-blue-300/40" />
            <span>90% CI</span>
          </div>
        </div>

        {/* Percentiles */}
        {showPercentiles && (
          <PercentilesDisplay percentiles={distributionCurve.percentiles} />
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================
// Mini Version for Dashboard/Summary
// ============================================================

export function MiniDistributionChart({
  distributionCurve,
  pointEstimate,
  ci90,
  height = 100,
}: {
  distributionCurve: Layer5DistributionCurve;
  pointEstimate: number;
  ci90: ConfidenceInterval;
  height?: number;
}) {
  const chartData = useMemo(() => {
    return distributionCurve.points.map((point) => ({
      x: point.x,
      pdf: point.pdf,
    }));
  }, [distributionCurve.points]);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
        <defs>
          <linearGradient id="miniPdfGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.6} />
            <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.1} />
          </linearGradient>
        </defs>

        <ReferenceArea
          x1={ci90.lower}
          x2={ci90.upper}
          fill="#93c5fd"
          fillOpacity={0.3}
        />

        <Area
          type="monotone"
          dataKey="pdf"
          stroke="#8b5cf6"
          strokeWidth={1.5}
          fill="url(#miniPdfGradient)"
          isAnimationActive={false}
        />

        <ReferenceLine
          x={pointEstimate}
          stroke="#7c3aed"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default ProbabilityDistributionChart;
