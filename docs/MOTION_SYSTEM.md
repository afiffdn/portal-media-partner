# Motion Design System & Quality Gate — Portal Media Partner Kota Palu

## 1. Library & Configuration
- **Primary Animation Library**: `motion` (`motion/react` v12) — single animation library; no duplicate JS animation libraries installed.
- **CSS Transitions**: Used for lightweight focus rings, hover color/border changes, and `.civic-shimmer` skeleton states (`src/index.css`).
- **Centralized Motion Tokens**: `src/lib/motion.ts` (durations, natural cubic-bezier easings, calibrated springs, `VIEWPORT_ONCE`, and reusable variants).
- **Reusable Motion Primitives**: `src/components/motion/MotionPrimitives.tsx` (`ScrollReveal`, `StaggerGroup`, `StaggerItem`, `AnimatedCounter`, `PageTransition`, `AnimatedProgressBar`).
- **Global Accessibility Wrapper**: `<MotionConfig reducedMotion="user">` in `src/App.tsx` plus explicit `useReducedMotion()` guards in parallax, floating ambient elements, count-up statistics, and spring transitions.

## 2. Motion Token Table (`src/lib/motion.ts`)

| Motion Category | Configured Duration / Spring |
| --- | ---: |
| Button interaction | `150ms` (`ease-out`) |
| Hover interaction | `190ms` (`ease-out`) |
| Dropdown / Alert / Mobile Drawer | `200ms` (`ease-out`) |
| Modal backdrop & panel | `250ms` + spring (`stiffness: 360, damping: 32`) |
| Dashboard page transition | `210ms` (`ease-out`, non-blocking) |
| Public page transition | `280ms` (`ease-out`, non-blocking) |
| Scroll reveal | `560ms` (`once: true`) |
| Hero staggered entrance & image clip-path reveal | `780ms–880ms` (`civic` ease-out) |
| Ambient background / floating depth plate | `6.4s` (desktop only, disabled on mobile & reduced-motion) |

## 3. Component Inventory with Motion

| Area | File | Implemented Motion & Micro-Interactions |
| --- | --- | --- |
| **Root Config** | `src/App.tsx` | `<MotionConfig reducedMotion="user">` |
| **Public Homepage** | `src/pages/public/HomePage.tsx` | Layered radial ambient background, scroll-linked parallax (`useScroll` + `useSpring` + `useTransform`) between foreground copy and hero architectural visual, `clip-path` image reveal, subtle floating coordinate plate (desktop only), staggered hero text reveal, CTA hover/tap, viewport count-up `StatStrip`, staggered active Media Partner rows, staggered governance pillars with animated hairline rule |
| **Public Navigation** | `src/components/layouts/PublicLayout.tsx` | `layoutId="public-nav-indicator"` active underline spring, scroll-aware header elevation, `AnimatePresence` mobile drawer, non-blocking `PageTransition` |
| **Public Directory** | `src/pages/public/MediaDirectoryPage.tsx` | `layoutId="public-category-tab"` animated category filter indicator (table rows intentionally do NOT re-animate on search/filter/pagination) |
| **Public About & Login** | `src/pages/public/AboutPage.tsx`, `src/pages/public/LoginPage.tsx` | `ScrollReveal`, `StaggerGroup` role cards, `AnimatePresence` validation error and bootstrap confirmation transitions |
| **Dashboard Shell** | `src/components/layouts/DashboardLayout.tsx` | `layoutId` smooth active sidebar indicator, `AnimatePresence` mobile slide-in drawer with body scroll lock, fast `210ms` `PageTransition` |
| **Admin Dashboard** | `src/pages/admin/AdminDashboardPage.tsx` | Count-up KPI `StatStrip`, `AnimatedProgressBar` LPJ approval rate bars, subtle hover feedback on rows |
| **Admin Filters** | `src/pages/admin/AdminMediaPartnersPage.tsx`, `src/pages/admin/AdminLpjSubmissionsPage.tsx` | Animated `layoutId` active filter tabs without table re-entrance noise |
| **Media LPJ Upload** | `src/pages/media/MediaLpjWorkspacePage.tsx` | Interactive drag-over visual state (`onDragOver`/`onDrop`), `AnimatePresence` animated upload progress bar |
| **Global Primitives** | `src/components/ui/Primitives.tsx`, `src/contexts/ToastContext.tsx` | `AnimatePresence` spring `Modal` + body scroll lock, `AnimatePresence` `Toast` enter/exit + auto-dismiss progress hairline, smooth `StatusBadge` state crossfade, `AnimatedCounter`, `.civic-shimmer` skeleton, staggered `Timeline` |

## 4. Performance & Accessibility Strategy
- Exclusively animates GPU-composited properties (`transform`, `opacity`, `clip-path`).
- Zero layout thrashing or heavy scroll listeners (uses Motion's internal `useScroll` motion values).
- Mobile (`< 1024px`) automatically disables parallax layers and floating animations to preserve touch-scroll fluidity.
- `prefers-reduced-motion: reduce` disables parallax, floating drift, count-up ticking, and spring travel, falling back to crisp opacity transitions.
