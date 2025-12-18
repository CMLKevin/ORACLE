"use client";

import * as React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface AnimatedCardProps extends Omit<HTMLMotionProps<"div">, "children"> {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  className?: string;
}

export function AnimatedCard({
  children,
  delay = 0,
  duration = 0.3,
  className,
  ...props
}: AnimatedCardProps) {
  const shouldReduceMotion = useReducedMotion();

  // If user prefers reduced motion, render static card
  if (shouldReduceMotion) {
    return <Card className={cn(className)}>{children}</Card>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{
        duration,
        delay,
        ease: "easeOut",
      }}
      {...props}
    >
      <Card className={cn(className)}>{children}</Card>
    </motion.div>
  );
}

// Re-export card sub-components for convenience
export { CardHeader, CardTitle, CardDescription, CardContent, CardFooter };

// Animated card with hover effects
interface AnimatedHoverCardProps extends AnimatedCardProps {
  hoverScale?: number;
  hoverY?: number;
}

export function AnimatedHoverCard({
  children,
  delay = 0,
  duration = 0.3,
  hoverScale = 1.02,
  hoverY = -4,
  className,
  ...props
}: AnimatedHoverCardProps) {
  const shouldReduceMotion = useReducedMotion();

  // If user prefers reduced motion, render static card with simple hover effect
  if (shouldReduceMotion) {
    return (
      <Card className={cn("transition-shadow hover:shadow-lg", className)}>
        {children}
      </Card>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      whileHover={{
        scale: hoverScale,
        y: hoverY,
        transition: { duration: 0.2 },
      }}
      transition={{
        duration,
        delay,
        ease: "easeOut",
      }}
      {...props}
    >
      <Card className={cn("transition-shadow hover:shadow-lg", className)}>
        {children}
      </Card>
    </motion.div>
  );
}

// Click-animated card
export function AnimatedClickCard({
  children,
  delay = 0,
  duration = 0.3,
  className,
  onClick,
  ...props
}: AnimatedCardProps & { onClick?: () => void }) {
  const shouldReduceMotion = useReducedMotion();

  // If user prefers reduced motion, render static clickable card
  if (shouldReduceMotion) {
    return (
      <Card
        className={cn(className)}
        onClick={onClick}
        style={{ cursor: onClick ? "pointer" : "default" }}
      >
        {children}
      </Card>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.98 }}
      transition={{
        duration,
        delay,
        ease: "easeOut",
      }}
      onClick={onClick}
      style={{ cursor: onClick ? "pointer" : "default" }}
      {...props}
    >
      <Card className={cn(className)}>{children}</Card>
    </motion.div>
  );
}
