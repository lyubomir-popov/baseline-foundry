# Agent instructions (Baseline Foundry)

Keep this file limited to always-on invariants and cold-start pointers. Live
state, operational detail, queue order, and spec status each have another owner.

## Commit identity

New agent-created commits must use the configured human name and email as both
author and committer. Never use Codex, Claude, Copilot, Agent, or another tool
identity in either field. Co-author trailers do not replace the human identity.
Check `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT` before each
commit; stop and ask the owner if either is missing, abbreviated, or non-human.
Do not use `--author`, `git -c`, or environment overrides to name an agent.
Preserve the original human author when amending or cherry-picking another
person's commit. Verify `git show --no-patch --format=fuller HEAD` before
pushing. Do not rewrite existing authorship or change identity configuration
without explicit approval.

## Cold start

Read in this order:

1. [`AGENT-INBOX.md`](AGENT-INBOX.md) for the current task, blockers, and
   last-known-green state.
2. [`docs/agent-index.md`](docs/agent-index.md) for commands, source routing,
   traps, and validation economy.
3. [`docs/specs.md`](docs/specs.md), then only the active package and source
   files named by the task.

| Need | Single owner |
|---|---|
| Always-on invariants | `AGENTS.md` |
| Live state and handover | `AGENT-INBOX.md` |
| Operational how-to | `docs/agent-index.md` |
| Cross-spec order and short backlog | `TODO.md` |
| Spec catalog and status | `docs/specs.md` |
| Human async notes | `INBOX.md` |
| Durable feature intent and evidence | `specs/<id>-<slug>/` |
| Durable architecture decisions | `docs/architecture.md` |

## Product invariants

- Baseline Foundry is design-led internal tooling. Explicit owner decisions and
  local active specs govern it; a Pragma or Canonical official-design-system
  compromise is not automatically a BF requirement.
- Semantic vertical spacing is container-owned in every built-in tier:
  editorial, documentation, app, and OS. Metric-aligned text keeps its
  measured top nudge and a bottom-margin compensation that is the smallest
  grid-closing value at least equal to that nudge. Text at the tier's root
  font size also adds the control block inset to both edges, so one line
  occupies exactly a control's seat and shares its baseline; larger roles keep
  the metric-only seat (owner decision 2026-11-16). Role space-after does not
  drive layout. Nested `bf-stack` containers own direct child gaps, and plain
  and visual-role-classed equivalents must occupy the same baseline-aligned
  box.
- Baseline compensation comes from real font metrics. The cap engine is a demo
  comparison, not a production surface.
- OS is the fourth first-class built-in tier. Density differences are
  intentional; entry points, selectors, public tokens, tests, and docs must be
  support-equivalent across all four tiers.
- Controls follow the Vanilla occupied-block model: symmetric nudge-derived
  padding, no target block size, and trailing compensation that snaps the
  occupied block to the grid.
- Component strokes are paint. Ordinary framed components use a locally reset,
  pointer-transparent automatic `::after` overlay with no wrapper, isolation,
  or z-index. Named leaf/native-part exceptions must keep zero layout borders;
  one-sided forced-colors paint uses a logical system-color border on the same
  out-of-flow owner, while all-sided paint uses an inset system outline.
- Focus paints inward only (SP-17): one 2px (`0.125rem`) ring inset by its own
  width, never outside the focused component's border box. While focused it
  replaces that owner's stroke and selection paint; forced colors paint it as
  an inset `Highlight` outline on the overlay.
- Canonical tagged navigation preserves the 2.375rem-by-1.375rem tag, 1rem mark
  box, and fixed 0.375rem mark-to-tag-bottom offset. The mark aligns to the first title
  line rather than the tag centre; the tag attaches to the navigation top and
  must not stretch to the full occupied row.
- `bf-grid`, `bf-stack`, `bf-cluster`, and `bf-section` stay small and
  composable. Default stacks own pattern-internal gaps; explicit section stacks
  own the larger boundary between complete patterns or sections.
- Public styling uses flat `bf-*` classes and `is-*` modifiers. No styled
  `data-*` selectors, `ui-*` roles, `p-*` compatibility layer, BEM API, or
  consumer overrides masquerading as components.
- Non-heading UI is body-sized unless a component exposes a real heading slot;
  the owner-approved private invariant indicator type is the narrow exception
  for Badge and StatusLabel.
- Generated files under `dist/` are outputs. Change config or source, then
  rebuild; never hand-edit generated CSS or JSON.
- Demos dogfood BF contracts and include only the minimum local specimen CSS
  required to frame or isolate the component.
- Ruling and requirement IDs are traceability, not explanations. In every
  demo, review, handover, and evidence record, cite the governing SP ID and
  status, then explain the operative rule at first mention; for example,
  `SP-5 (Experimental) — paint-only strokes`. A feature-local FR may follow
  for detail. Never imply approval or require the reader to hunt through a
  spec index to understand a label.
- A demo that claims BF or Pragma fidelity must load that system's shipped
  stylesheet and use its real classes and anatomy. List every stylesheet the
  page loads, and label local experimental CSS plainly. Do not mix systems on
  one page unless each specimen uses its named system's real CSS.
- Experimental component CSS changes only the construction under test. Do not
  invent component states, icons, radii, or behavior and present them as a
  shipped contract.

## Baseline Foundry and Pragma

- BF is the owner's fast sandbox. Spacing and typography decisions are proven
  here first, then reimplemented in the official Pragma repository; the two
  keep separate goals but implement shared spacing decisions in sync.
- Pragma-targeted planning packages may live in BF. Pragma source code never
  does. Neither repository's measured values are evidence for the other.
- Baseline alignment technique is deliberately different. BF uses only
  metric-based nudges generated from real font files; CSS `1cap` alignment is
  rejected for BF by owner decision (2026-09-30). Pragma uses `1cap` because its
  lead engineer prefers it; that choice stays in Pragma and must not be ported
  back. Body-line phase is excluded from BF by owner decision; its parked Spec
  026 branch is historical work, not a future implementation instruction.
- Spacing work from 2026-10-10 runs across three repositories: the canonical
  spacing spec repository orchestrates, BF is the sandbox worker that builds
  one bucket page per spacing bucket, and a Pragma preview branch shows the
  same bucket on Pragma's components. Roles, paths and how to drive it are in
  [`AGENT-INBOX.md`](AGENT-INBOX.md).

## Spec workflow

- Load Spec Kit commands/templates only when the user requests spec work.
- Spec-driven work uses one active package under `specs/<id>-<slug>/` and a
  matching `feat/<id>-<slug>` branch.
- Put problem, outcomes, and acceptance in `spec.md`; technical decisions in
  `plan.md`/`research.md`; executable order in `tasks.md`; QA routes in
  `quickstart.md`; closeout evidence in `review.md`.
- Completed packages move to `docs/spec-archive/` after merge. Git is the
  chronological history; do not recreate a global history narrative.
- Preserve unrelated dirty work. Do not switch or rewrite a branch when the
  active package does not match it.

## Validation

Run the smallest relevant check while iterating. Before closeout run:

```powershell
npm test
npm run qa:components
```

Component work also requires browser review of the affected demo states.
