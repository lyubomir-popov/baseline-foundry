# Agent inbox — BF spacing worker

Date: 2026-11-15

## Authority and current dispatch

BF implements assigned spacing briefs on real BF components. The DS-specs
coordinator owns requirements, briefs, reviews, decisions and sign-offs in
`H:/WSL_dev_projects/canonical-spacing-spec` (canonical/DS-specs).
Read only the BF worker prompt in
`specs/024-semantic-spacing-token-schema/buckets/README.md` there and the
assigned brief. Write only in BF; relay findings through the owner in the
prompt's three-line format. Do not update the coordinator's files.

Current assignment: brief 18, `buckets/18-bf-cell-provider-context.md`, in
the root checkout on `feat/028-cell-provider-context`. The owner amended its
original ancestry premise: local merge `d04e5ecb9c7128e53a15764577307b10fdb7cc7a`
is the implementation base and contains both `cb7d82b` and accepted brief 17
`3d19277`. Main was clean after that authorized no-ff merge; nothing was pushed.

This slice only selects the private `--_bf-cell-control-block-current` channel
for native and ARIA cells. The existing `--bf-density-control-block-inset`
already has geometry consumers and remains unchanged. Selection resets at
product roots, passes through neutral wrappers and wins on a root that is
itself a cell. Controls do not consume the new channel. Search adoption and F1
construction remain separate; no next construction slice is authorized.

Brief 18 validation passes with npm 11.19.0: build/types, full npm test
(19,097 static checks, 332 baseline reports and full behavior), and component
QA (86 captures, 332 baseline reports). An initial static failure rejected the
fixture's 0px fallback; it now uses 0rem. The sentinel proof exposed and fixed
same-element scope-root selection before the passing runs.

Final focused proof: `npx --yes npm@11.19.0 exec -- tsx
scripts/behavior/cell-provider-context.ts --base-css-dir=tmp/cell-provider/base`.
The explicit directory holds the five stylesheets generated from merge base
`d04e5ec` before production edits. Their CSS matches the candidate after removing
only the new layers. Per run: 192 configurations, 4,800 selected observations,
1,536 mutation scenarios, 4,800 reference/candidate geometry node comparisons,
4,800 selected-only geometry node comparisons and two declaration-removal
negatives. Final replays pass with captured-base and selection-stripped modes;
ordinary runs require no temporary capture. The full suite preceded the
test-only explicit capture-argument cleanup; those final focused replays cover
both CLI paths. Production CSS did not change afterward. Rendered review covers
16 four-tier/width/direction states without page overflow or runtime errors.
Chromium only; no non-author or coordinator-review verdict is claimed.

## Local consolidation

The owner authorizes local main consolidation and historical worktree removal,
with all branches retained and no push. Main fast-forwards directly from
`3da251d` to accepted compact qualification `9feabdd`. Its ancestor `18857d9`
retains the Tab/Breadcrumb corrections; no separate owner acceptance for that
ancestor is inferred. The compact change is proof-only, not a Tooltip repair.
Historical dirty Spec 028 notes and four review receipts are committed on
`archive/028-shared-spacing-evidence`; preserve that branch.

Keep the main checkout, the brief 17 worktree and the separate Spec 029
worktree. Spec 029's figure-caption repair remains unmerged until accepted;
its technical closeout alone is not owner acceptance. Never force removal of
a dirty tree. Active portfolio upstream worktrees Spec 030 (image comparison)
and Spec 031 (checkable Chips) are also preserved; they appeared during cleanup
and remain owned by their respective worker sessions. All other historical
worktrees are removed, with every branch retained.

## Accepted contracts and remaining work

D1 article, D2 token contract and private D3 `d7eaba0` are accepted. BF token
consumption `0521fb7`, invariant indicator work and static navigation repairs
are already in history; do not repeat them. Production token release and
Pragma's required complete React demo remain separate. Owner bucket visual
sign-off stays open except where explicitly recorded by the coordinator.

Chips are legal in cells and supported static SideNavigation trailing slots,
never in Tabs. Tabs support static Badge indicators. Badge and StatusLabel
retain invariant smaller typography. BF uses real-font metric corrections in
all four first-class tiers, including OS; Pragma's cap-based construction is
not a BF implementation instruction. Body-line phase stays excluded.

Pragma's accepted compact Popover counterpart and cell-context selection do
not establish BF measurements or complete dense-control adoption. F1 table
construction, compound Search/Color, segmented/pagination and wider placement
coverage remain separate. No new value, density consumer or public API is
authorized by brief 18. The coordinator owns its focused technical review.

## Validation and hand-back

Use the pinned npm workflow. Consolidation requires `npm run check:types` and
`npm test`. Component work also requires affected browser review and the
repository's `npm run qa:components` closeout gate. Report actual failures and
unrun checks; do not infer a pass from prior receipts. Consolidation passes
types and full tests with npm 11.19.0 (19,045 build checks, all component
baseline and behavior checks). The initial type attempt lacked installed tsc;
pinned npm ci --ignore-scripts restored dependencies before the successful run.

One logical implementation commit and one bucket page per brief. No demo
chrome/composite-page work, provenance re-pins, manifests or audit ceremony.
No push, publication or additional merge without owner direction. Spec 025
landing and parked 020b/026 work remain outside this dispatch; their branches
are preserved even when their historical worktrees are removed.
