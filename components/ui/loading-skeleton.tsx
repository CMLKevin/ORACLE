"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

// Base skeleton component with shimmer animation
interface SkeletonProps {
  className?: string;
  variant?: "text" | "circular" | "rectangular" | "rounded";
  width?: string | number;
  height?: string | number;
  animate?: boolean;
  style?: React.CSSProperties;
}

export function Skeleton({
  className,
  variant = "text",
  width,
  height,
  animate = true,
  style,
}: SkeletonProps) {
  const variantClasses = {
    text: "rounded",
    circular: "rounded-full",
    rectangular: "rounded-none",
    rounded: "rounded-lg",
  };

  return (
    <div
      className={cn(
        "bg-muted",
        animate && "animate-pulse",
        variantClasses[variant],
        className
      )}
      style={{
        width: typeof width === "number" ? `${width}px` : width,
        height: typeof height === "number" ? `${height}px` : height,
        ...style,
      }}
    />
  );
}

// Text skeleton with multiple lines
interface TextSkeletonProps {
  lines?: number;
  className?: string;
  lineClassName?: string;
  lastLineWidth?: string;
}

export function TextSkeleton({
  lines = 3,
  className,
  lineClassName,
  lastLineWidth = "60%",
}: TextSkeletonProps) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton
          key={index}
          className={cn("h-4", lineClassName)}
          style={{
            width: index === lines - 1 ? lastLineWidth : "100%",
          }}
        />
      ))}
    </div>
  );
}

// Card skeleton for forecast cards
export function ForecastCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-card p-6 shadow-sm",
        className
      )}
    >
      {/* Header */}
      <div className="mb-4 flex items-start justify-between">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" variant="rounded" />
      </div>

      {/* Probability display */}
      <div className="mb-4 flex items-center gap-4">
        <Skeleton className="h-16 w-24" variant="rounded" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-4 border-t">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-20" variant="rounded" />
      </div>
    </div>
  );
}

// Detailed forecast skeleton
export function ForecastDetailSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-6", className)}>
      {/* Title section */}
      <div className="space-y-2">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>

      {/* Main probability card */}
      <div className="rounded-lg border bg-card p-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-12 w-24" />
          </div>
          <Skeleton className="h-24 w-24" variant="circular" />
        </div>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-6 w-full rounded-full" />
        </div>
      </div>

      {/* Analysis cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-lg border bg-card p-4">
            <div className="mb-3 flex items-center gap-2">
              <Skeleton className="h-5 w-5" variant="circular" />
              <Skeleton className="h-5 w-32" />
            </div>
            <TextSkeleton lines={3} />
          </div>
        ))}
      </div>
    </div>
  );
}

// Table row skeleton
export function TableRowSkeleton({
  columns = 4,
  className,
}: {
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-4 py-3", className)}>
      {Array.from({ length: columns }).map((_, index) => (
        <Skeleton
          key={index}
          className="h-4"
          style={{ width: index === 0 ? "30%" : `${70 / (columns - 1)}%` }}
        />
      ))}
    </div>
  );
}

// Table skeleton
export function TableSkeleton({
  rows = 5,
  columns = 4,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      {/* Header */}
      <div className="flex items-center gap-4 py-3 border-b">
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton
            key={index}
            className="h-4"
            style={{ width: index === 0 ? "30%" : `${70 / (columns - 1)}%` }}
          />
        ))}
      </div>
      {/* Rows */}
      {Array.from({ length: rows }).map((_, index) => (
        <TableRowSkeleton key={index} columns={columns} />
      ))}
    </div>
  );
}

// List item skeleton
export function ListItemSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 py-2", className)}>
      <Skeleton className="h-10 w-10" variant="circular" />
      <div className="flex-1 space-y-1">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

// List skeleton
export function ListSkeleton({
  items = 5,
  className,
}: {
  items?: number;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: items }).map((_, index) => (
        <ListItemSkeleton key={index} />
      ))}
    </div>
  );
}

// Stats card skeleton
export function StatsCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-lg border bg-card p-4", className)}>
      <div className="flex items-center justify-between mb-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-4" variant="circular" />
      </div>
      <Skeleton className="h-8 w-16 mb-1" />
      <Skeleton className="h-3 w-20" />
    </div>
  );
}

// Dashboard skeleton
export function DashboardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-6", className)}>
      {/* Stats row */}
      <div className="grid gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <StatsCardSkeleton key={i} />
        ))}
      </div>

      {/* Main content */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          {[1, 2, 3].map((i) => (
            <ForecastCardSkeleton key={i} />
          ))}
        </div>
        <div className="space-y-4">
          <div className="rounded-lg border bg-card p-4">
            <Skeleton className="h-5 w-32 mb-4" />
            <ListSkeleton items={4} />
          </div>
        </div>
      </div>
    </div>
  );
}
