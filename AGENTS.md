<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Atelier 19 — конфигураторы мебели

## Stack

Next.js 16 (App Router, `cacheComponents`), React 19, TypeScript strict,
CSS Modules, React Three Fiber + drei, Zustand. Package manager: npm.

## Commands

- Dev: `npm run dev`
- Lint: `npm run lint`
- Types: `npx tsc --noEmit`
- Build: `npm run build`
- Visual + responsive tests: `npm run test:e2e`
- Unit tests: `npm run test:unit`
- Update visual baselines: `npm run test:e2e:update`
- Quick review of uncommitted changes: `/review`
- Deep review in a fresh read-only subagent, saved to `docs/reviews/`: `/review-save`
- Verify before finishing: `npm run lint && npx tsc --noEmit && npm run test:unit && npm run build`

## Testing

Playwright runs inside the pinned image `mcr.microsoft.com/playwright:v1.65.2-noble`
via docker compose. The image fixes OS, fonts and Chromium, so screenshots are
identical on macOS, Linux and CI.

- `npm run test:e2e` — run in Docker (production build on port 3100).
- `npm run test:e2e:update` — regenerate baselines.
- Baselines are `*-linux.png`; never generate them by running Playwright natively.
- When upgrading `@playwright/test`, update the image tag in `Dockerfile` to the
  same version, otherwise the bundled browser revision will not match.

Three viewports: mobile 390×844, tablet 768×1024, desktop 1366×768, with
`deviceScaleFactor: 1` and `maxDiffPixelRatio: 0.01`. Breakpoints are 640 and
1024; responsive tests assert both boundaries. Visual baselines cover the
chair, the rectangular desk, the L-shaped desk, the rounded desk with side
panels, the L-shaped desk with an inner fillet, the left-wing L with an outer
fillet and a wing panel, the П-shaped desk, the П-shaped desk with panels
and rounding, a desk with a pedestal, a П desk with a pedestal facing the
niche, a pedestal replacing nearby legs, a pedestal joined to the side
panel, a pedestal with a door/knob and an open shelf, a pedestal with three
sections, a manually turned pedestal, a suspended pedestal, a pair of
pedestals with shared walnut fronts and its two recoloring states, a desk
with a back panel, and a print-ready specification sheet — 63 baselines
across three viewports (198 e2e tests total). Functional tests also cover the
URL FOUC guard, undo of pedestal removal, mobile pedestal cards in the
specification and 44 px touch targets with minimum UI text sizes.

Unit tests use Vitest (`src/**/*.test.ts`, node environment). They cover
desk plans and the pedestal validator, section height normalization, the
opening zone in front of the facades, multiple pedestals, join groups and
limits, shape constraints, URL round-trips, clamp notices, magnetic pedestal
clamping, back-panel geometry and pricing, pricing by section format and
suspension, manual facing, pedestal geometry parts, the outline builder with
corner highlights, leg/panel geometry, dimension drag mapping, pedestal
removal undo, specification and estimate building, and the chair options —
244 tests.
Keep them DOM-free: pure modules only.

## Structure

- `src/app` — routes, layout, global design tokens (`/`, `/desk`, `/desk/spec`)
- `src/components/workspace` — shared shell, price block, swatches, actions
- `src/components/icons` — plan switcher icons
- `src/components/chair` — chair scene and panel
- `src/components/desk` — parametric desk scene, panel, top-view diagram and printable specification sheet
- `src/components/three` — shared screenshot bridge
- `src/lib/config` — chair options, pricing, URL serialization
- `src/lib/desk` — desk options, wings/corners, outline, geometry, texture, URL, pedestal rows/geometry
- `src/lib/share` — share-card composition and download
- `src/hooks` — client hooks (URL sync per product)
- `src/store` — client state (Zustand)
- `public/models` — optimized `.glb` assets (generated; see `CREDITS.md`)
- `public/draco` — vendored Draco decoder (do not edit)
- `.opencode/agents/reviewer.md` — read-only reviewer subagent
- `.opencode/agents/ui-critic.md` — read-only UX/UI critic subagent
- `docs/reviews` — saved review reports
- `docs/screenshots` — screenshots for the case study

## Asset pipeline

Source files live outside the app in `../assets-src/`. Regenerate a model with:

```bash
npx @gltf-transform/cli optimize <src>.gltf public/models/<name>.glb \
  --compress draco --texture-compress webp --texture-size 1024 \
  --simplify false --palette false --join false
```

Record every asset in `public/models/CREDITS.md` with source, author and licence.

## Performance budgets (hard rules)

- Scene payload ≤ 2.5 MB; model ≤ 1.5 MB after Draco.
- Textures ≤ 1024²; KTX2 preferred, WebP accepted for transmission.
- ≤ 80 draw calls.
- No per-frame allocations inside `useFrame`; reuse vectors and matrices.
- Dispose geometries, materials and textures on unmount.
- `frameloop="demand"` unless continuous animation is required.
- No dynamic shadow maps on mobile until measured.

## Conventions

- Server Components by default. `'use client'` only for the canvas, panel and store.
- Colors live in `src/lib/config/options.ts` or CSS variables — never inline hex
  in components.
- `src/components/three` receives props and must not mutate store state.
- Prefer declarative R3F over imperative Three.js calls.
- Russian UI copy, English identifiers.

## Don't

- Don't add dependencies without asking.
- Don't edit files in `public/models/**` by hand — regenerate through the asset
  pipeline.
- Don't commit a `.glb` that exceeds the weight budget.

