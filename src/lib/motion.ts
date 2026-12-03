import type { Transition, Variants } from 'motion/react';

/**
 * Centralized Motion Design Tokens — Portal Media Partner Kota Palu
 * Approach: Premium Digital Experience + Subtle Cinematic Motion + Professional Government Dashboard
 *
 * All UI animations prioritize GPU-composited properties (transform, opacity, clip-path)
 * with natural ease-out or critically damped springs — never mechanical linear UI timing.
 */

export const MOTION_DURATIONS = {
  button: 0.15,          // 120–180ms
  hover: 0.19,           // 160–220ms
  dropdown: 0.20,        // 180–240ms
  modal: 0.25,           // 200–300ms
  dashboard: 0.21,       // 180–250ms
  pagePublic: 0.28,      // crisp public route transition
  scrollReveal: 0.56,    // 450–700ms
  heroEntrance: 0.78,    // 600–1000ms
  floating: 6.4,         // 4–8 seconds ambient drift
} as const;

export const MOTION_EASINGS = {
  out: [0.22, 1, 0.36, 1] as const,
  civic: [0.16, 1, 0.3, 1] as const,
  inOut: [0.4, 0, 0.2, 1] as const,
  gentle: [0.25, 0.1, 0.25, 1] as const,
};

export const MOTION_SPRINGS = {
  snappy: { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.8 },
  indicator: { type: 'spring' as const, stiffness: 420, damping: 36, mass: 0.75 },
  modal: { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.9 },
  gentle: { type: 'spring' as const, stiffness: 260, damping: 28, mass: 0.95 },
  parallax: { stiffness: 120, damping: 26, mass: 0.4 },
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.16,
} as const;

export const heroContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.09,
      delayChildren: 0.05,
    },
  },
};

export const heroItemVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.heroEntrance,
      ease: MOTION_EASINGS.civic,
    },
  },
};

export const heroImageRevealVariants: Variants = {
  hidden: {
    opacity: 0,
    scale: 1.06,
    clipPath: 'inset(0% 0% 10% 0% round 8px)',
  },
  visible: {
    opacity: 1,
    scale: 1,
    clipPath: 'inset(0% 0% 0% 0% round 8px)',
    transition: {
      duration: 0.88,
      ease: MOTION_EASINGS.civic,
      delay: 0.14,
    },
  },
};

export const scrollRevealVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.scrollReveal,
      ease: MOTION_EASINGS.out,
    },
  },
};

export const staggerGroupVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.065,
      delayChildren: 0.04,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.46,
      ease: MOTION_EASINGS.out,
    },
  },
};

export const dashboardPageVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.dashboard,
      ease: MOTION_EASINGS.out,
    },
  },
};

export const publicPageVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.pagePublic,
      ease: MOTION_EASINGS.out,
    },
  },
};

export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: MOTION_DURATIONS.modal * 0.8, ease: MOTION_EASINGS.out },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.18, ease: MOTION_EASINGS.inOut },
  },
};

export const modalPanelVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: MOTION_SPRINGS.modal,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 6,
    transition: { duration: 0.16, ease: MOTION_EASINGS.inOut },
  },
};

export const dropdownVariants: Variants = {
  hidden: { opacity: 0, y: -6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: MOTION_DURATIONS.dropdown, ease: MOTION_EASINGS.out },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.16, ease: MOTION_EASINGS.inOut },
  },
};

export const toastVariants: Variants = {
  hidden: { opacity: 0, y: 14, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: MOTION_SPRINGS.snappy,
  },
  exit: {
    opacity: 0,
    x: 24,
    scale: 0.96,
    transition: { duration: 0.18, ease: MOTION_EASINGS.inOut },
  },
};

export const buttonTapTransition: Transition = {
  duration: MOTION_DURATIONS.button,
  ease: MOTION_EASINGS.out,
};

export const subtleCardHover = {
  y: -2,
  transition: { duration: MOTION_DURATIONS.hover, ease: MOTION_EASINGS.out },
};
