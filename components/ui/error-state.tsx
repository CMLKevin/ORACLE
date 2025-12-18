"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  AlertTriangle,
  XCircle,
  RefreshCw,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

type ErrorVariant = "warning" | "error" | "critical";

interface ErrorStateProps {
  title?: string;
  message: string;
  variant?: ErrorVariant;
  onRetry?: () => void;
  onDismiss?: () => void;
  showTechnicalDetails?: boolean;
  technicalDetails?: string;
  className?: string;
  isRetrying?: boolean;
}

const variantConfig = {
  warning: {
    icon: AlertTriangle,
    containerClass: "border-yellow-500/50 bg-yellow-500/10",
    iconClass: "text-yellow-500",
    titleClass: "text-yellow-700 dark:text-yellow-400",
  },
  error: {
    icon: AlertCircle,
    containerClass: "border-red-500/50 bg-red-500/10",
    iconClass: "text-red-500",
    titleClass: "text-red-700 dark:text-red-400",
  },
  critical: {
    icon: XCircle,
    containerClass: "border-red-700/50 bg-red-700/10",
    iconClass: "text-red-700",
    titleClass: "text-red-800 dark:text-red-300",
  },
};

export function ErrorState({
  title,
  message,
  variant = "error",
  onRetry,
  onDismiss,
  showTechnicalDetails = false,
  technicalDetails,
  className,
  isRetrying = false,
}: ErrorStateProps) {
  const [isDetailsExpanded, setIsDetailsExpanded] = React.useState(false);
  const config = variantConfig[variant];
  const Icon = config.icon;

  const defaultTitles = {
    warning: "Warning",
    error: "Something went wrong",
    critical: "Critical Error",
  };

  return (
    <motion.div
      className={cn(
        "rounded-lg border p-4",
        config.containerClass,
        className
      )}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2 }}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn("h-5 w-5 mt-0.5 shrink-0", config.iconClass)} />

        <div className="flex-1 min-w-0">
          <h4 className={cn("font-medium", config.titleClass)}>
            {title || defaultTitles[variant]}
          </h4>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>

          {showTechnicalDetails && technicalDetails && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setIsDetailsExpanded(!isDetailsExpanded)}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {isDetailsExpanded ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
                Technical details
              </button>

              <AnimatePresence>
                {isDetailsExpanded && (
                  <motion.pre
                    className="mt-2 p-2 rounded bg-muted text-xs font-mono overflow-x-auto"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    {technicalDetails}
                  </motion.pre>
                )}
              </AnimatePresence>
            </div>
          )}

          {(onRetry || onDismiss) && (
            <div className="mt-3 flex items-center gap-2">
              {onRetry && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onRetry}
                  disabled={isRetrying}
                  className="h-7 text-xs"
                >
                  {isRetrying ? (
                    <RefreshCw className="mr-1 h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-1 h-3 w-3" />
                  )}
                  {isRetrying ? "Retrying..." : "Try Again"}
                </Button>
              )}
              {onDismiss && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={onDismiss}
                  className="h-7 text-xs"
                >
                  Dismiss
                </Button>
              )}
            </div>
          )}
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 p-1 rounded-md hover:bg-muted transition-colors"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        )}
      </div>
    </motion.div>
  );
}

// Inline error for form fields
interface InlineErrorProps {
  message: string;
  className?: string;
}

export function InlineError({ message, className }: InlineErrorProps) {
  return (
    <motion.p
      className={cn("text-sm text-red-500 flex items-center gap-1", className)}
      initial={{ opacity: 0, y: -5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -5 }}
    >
      <AlertCircle className="h-3 w-3" />
      {message}
    </motion.p>
  );
}

// Full page error state
interface FullPageErrorProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  onGoBack?: () => void;
  className?: string;
}

export function FullPageError({
  title = "Something went wrong",
  message,
  onRetry,
  onGoBack,
  className,
}: FullPageErrorProps) {
  return (
    <motion.div
      className={cn(
        "flex min-h-[400px] flex-col items-center justify-center text-center p-8",
        className
      )}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <motion.div
        className="mb-4 rounded-full bg-red-500/10 p-4"
        initial={{ scale: 0.8 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.1, type: "spring" }}
      >
        <AlertCircle className="h-12 w-12 text-red-500" />
      </motion.div>

      <motion.h2
        className="text-xl font-semibold text-foreground"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
      >
        {title}
      </motion.h2>

      <motion.p
        className="mt-2 max-w-md text-muted-foreground"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        {message}
      </motion.p>

      <motion.div
        className="mt-6 flex items-center gap-3"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
      >
        {onRetry && (
          <Button onClick={onRetry}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Try Again
          </Button>
        )}
        {onGoBack && (
          <Button variant="outline" onClick={onGoBack}>
            Go Back
          </Button>
        )}
      </motion.div>
    </motion.div>
  );
}

// Toast-style error notification
interface ErrorToastProps {
  message: string;
  onDismiss?: () => void;
  autoHideDuration?: number;
  className?: string;
}

export function ErrorToast({
  message,
  onDismiss,
  autoHideDuration = 5000,
  className,
}: ErrorToastProps) {
  React.useEffect(() => {
    if (autoHideDuration && onDismiss) {
      const timer = setTimeout(onDismiss, autoHideDuration);
      return () => clearTimeout(timer);
    }
  }, [autoHideDuration, onDismiss]);

  return (
    <motion.div
      className={cn(
        "fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border border-red-500/50 bg-background p-4 shadow-lg",
        className
      )}
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.95 }}
    >
      <AlertCircle className="h-5 w-5 text-red-500 shrink-0" />
      <p className="text-sm">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 p-1 rounded hover:bg-muted transition-colors"
        >
          <X className="h-4 w-4 text-muted-foreground" />
        </button>
      )}
    </motion.div>
  );
}

// Network error specific state
export function NetworkError({
  onRetry,
  className,
}: {
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <ErrorState
      variant="warning"
      title="Connection Issue"
      message="Unable to connect to the server. Please check your internet connection and try again."
      onRetry={onRetry}
      className={className}
    />
  );
}

// API rate limit error
export function RateLimitError({
  retryAfterSeconds,
  onRetry,
  className,
}: {
  retryAfterSeconds?: number;
  onRetry?: () => void;
  className?: string;
}) {
  const [countdown, setCountdown] = React.useState(retryAfterSeconds || 0);

  React.useEffect(() => {
    if (countdown > 0) {
      const timer = setInterval(() => {
        setCountdown((prev) => Math.max(0, prev - 1));
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [countdown]);

  return (
    <ErrorState
      variant="warning"
      title="Rate Limit Exceeded"
      message={
        countdown > 0
          ? `Too many requests. Please wait ${countdown} seconds before trying again.`
          : "Too many requests. Please try again in a moment."
      }
      onRetry={countdown === 0 ? onRetry : undefined}
      className={className}
    />
  );
}
