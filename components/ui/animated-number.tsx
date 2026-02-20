"use client";

import * as React from "react";
import { motion, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

interface AnimatedNumberProps {
  value: number;
  className?: string;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  springConfig?: {
    stiffness?: number;
    damping?: number;
  };
}

export function AnimatedNumber({
  value,
  className,
  duration = 0.5,
  decimals = 0,
  prefix = "",
  suffix = "",
  springConfig = { stiffness: 100, damping: 30 },
}: AnimatedNumberProps) {
  const spring = useSpring(0, {
    stiffness: springConfig.stiffness,
    damping: springConfig.damping,
    duration,
  });

  const display = useTransform(spring, (current) => {
    const formatted = current.toFixed(decimals);
    return `${prefix}${formatted}${suffix}`;
  });

  React.useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return <motion.span className={cn(className)}>{display}</motion.span>;
}

// Percentage display with animation
interface AnimatedPercentageProps {
  value: number; // 0-100 or 0-1
  className?: string;
  duration?: number;
  decimals?: number;
  isDecimal?: boolean; // true if value is 0-1, false if 0-100
}

export function AnimatedPercentage({
  value,
  className,
  duration = 0.5,
  decimals = 1,
  isDecimal = false,
}: AnimatedPercentageProps) {
  // Handle null/undefined/NaN values safely
  const safeValue = typeof value === "number" && !isNaN(value) ? value : 0;

  // Convert to percentage and clamp to valid range
  const rawDisplayValue = isDecimal ? safeValue * 100 : safeValue;
  const displayValue = Math.max(0, Math.min(100, rawDisplayValue));

  return (
    <AnimatedNumber
      value={displayValue}
      className={className}
      duration={duration}
      decimals={decimals}
      suffix="%"
    />
  );
}

// Currency display with animation
interface AnimatedCurrencyProps {
  value: number;
  className?: string;
  duration?: number;
  currency?: string;
  locale?: string;
}

export function AnimatedCurrency({
  value,
  className,
  duration = 0.5,
  currency = "USD",
  locale = "en-US",
}: AnimatedCurrencyProps) {
  const spring = useSpring(0, {
    stiffness: 100,
    damping: 30,
    duration,
  });

  const display = useTransform(spring, (current) => {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(current);
  });

  React.useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return <motion.span className={cn(className)}>{display}</motion.span>;
}

// Count up from 0 to target
interface CountUpProps {
  to: number;
  from?: number;
  className?: string;
  duration?: number;
  decimals?: number;
  delay?: number;
  onComplete?: () => void;
}

export function CountUp({
  to,
  from = 0,
  className,
  duration = 1,
  decimals = 0,
  delay = 0,
  onComplete,
}: CountUpProps) {
  const [displayValue, setDisplayValue] = React.useState(from);
  const [hasStarted, setHasStarted] = React.useState(false);

  React.useEffect(() => {
    const delayTimeout = setTimeout(() => {
      setHasStarted(true);
      const startTime = Date.now();
      const endTime = startTime + duration * 1000;
      const range = to - from;

      const animate = () => {
        const now = Date.now();
        if (now >= endTime) {
          setDisplayValue(to);
          onComplete?.();
          return;
        }

        const progress = (now - startTime) / (duration * 1000);
        // Ease out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplayValue(from + range * eased);
        requestAnimationFrame(animate);
      };

      requestAnimationFrame(animate);
    }, delay * 1000);

    return () => clearTimeout(delayTimeout);
  }, [to, from, duration, delay, onComplete]);

  return (
    <span className={cn(className)}>
      {displayValue.toFixed(decimals)}
    </span>
  );
}

// Animated score display (0-10 scale)
interface AnimatedScoreProps {
  score: number;
  maxScore?: number;
  className?: string;
  showMax?: boolean;
}

export function AnimatedScore({
  score,
  maxScore = 10,
  className,
  showMax = true,
}: AnimatedScoreProps) {
  return (
    <span className={cn(className)}>
      <AnimatedNumber value={score} decimals={1} />
      {showMax && <span className="text-muted-foreground">/{maxScore}</span>}
    </span>
  );
}
