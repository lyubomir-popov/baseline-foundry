# Agent index

This is the one-page cold-start quick reference for repository operations. It
does not own product invariants, live state, cross-spec order, or spec status.

## Source map

| Concern | Owner |
|---|---|
| Theme config and tier values | `config/tiers/*.json` (Editorial is the default) |
| Token and manifest construction | `src/build.ts`, `src/types.ts`, `src/presets.ts` |
| Typography/layout CSS | `src/css.ts`, `src/css-grid.ts`, `src/css-app-tier.ts` |
| Component assembly | `src/css-components.ts`, `src/css-components/*.ts` |
| Public runtime/API exports | `src/index.ts`, `package.json` |
| Demo catalog/runtime | `demo/page-catalog.js`, `demo/component-demo.js`, `demo/spec-runtime.js` |
| Static build contract | `scripts/validate-build.ts` |
| Browser baseline contract | `scripts/verify-component-baselines.ts` |
| Browser behavior contract | `scripts/verify-component-behavior.ts` |
| Screenshot catalog | `scripts/capture-component-screenshots.ts`, `scripts/component-demo-shared.ts` |

## Commands

```powershell
npm run build
npm run test:build
npm run test:components
npm run test:behavior
npm test
npm run qa:components
npm run qa:focus
npm run release:check
npm run release:preflight:test
npm run release:verify -- --pack-current
npm run demo:serve -- --host 127.0.0.1
```

The demo server on `http://127.0.0.1:4173` polls for changes so edits in the
shared Windows/WSL workspace appear without restarts. Temporary QA servers use
the browser-safe dynamic port range.

`npm run build:theme` regenerates CSS, tokens, surface manifests, presets, and
experiments. `npm run build:lib` compiles TypeScript. `npm test` is the full
non-screenshot gate. `npm run qa:components` captures and verifies component
surfaces. `npm run qa:focus` is the SP-17 focus coverage proof: every occurrence of
every keyboard stop on every component page, four tiers, light/dark/forced,
100%/150%, must show one whole 2px inward ring (the native Range thumb is
located from the raster and compared focused, blurred and clipped). A ring
band hidden by page chrome or a revealed tooltip fails, as does a page with
fewer keyboard stops than its entry in `expectedStops`. `-- --self-test`
confirms it still rejects fourteen known covers and gate escapes. Skips,
known-open and owner-accepted states are exact specimens in
`scripts/verify-focus-coverage.ts`: page, signature, configurations, verified
condition and the occurrences they cover; a new skip, a moved or changed
occurrence or a larger failure fails.
`-- --record` lists every non-passing occurrence for maintaining that list.

Visual QA pages (spec buckets, container ownership, the axis audits, the
round 5 gallery, baseline-engine comparisons and stress tests) sit in the page
frame under the tinted "Visual QA (temporary)" section at the top of the side
navigation, apart from the end-result site: one `visualQaPages` array and one
section entry in `demo/page-catalog.js`. Pages that draw measurement paint declare
`data-page-measurement="bands guides"` on `body` and tag that paint
`pc-measurement-band` or `pc-measurement-guide`; the frame then shows the
"Measurement bands" and "Measurement guides" footer switches. Standalone pages
that load their own bundle use `demo/review-frame.js`. `tsx
scripts/verify-component-behavior.ts --review-frame` checks the frame on every
QA page, the section's separation and that the switches move no box.

Package publication and downstream migration are documented in
[`publishing.md`](publishing.md). The generated npm tarball, rather than a Git
source archive, is the distributable because `dist/` is intentionally not
committed. Routine publication is OIDC-only and resumable after the immutable
npm step; the release workflow owns registry smoke verification, checksums,
tagging and GitHub release assets.

## Efficient search and reading

- Start from the active spec's file map. Do not preload all demos, generated
  CSS, or archived specs.
- Search source and config first. Inspect `dist/` only to verify generated
  contracts.
- `src/css-components.ts` is still a large assembly/legacy owner. New cohesive
  families should use a focused module under `src/css-components/` and preserve
  output order.
- Existing consumer evidence may live in sibling repos, but downstream product
  CSS is not the BF API. Separate reusable contracts from consumer features.

## Traps

- Shared class switching must be compared against direct tier bundles. A token
  present in direct `os.css` is not proof that `.bf-tier-os` is correct in
  `styles.css`.
- Test occupied control blocks, not raw border-box heights.
- Do not restore broad direct-child resets that erase baseline compensation.
  BF containers own semantic gaps, while metric-aligned text keeps its top
  nudge and bottom-margin compensation.
- Do not add arbitrary grid spans to solve a composed documentation layout.
- Article pagination is not numbered pagination and must not inherit disabled
  page-control behavior.
- `data-*` attributes may be JS/test hooks only and must never appear in CSS
  selectors.
- Generated font URLs are part of the consumer contract. Validate package
  contents, not only the source checkout.
- Existing `tmp/chevron-audit/` and `tmp/chevron-harness/` are user work. Do not
  delete or absorb them unless explicitly requested.

## Browser review

Use the demo catalog route for the affected component. Check the relevant tier,
desktop and constrained widths, focus/keyboard behavior, console output,
overflow, long copy, and RTL when the component is directional. Save durable
closeout evidence in the active package rather than this index.
