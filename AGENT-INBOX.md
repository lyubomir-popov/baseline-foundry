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

Current assignment: brief 17, `buckets/17-surface-part-gaps.md`, in
`H:/WSL_dev_projects/baseline-foundry-worktrees/feat-028-surface-part-gaps`,
branch `feat/028-surface-part-gaps`, base `9feabdd`. Reproduce the rendered
Docs/App inline-gap defect before splitting the three panel/modal header and
control gap shorthands into their existing block/inline channels. Preserve
block geometry, the tagged navigation zero-gap exception and all other scope
boundaries in the brief. Obtain non-author review and replay final proof.
Candidate brief 18 (universal cell selection) belongs to the coordinator;
do not start it.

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
authorized by brief 17.

## Text seat decision (2026-11-16)

Owner adopted Prototype B; it is merged to local main `dd44042` from
`proto/text-control-seat` (separate from brief 18). Root-size text adds the control block
inset to both metric edges, so paragraphs, labels and other root-size text
share a control's baseline and occupied block; larger roles keep the metric
seat. Docs/App gain 8px per root-size text block; Site and OS have a zero
inset and do not change. The build rejects a control inset that is not a whole
number of baseline units. The metric-flush Notification closure now subtracts
private unseated metric nudges. Evidence lives on bucket 01. Owner kept the SP-6 gaps (Docs/App
4/20/40, body-line multiples) on 2026-11-16; the mechanical 4/12/32 retune was
rejected because it would reopen the text/control mismatch. Open: the Pragma
port, drafted as coordinator brief 19 for dispatch after the owner's Pragma
bucket 01 QA on `feat/spacing-demo`.

## Type-scale divergence (parked, 2026-11-16)

Owner spotted heading styles that differ from the DS-specs type scale while
reviewing the text-seat prototype. Do not let this distract spacing work.
Sources: `canonical-spacing-spec/specs/type scale/draft.md` §3 tables and
`specs/typography-article/draft.md` tier usage.

- Fixed as a drive-by on `proto/text-control-seat`: Documentation h5 600 with
  no small caps, h6 400 (both sources agree); App h6 600 roman (both sources
  say 600; the article forbids italic in apps).
- Open: App small caps sit on h5 in BF and the article, but on h6 in the
  type-scale table. The coordinator must reconcile the two sources.
- Open: Editorial h2 200 (spec 300), h5 550 small caps (spec 600, no small
  caps) and h6 550 (table 400, article 600). `scripts/validate-build.ts`
  pins the 550/small-caps values deliberately for prose and OS, so changing
  them needs an owner decision, not a drive-by.
- OS has no DS-specs type table; it mirrors Editorial's conventions.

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
