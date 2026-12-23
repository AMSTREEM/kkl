# FORMA — Workspace Guardrails

## UI & Design-System Rules
- **Styling**: Tailwind tokens from `src/index.css` only (OKLCH Slate-Cobalt, `--brand-hue: 252`, `--radius: 0.625rem`). Never write raw hex colors, `bg-blue-*`, `text-emerald-*`, inline `style={{ color }}`, or arbitrary `z-[...]`.
- **Accent Token Contract**: Use `bg-primary text-primary-foreground` for solid primary actions and `bg-accent-surface text-accent-surface-foreground` (or `bg-muted`) for hover/selected washes. Legacy `--color-accent` remains aliased to `--primary` only to keep unmigrated `bg-accent text-accent-ink` callers readable.
- **Primitives**: Import base Radix controls from `src/components/ui/*` (React 19 `ComponentProps`, `data-slot`, `size-*`) and shared layouts from `src/components/os/OsPrimitives.tsx` (`PageHeader`, `SectionCard`, `EntityRow`, `EmptyState`, `SaveStateBadge`, `FilterToolbar`, `AiProposalCard`, `ChartCard`). Never rebuild custom modals, tabs, badges, or dropdowns inside feature views.
- **Primitive Base**: Keep **Radix UI** (`asChild`) across the entire repo — never mix in Base UI `render` props.
- **Typography**: Keep `Space Grotesk` (display), `DM Sans` (body), and `IBM Plex Mono` (mono/metrics). Pair every counter, streak, timestamp, and chart axis with `tabular-nums`.
- **File Size**: Keep every new `.tsx` component under ~350 lines. Extract subcomponents when adding features.
- **Motion**: Use `PanelPresence`, `ViewFade`, `TickMicro`, or `ListReorder` from `MotionPrimitives.tsx` (`<=200ms`, `--ease-standard`). No bouncy springs or entrance staggers in daily workspace views. Always honor `prefers-reduced-motion`. (Keep landing film motion isolated to `PublicLanding.tsx`.)
- **Accessibility**: Icon-only buttons require `aria-label`. Never rely on color alone for status (`SaveStateBadge` pairs icon + label + tint). Minimum `24×24px` interactive targets (`44px` on mobile). Add `scroll-mt-16` / `scroll-pb-20` on scrollable workspace containers so sticky headers, bottom nav, and drawers never obscure focus.
- **Z-Index Ladder**: `0` canvas -> `10` sticky headers/subnav -> `20` sidebar rail -> `30` popovers/tooltips -> `40` AI drawer/sheets -> `50` dialogs/command palette -> `60` toasts.
- **Charts**: Always bind domain series to `var(--chart-1)` through `var(--chart-5)` in fixed order (Work, Habits, Energy, Vault, Balance) via `ChartCard`.
