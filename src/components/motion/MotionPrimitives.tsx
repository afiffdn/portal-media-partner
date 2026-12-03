import React, { useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useInView,
  useReducedMotion,
} from 'motion/react';
import {
  dashboardPageVariants,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  publicPageVariants,
  scrollRevealVariants,
  staggerGroupVariants,
  staggerItemVariants,
  VIEWPORT_ONCE,
} from '../../lib/motion';

/**
 * Consistent scroll-triggered reveal wrapper.
 * Uses viewport={{ once: true }} to avoid repeated animations when scrolling up/down,
 * and simplifies automatically when user prefers reduced motion.
 */
export function ScrollReveal({
  children,
  className = '',
  delay = 0,
  y = 18,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={VIEWPORT_ONCE}
        transition={{ duration: 0.2 }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      variants={scrollRevealVariants}
      transition={{
        duration: MOTION_DURATIONS.scrollReveal,
        ease: MOTION_EASINGS.out,
        delay,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered reveal container for cards, lists, and editorial pillars.
 */
export function StaggerGroup({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={staggerGroupVariants}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div variants={staggerItemVariants} className={className}>
      {children}
    </motion.div>
  );
}

/**
 * Smooth viewport-triggered count-up for numeric statistics.
 * Immediately displays final value when reduced motion is enabled.
 */
export function AnimatedCounter({
  value,
  duration = 0.72,
  className = '',
}: {
  value: number;
  duration?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const [displayValue, setDisplayValue] = useState<number>(prefersReduced ? value : 0);

  useEffect(() => {
    if (prefersReduced) {
      setDisplayValue(value);
      return;
    }
    if (!inView) return;

    const controls = animate(0, value, {
      duration: value === 0 ? 0.1 : duration,
      ease: MOTION_EASINGS.out,
      onUpdate: (latest) => setDisplayValue(Math.round(latest)),
    });

    return () => controls.stop();
  }, [value, inView, duration, prefersReduced]);

  return (
    <span ref={ref} className={className}>
      {displayValue.toLocaleString('id-ID')}
    </span>
  );
}

/**
 * Lightweight, non-blocking page transition wrapper.
 * Does not delay clicks, scroll restoration, or browser history.
 */
export function PageTransition({
  children,
  routeKey,
  variant = 'dashboard',
  className = '',
}: {
  children: React.ReactNode;
  routeKey: string;
  variant?: 'public' | 'dashboard';
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <motion.div
        key={routeKey}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.14 }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      key={routeKey}
      variants={variant === 'public' ? publicPageVariants : dashboardPageVariants}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Animated horizontal progress bar for dashboard period completion and upload feedback.
 */
export function AnimatedProgressBar({
  percent,
  colorClass = 'bg-[#0B2545]',
  trackClass = 'bg-[#E2E8F0]',
  heightClass = 'h-1.5',
}: {
  percent: number;
  colorClass?: string;
  trackClass?: string;
  heightClass?: string;
}) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className={`w-full ${heightClass} ${trackClass} rounded-full overflow-hidden`}>
      <motion.div
        initial={{ scaleX: prefersReduced ? clamped / 100 : 0 }}
        whileInView={{ scaleX: clamped / 100 }}
        viewport={VIEWPORT_ONCE}
        transition={{
          duration: prefersReduced ? 0.01 : 0.65,
          ease: MOTION_EASINGS.civic,
        }}
        style={{ transformOrigin: 'left center' }}
        className={`h-full w-full ${colorClass} rounded-full`}
      />
    </div>
  );
}
