---
name: "Pixlume — Precision Dark Studio"
description: "High-contrast dark creative SaaS design system anchored in Almost Black surfaces, Charcoal editing panels, Poppins typography, and surgical Neon Lime (#D5FF40) accents."
---

## Overview

Pixlume is an AI-powered image editing SaaS platform built for creators, designers, and marketers who want studio-grade image workflows directly in their browser. The visual language balances **Minimalism** and **High-Contrast / Bold** precision—drawing inspiration from modern creative developer tools like Linear, Framer, and Raycast without sacrificing Pixlume's own unmistakable identity.

The interface is **dark-first** and canvas-centric: roughly 75% deep neutral dark surfaces (`#0F0F0F`, `#1A1A1A`, `#202020`), 15% crisp white and muted grey typography (`#FFFFFF`, `#C0C2B8`), and 10% surgical **Neon Lime** (`#D5FF40`) reserved strictly for primary CTAs, active navigation indicators, key highlights, and focus states. Unnecessary glassmorphism, backdrop blurs, heavy shadows, and unrelated accent hues (purple, indigo, pink, blue) are strictly prohibited.

## Colors

The palette preserves Pixlume's exact brand hex codes alongside semantic surface and text pairings that guarantee WCAG AA/AAA legibility on dark canvases.

- **Neon Lime (`#D5FF40` / `primary`):** Reserved for primary action buttons, active sidebar indicators, key metric highlights, and interactive focus rings. Never overused as a large background fill.
- **Almost Black (`#0F0F0F` / `surface`):** Dominant application background and editing canvas backdrop.
- **Charcoal (`#1A1A1A` / `surface-container`):** Primary cards, editing sidebars, navigation bars, and modal containers.
- **Dark Surface (`#202020` / `surface-container-high`):** Secondary cards, hover states, input backgrounds, and nested tool panels.
- **Pure White (`#FFFFFF` / `on-surface`):** Headings, primary labels, and active icon fills.
- **Muted Grey (`#C0C2B8` / `on-surface-variant`):** Descriptions, secondary metadata, timestamps, and subtle borders.

```yaml
colors:
  neon-lime: "#D5FF40"
  almost-black: "#0F0F0F"
  charcoal: "#1A1A1A"
  dark-surface: "#202020"
  muted-grey: "#C0C2B8"
  pure-white: "#FFFFFF"
  primary: "#D5FF40"
  on-primary: "#0F0F0F"
  primary-container: "#293500"
  on-primary-container: "#DCFF66"
  secondary: "#C0C2B8"
  on-secondary: "#0F0F0F"
  surface: "#0F0F0F"
  on-surface: "#FFFFFF"
  surface-container-low: "#141414"
  surface-container: "#1A1A1A"
  surface-container-high: "#202020"
  surface-container-highest: "#2A2B26"
  on-surface-variant: "#C0C2B8"
  outline: "#5E605A"
  outline-variant: "#282924"
  error: "#FF5449"
  on-error: "#0F0F0F"
  error-container: "#410002"
  on-error-container: "#FFDAD6"
  success: "#96B800"
  on-success: "#0F0F0F"
```

### Do's and Don'ts
- **Do** keep ~75% of the viewport in `#0F0F0F`, `#1A1A1A`, and `#202020` so uploaded photography and editing previews remain the undisputed focal point.
- **Do** pair `primary` (`#D5FF40`) backgrounds exclusively with `on-primary` (`#0F0F0F`) text for maximum contrast.
- **Don't** introduce purple, blue, pink, or unrelated accent colors anywhere in the UI.
- **Don't** apply `backdrop-blur` or glassmorphism to cards, headers, or modals; rely on solid tonal steps and subtle `outline-variant` borders.

## Typography

Pixlume uses **Poppins** across all headings, subheadings, body copy, and buttons, paired with **Source Code Pro** for technical readouts such as pixel dimensions, file sizes, and compression percentages.

- **Headings:** Poppins Bold (`700`) with tight tracking (`-0.02em`) for commanding hero and section statements.
- **Subheadings & Buttons:** Poppins SemiBold (`600`) for clear hierarchy and crisp, confident action labels.
- **Body Text:** Poppins Regular (`400`) at comfortable line heights (`1.5`) for effortless scanning.

```yaml
typography:
  display-lg:
    fontFamily: "Poppins"
    fontSize: 56px
    fontWeight: 700
    lineHeight: 64px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Poppins"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.6px
  display-md:
    fontFamily: "Poppins"
    fontSize: 44px
    fontWeight: 700
    lineHeight: 52px
    letterSpacing: -0.8px
  display-md-mobile:
    fontFamily: "Poppins"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg:
    fontFamily: "Poppins"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Poppins"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Poppins"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.3px
  headline-sm:
    fontFamily: "Poppins"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Poppins"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Poppins"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Poppins"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Poppins"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Poppins"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Poppins"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Poppins"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Poppins"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Poppins"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Pixlume uses a **12-column Fluid Grid** inside a `1440px` max-width container on marketing pages, and a **fixed-sidebar + fluid-workspace** shell inside the authenticated SaaS application. A strict `4px` / `8px` spacing scale governs all padding, gaps, and section rhythms.

- **Desktop (`1440px`):** `260px` persistent left sidebar + fluid main workspace (`32px` outer padding, `24px` grid gutters).
- **Tablet (`768px`):** Collapsible drawer sidebar, 2-column tool grids, stacked inspector panels.
- **Mobile (`390px`):** Compact top bar with menu trigger, single-column layouts, `16px` page margins, and touch-friendly `44px+` interactive targets.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  section-lg: 96px
  page-margin: 24px
  page-margin-mobile: 16px
```

## Elevation & Depth

Hierarchy is established through **tonal surface stepping** (`#0F0F0F` base → `#1A1A1A` charcoal panels → `#202020` elevated controls) paired with crisp `1px` low-contrast `outline-variant` (`#282924`) borders. Shadows are minimal and never heavy; active or highlighted elements (such as the Pro plan card or active tool card) use a subtle `1px` `primary` (`#D5FF40`) border or soft outer lime ring rather than blur-heavy drop shadows.

## Shapes

Corners are moderately rounded to feel engineered yet approachable: crisp `8px`–`12px` radii for buttons, inputs, and image thumbnails, `16px` for cards and editing panels, and `9999px` pill shapes for status badges and toggles.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, responsive, and restrained—mirroring a precision creative tool. Button hovers, focus rings, and tab switches resolve within `120ms`, while panels and modals enter over `220ms` with a clean deceleration curve. No decorative looping animations or layout-thrashing transitions.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, capable, and uncluttered—speaking like a creative studio partner rather than a hype-driven marketing bot. Avoid buzzwords ("seamlessly", "elevate", "unlock").
- **Capitalisation:** Title Case for primary navigation items and tool names (`Background Remover`, `Image Resizer`); Sentence case for descriptions, tooltips, and helper copy.
- **Button and action labels:** Action-verb + outcome (`Remove Background`, `Download PNG`, `Compress Image`, `Start Editing Free`).
- **Numbers, dates, and units:** Use `tabular-nums` and `mono` styling for dimensions (`1080 × 1080 px`), file sizes (`2.4 MB → 310 KB`), and percentages (`-87%`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
