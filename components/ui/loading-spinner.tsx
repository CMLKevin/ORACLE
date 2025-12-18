"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

// Standard rotating spinner
interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  color?: string;
}

const spinnerSizes = {
  sm: "h-4 w-4",
  md: "h-6 w-6",
  lg: "h-8 w-8",
  xl: "h-12 w-12",
};

export function LoadingSpinner({
  size = "md",
  className,
}: LoadingSpinnerProps) {
  return (
    <Loader2
      className={cn(
        "animate-spin text-muted-foreground",
        spinnerSizes[size],
        className
      )}
      role="status"
      aria-label="Loading"
    />
  );
}

// Pulsing dots animation
interface PulsingDotsProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  color?: string;
}

const dotSizes = {
  sm: "h-1.5 w-1.5",
  md: "h-2 w-2",
  lg: "h-3 w-3",
};

const dotContainerSizes = {
  sm: "gap-1",
  md: "gap-1.5",
  lg: "gap-2",
};

export function PulsingDots({
  size = "md",
  className,
}: PulsingDotsProps) {
  return (
    <div
      className={cn("flex items-center", dotContainerSizes[size], className)}
      role="status"
      aria-label="Loading"
    >
      {[0, 1, 2].map((index) => (
        <motion.div
          key={index}
          className={cn(
            "rounded-full bg-muted-foreground",
            dotSizes[size]
          )}
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.5, 1, 0.5],
          }}
          transition={{
            duration: 0.8,
            repeat: Infinity,
            delay: index * 0.15,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

// Bouncing dots animation
export function BouncingDots({
  size = "md",
  className,
}: PulsingDotsProps) {
  return (
    <div
      className={cn("flex items-end", dotContainerSizes[size], className)}
      role="status"
      aria-label="Loading"
    >
      {[0, 1, 2].map((index) => (
        <motion.div
          key={index}
          className={cn(
            "rounded-full bg-muted-foreground",
            dotSizes[size]
          )}
          animate={{
            y: [0, -8, 0],
          }}
          transition={{
            duration: 0.5,
            repeat: Infinity,
            delay: index * 0.1,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

// Full page loading overlay
interface LoadingOverlayProps {
  message?: string;
  className?: string;
}

export function LoadingOverlay({
  message = "Loading...",
  className,
}: LoadingOverlayProps) {
  return (
    <motion.div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm",
        className
      )}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="flex flex-col items-center gap-4">
        <LoadingSpinner size="xl" />
        <p className="text-muted-foreground">{message}</p>
      </div>
    </motion.div>
  );
}

// Inline loading with text
interface InlineLoadingProps {
  message?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function InlineLoading({
  message = "Loading",
  size = "md",
  className,
}: InlineLoadingProps) {
  const textSizes = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-lg",
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <LoadingSpinner size={size} />
      <span className={cn("text-muted-foreground", textSizes[size])}>
        {message}
      </span>
    </div>
  );
}

// Loading button content
interface LoadingButtonContentProps {
  loading: boolean;
  loadingText?: string;
  children: React.ReactNode;
  spinnerSize?: "sm" | "md" | "lg";
}

export function LoadingButtonContent({
  loading,
  loadingText,
  children,
  spinnerSize = "sm",
}: LoadingButtonContentProps) {
  if (!loading) return <>{children}</>;

  return (
    <span className="flex items-center gap-2">
      <LoadingSpinner size={spinnerSize} />
      {loadingText || children}
    </span>
  );
}

// Progress spinner with percentage
interface ProgressSpinnerProps {
  progress: number; // 0-100
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function ProgressSpinner({
  progress,
  size = 48,
  strokeWidth = 4,
  className,
}: ProgressSpinnerProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (progress / 100) * circumference;

  return (
    <div className={cn("relative inline-flex", className)}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          className="stroke-muted"
          fill="none"
          strokeWidth={strokeWidth}
          r={radius}
          cx={size / 2}
          cy={size / 2}
        />
        <motion.circle
          className="stroke-primary"
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          r={radius}
          cx={size / 2}
          cy={size / 2}
          style={{
            strokeDasharray: circumference,
          }}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-xs font-medium">{Math.round(progress)}%</span>
      </div>
    </div>
  );
}

// Layered loading indicator for ORACLE pipeline
interface LayerLoadingProps {
  currentLayer: number;
  totalLayers?: number;
  layerName?: string;
  className?: string;
}

export function LayerLoading({
  currentLayer,
  totalLayers = 5,
  layerName,
  className,
}: LayerLoadingProps) {
  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {layerName || `Processing Layer ${currentLayer}`}
        </span>
        <span className="font-medium">
          {currentLayer}/{totalLayers}
        </span>
      </div>
      <div className="flex gap-1">
        {Array.from({ length: totalLayers }).map((_, index) => {
          const isCompleted = index < currentLayer;
          const isCurrent = index === currentLayer - 1;

          return (
            <motion.div
              key={index}
              className={cn(
                "h-2 flex-1 rounded-full",
                isCompleted && "bg-primary",
                isCurrent && "bg-primary/50",
                !isCompleted && !isCurrent && "bg-muted"
              )}
              initial={isCurrent ? { opacity: 0.5 } : {}}
              animate={
                isCurrent
                  ? {
                      opacity: [0.5, 1, 0.5],
                    }
                  : {}
              }
              transition={
                isCurrent
                  ? {
                      duration: 1,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }
                  : {}
              }
            />
          );
        })}
      </div>
    </div>
  );
}
