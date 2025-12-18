"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  FileQuestion,
  Inbox,
  Search,
  FolderOpen,
  type LucideIcon,
} from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
    variant?: "default" | "outline" | "secondary";
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
  size?: "sm" | "md" | "lg";
}

const sizeConfig = {
  sm: {
    icon: "h-8 w-8",
    container: "py-6",
    title: "text-base",
    description: "text-sm",
  },
  md: {
    icon: "h-12 w-12",
    container: "py-12",
    title: "text-lg",
    description: "text-sm",
  },
  lg: {
    icon: "h-16 w-16",
    container: "py-16",
    title: "text-xl",
    description: "text-base",
  },
};

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  secondaryAction,
  className,
  size = "md",
}: EmptyStateProps) {
  const config = sizeConfig[size];

  return (
    <motion.div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        config.container,
        className
      )}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <motion.div
        className="mb-4 rounded-full bg-muted p-3"
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.3 }}
      >
        <Icon className={cn("text-muted-foreground", config.icon)} />
      </motion.div>

      <motion.h3
        className={cn("font-semibold text-foreground", config.title)}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
      >
        {title}
      </motion.h3>

      {description && (
        <motion.p
          className={cn(
            "mt-1 max-w-sm text-muted-foreground",
            config.description
          )}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          {description}
        </motion.p>
      )}

      {(action || secondaryAction) && (
        <motion.div
          className="mt-4 flex items-center gap-2"
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          {action && (
            <Button
              onClick={action.onClick}
              variant={action.variant ?? "default"}
              size={size === "sm" ? "sm" : "default"}
            >
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              onClick={secondaryAction.onClick}
              variant="ghost"
              size={size === "sm" ? "sm" : "default"}
            >
              {secondaryAction.label}
            </Button>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}

// Pre-built empty states for common scenarios

export function NoForecastsEmptyState({
  onCreateNew,
  className,
}: {
  onCreateNew?: () => void;
  className?: string;
}) {
  return (
    <EmptyState
      icon={FileQuestion}
      title="No forecasts yet"
      description="Create your first forecast to get started with probability predictions."
      action={
        onCreateNew
          ? {
              label: "Create Forecast",
              onClick: onCreateNew,
            }
          : undefined
      }
      className={className}
    />
  );
}

export function NoSearchResultsEmptyState({
  query,
  onClear,
  className,
}: {
  query?: string;
  onClear?: () => void;
  className?: string;
}) {
  return (
    <EmptyState
      icon={Search}
      title="No results found"
      description={
        query
          ? `No forecasts matching "${query}". Try adjusting your search.`
          : "No forecasts match your current filters."
      }
      action={
        onClear
          ? {
              label: "Clear Search",
              onClick: onClear,
              variant: "outline",
            }
          : undefined
      }
      className={className}
      size="sm"
    />
  );
}

export function EmptyFolderState({
  folderName,
  onCreateNew,
  className,
}: {
  folderName?: string;
  onCreateNew?: () => void;
  className?: string;
}) {
  return (
    <EmptyState
      icon={FolderOpen}
      title={folderName ? `${folderName} is empty` : "This folder is empty"}
      description="Add items to this folder to organize your forecasts."
      action={
        onCreateNew
          ? {
              label: "Add Item",
              onClick: onCreateNew,
              variant: "outline",
            }
          : undefined
      }
      className={className}
    />
  );
}

// Illustration-based empty state
interface IllustratedEmptyStateProps extends Omit<EmptyStateProps, "icon"> {
  illustration?: React.ReactNode;
}

export function IllustratedEmptyState({
  illustration,
  title,
  description,
  action,
  secondaryAction,
  className,
  size = "md",
}: IllustratedEmptyStateProps) {
  const config = sizeConfig[size];

  return (
    <motion.div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        config.container,
        className
      )}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      {illustration && (
        <motion.div
          className="mb-6"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1, duration: 0.4 }}
        >
          {illustration}
        </motion.div>
      )}

      <motion.h3
        className={cn("font-semibold text-foreground", config.title)}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
      >
        {title}
      </motion.h3>

      {description && (
        <motion.p
          className={cn(
            "mt-2 max-w-md text-muted-foreground",
            config.description
          )}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          {description}
        </motion.p>
      )}

      {(action || secondaryAction) && (
        <motion.div
          className="mt-6 flex items-center gap-3"
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          {action && (
            <Button
              onClick={action.onClick}
              variant={action.variant ?? "default"}
            >
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button onClick={secondaryAction.onClick} variant="ghost">
              {secondaryAction.label}
            </Button>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}
