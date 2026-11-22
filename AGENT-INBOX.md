# Agent inbox — BF spacing worker

Date: 2026-11-22

## Authority and current dispatch

BF implements assigned spacing briefs on real BF components. The DS-specs
coordinator owns requirements, briefs, reviews, decisions and sign-offs in
`H:/WSL_dev_projects/canonical-spacing-spec` (canonical/DS-specs).
Read only the BF worker prompt in
`specs/024-semantic-spacing-token-schema/buckets/README.md` there and the
assigned brief. Write only in BF; relay findings through the owner in the
prompt's three-line format. Do not update the coordinator's files.

Prior dispatch (2026-11-19): finish brief 21 and consolidate it with the field-label fix
on local `main`, on owner direction (2026-11-19); do not push. Brief 21
implementation `2c12e0d` remains untouched and is merged with `--no-ff` at
`ca5c34d`. It changes only Editorial h2/h5/h6 weights and validator expectations;
h5 caps/tracking, sizes, line heights, spacing and Docs/App/OS stay unchanged.
Field candidate `b7c5e36` plus correction `c3e0bfb` is merged with `--no-ff` at
`f248d22`: SP-6 field items abut in every tier, including range field rows;
range columns and markup stay unchanged. Both fix branches are retained. The
clean merged `fix-field-label-gap` worktree is removed; all other worktrees
are preserved. Final main gates and browser review pass, as recorded below.

2026-11-22 supersedes the 2026-11-19 hold on brief 18. Local merge `f61bb23`
joins `80da997` and corrected candidate `547a967` from
`feat/028-cell-provider-context`. Original candidate `bc23796` was based on
`d04e5ec`. The review's field CSS and Documentation heading-note corrections
are recorded below. Owner visual sign-off and the Compound Search dispatch
remain separate.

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

Brief 18 selects the private `--_bf-cell-control-block-current` channel in
native and ARIA cells. Selection resets at product roots, passes through
neutral wrappers, and matches a product root that is itself a cell. The
same-element selector has zero specificity after the independent Astra
review correction at `547a967`. The existing density channel still governs
geometry and controls have no consumer of the new private channel.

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

## Type-scale divergence (2026-11-19)

Reference: the owner's Figma "Type scale documentation" components
(`PHCi0CW7wS0iGBhzajGCdq`, node `7466:4101`). They follow the spec's weight
rules (pairs 200 apart; emphasis +200). The DS-specs type-scale table,
typography article and published tokens disagree with Figma in places; the
coordinator owns reconciling them.

- Fixed in BF: Documentation h5 500 roman and h6 300, no small caps. App h5
  is 600 small caps and h6 is 600 roman. The `+200` emphasis values in
  `3d67ddc` describe the Figma rule. BF relies on browser default heading
  emphasis, which the 2026-11-22 review measured at 400 for strong text in
  Documentation h6. An explicit emphasis rule is a separate decision.
- Brief 21, owner-authorized on 2026-11-19: `fix/type-scale-figma`, base
  `3d67ddcd2a29e393c4a260051639b652cfa902fa`, changes Editorial h2 to 300 and
  h5/h6 to 600, preserving h5 small caps/tracking and all sizes and line heights.
  The prose/Editorial validator expectations now match. Docs/App are unchanged.
- OS has no Figma table and is explicitly unchanged by brief 21: h2 remains
  200 and h5/h6 remain 550, including their existing validators. Mirroring
  Editorial weights later would require h2 300 and h5/h6 600, on owner direction.
- Browser review passes 32 typography specimen states (four tiers, direct/shared,
  390/1440px, light/dark), with 224 primary role observations plus 32 visual-h5
  parity checks; Ubuntu Sans loaded, no page overflow or runtime errors.
- Brief 21 gates were rerun from untouched `2c12e0d` after the reported
  22:45–22:55 root-checkout interference, with a fresh generated `dist/`.
  They pass with npm 11.19.0: types, full `npm test` (19,070 static
  checks and full baseline/behavior suites), and `qa:components` (86 captures,
  332 baseline reports). Browser evidence is Chromium only. No independent
  reviewer verdict or owner visual acceptance is claimed. Local merges are
  owner-authorized and recorded above; no push.

## Field-label consolidation (2026-11-19)

SP-6 (spacing draft §2.1) requires labels and what they label, and items inside
a field, to abut in all four tiers. Candidate `b7c5e36` excluded range fields;
`c3e0bfb` removes that exception for vertical rows while preserving their
two-column layout and inline gap. No markup changed.

The 2026-11-22 cleanup moved `row-gap: 0` into the base `.bf-field` rule,
retired the obsolete `is-tight` help modifier in live examples, and kept
each field variant's column gap. The static validator now checks the base
rule. Chromium matched all 512 previously verified field gaps and occupied
label seams across controls, range and bucket 01.

Merged-main browser review passes 96 states across `demo/controls.html`,
bucket 01 and the range specimen: all four tiers, direct/shared bundles,
390/1440px and light/dark; 512 field observations. Field rows have zero gaps,
labels abut occupied controls, and bucket root-size paragraph/label seats
match Button baseline and occupied height (within 0.05px). Ubuntu Sans loads;
no document overflow or runtime errors. Evidence is Chromium only and lives
under `tmp/brief21-integration/`; owner visual acceptance remains separate.

Final integrated source at main `f248d22` passes pinned npm 11.19.0
`check:types`, full `npm test` (19,070 static checks; 332 component baseline
reports / 5,450 checks; full behavior suite) and `qa:components` (86 captures;
332 baseline reports / 5,450 checks), with zero failures. Brief 21's fresh
pre-merge gates also pass. Only this handover receipt changes after the final
gates; source and generated output remain the tested integration. No push.

## Validation and hand-back

On 2026-11-22, `f61bb23` passed the focused cell proof against a fresh
capture of pre-merge `80da997` CSS. Chromium passed 192 configurations,
4,800 selection observations, 1,536 mutations, two sets of 4,800 geometry
comparisons, two removal negatives and five stylesheet comparisons. The
final field cleanup passed `check:types`, full `npm test` and `qa:components`
with npm 11.19.0. Results: 19,135 static checks, 332 baseline reports with
5,450 checks, full browser behavior, and 86 screenshot captures. The
targeted review passed 96 field and 16 cell specimen states. All eight
emitted sheets carry the corrected cell selector and one base field row-gap
rule. Logs and captures are in `tmp/cell-main-integration/`.

The review measured 55 of 89 Docs/App demos growing by 8–96px under the
adopted root-size text seat. Component-by-component owner visual sign-off
remains open. Compound Search awaits a separate dispatch.

Use the pinned npm workflow. Consolidation requires `npm run check:types` and
`npm test`. Component work also requires affected browser review and the
repository's `npm run qa:components` closeout gate. Report actual failures and
unrun checks. The latest integration receipt is above.

One logical implementation commit and one bucket page per brief. No demo
chrome/composite-page work, provenance re-pins, manifests or audit ceremony.
No push, publication or additional merge without owner direction. Spec 025
landing and parked 020b/026 work remain outside this dispatch; their branches
are preserved even when their historical worktrees are removed.
