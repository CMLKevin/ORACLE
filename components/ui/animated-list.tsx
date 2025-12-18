"use client";

import * as React from "react";
import { motion, AnimatePresence, useReducedMotion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";

// Stagger configuration
const defaultStaggerChildren = 0.05;
const defaultDelayChildren = 0;

// Animation variants
const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: (custom: { stagger?: number; delay?: number } = {}) => ({
    opacity: 1,
    transition: {
      staggerChildren: custom.stagger ?? defaultStaggerChildren,
      delayChildren: custom.delay ?? defaultDelayChildren,
    },
  }),
  exit: {
    opacity: 0,
    transition: {
      staggerChildren: 0.03,
      staggerDirection: -1,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.3,
      ease: "easeOut",
    },
  },
  exit: {
    opacity: 0,
    y: -10,
    transition: {
      duration: 0.2,
    },
  },
};

const fadeItemVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.3,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      duration: 0.2,
    },
  },
};

const scaleItemVariants: Variants = {
  hidden: { opacity: 0, scale: 0.8 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: 0.3,
      ease: "easeOut",
    },
  },
  exit: {
    opacity: 0,
    scale: 0.8,
    transition: {
      duration: 0.2,
    },
  },
};

const slideItemVariants: Variants = {
  hidden: { opacity: 0, x: -20 },
  visible: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.3,
      ease: "easeOut",
    },
  },
  exit: {
    opacity: 0,
    x: 20,
    transition: {
      duration: 0.2,
    },
  },
};

type AnimationType = "slide-up" | "fade" | "scale" | "slide-left";

interface AnimatedListProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  initialDelay?: number;
  animation?: AnimationType;
}

export function AnimatedList({
  children,
  className,
  staggerDelay = defaultStaggerChildren,
  initialDelay = defaultDelayChildren,
  animation = "slide-up",
}: AnimatedListProps) {
  const shouldReduceMotion = useReducedMotion();

  // If user prefers reduced motion, render without animations
  if (shouldReduceMotion) {
    return (
      <div className={cn(className)}>
        {React.Children.map(children, (child) => {
          if (!React.isValidElement(child)) return child;
          return child;
        })}
      </div>
    );
  }

  return (
    <motion.div
      className={cn(className)}
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      custom={{ stagger: staggerDelay, delay: initialDelay }}
    >
      <AnimatePresence mode="popLayout">
        {React.Children.map(children, (child, index) => {
          if (!React.isValidElement(child)) return child;

          const variants = {
            "slide-up": itemVariants,
            "fade": fadeItemVariants,
            "scale": scaleItemVariants,
            "slide-left": slideItemVariants,
          }[animation];

          return (
            <motion.div key={child.key ?? index} variants={variants}>
              {child}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </motion.div>
  );
}

// Animated list item for manual control
interface AnimatedListItemProps {
  children: React.ReactNode;
  className?: string;
  animation?: AnimationType;
  delay?: number;
}

export function AnimatedListItem({
  children,
  className,
  animation = "slide-up",
  delay = 0,
}: AnimatedListItemProps) {
  const variants = {
    "slide-up": itemVariants,
    "fade": fadeItemVariants,
    "scale": scaleItemVariants,
    "slide-left": slideItemVariants,
  }[animation];

  return (
    <motion.div
      className={cn(className)}
      variants={variants}
      initial="hidden"
      animate="visible"
      exit="exit"
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

// Simple fade-in wrapper for any content
interface FadeInProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
}

export function FadeIn({
  children,
  className,
  delay = 0,
  duration = 0.3,
}: FadeInProps) {
  return (
    <motion.div
      className={cn(className)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration, delay }}
    >
      {children}
    </motion.div>
  );
}

// Slide in from specified direction
interface SlideInProps {
  children: React.ReactNode;
  className?: string;
  direction?: "up" | "down" | "left" | "right";
  delay?: number;
  duration?: number;
  distance?: number;
}

export function SlideIn({
  children,
  className,
  direction = "up",
  delay = 0,
  duration = 0.3,
  distance = 20,
}: SlideInProps) {
  const directionMap = {
    up: { y: distance },
    down: { y: -distance },
    left: { x: distance },
    right: { x: -distance },
  };

  return (
    <motion.div
      className={cn(className)}
      initial={{ opacity: 0, ...directionMap[direction] }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, ...directionMap[direction] }}
      transition={{ duration, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
