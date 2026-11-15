# Component spacing architecture

Status: implemented BF contract; coverage and remaining work are qualified below.

Baseline Foundry has four product tiers—Editorial, Documentation, App, and
OS—three component inline insets, and two block-density modes. These are
different axes and must not share terminology.

## Decision

The four product tiers supply typography, baseline, border, visual-size,
surface, and inset facts. Component CSS derives geometry from those facts once.
Tier CSS does not restyle leaf components or repair earlier component rules.

The three component inline insets are:

| Inset | Public variable | Editorial | Documentation | App | OS |
|---|---|---:|---:|---:|---:|
| Field | `--bf-component-inline-inset-field` | `0.5rem` | `0.5rem` | `0.5rem` | `0.25rem` |
| Action | `--bf-component-inline-inset-action` | `1rem` | `0.75rem` | `0.75rem` | `0.5rem` |
| Continuation | `--bf-component-inline-inset-continuation` | `2rem` | `1.875rem` | `1.875rem` | `1.25rem` |

Every tier authors `inlineUnitRem: 0.25` plus whole counts in
`inlineInsetFieldUnits` and `inlineInsetActionUnits`. The continuation inset is
derived from the field inset, body-sized icon slot, and mark gap. Generated
token JSON exposes all three insets.

Page margins, grid gutters, structural navigation placement, and surface padding
are not component insets. A border, icon, or mark may be compensated inside a
component, but author-visible text must resolve its first glyph to one of the
three insets. Content with no meaningful text advance may instead use the
reviewed block-derived minimum described below.

## Product-tier inputs

| Fact | Editorial | Documentation | App | OS |
|---|---:|---:|---:|---:|
| Baseline | `0.5rem` | `0.25rem` | `0.25rem` | `0.25rem` |
| Body font | `1rem` | `0.875rem` | `0.875rem` | `0.75rem` |
| Body line | `1.5rem` | `1.25rem` | `1.25rem` | `1rem` |
| Border | `0.0625rem` | `0.0625rem` | `0.0625rem` | `0.0625rem` |
| Control visual | `1rem` | `0.875rem` | `0.875rem` | `0.75rem` |
| Field gap | `0.5rem` | `0.25rem` | `0.25rem` | `0.25rem` |
| Group gap | `1.5rem` | `1.25rem` | `1.25rem` | `1.5rem` |
| Pattern/section gap | `4.5rem` | `2.5rem` | `2.5rem` | `3rem` |
| Structural panel inline padding | `1rem` | `0.75rem` | `0.75rem` | `0.5rem` |
| Structural panel block padding | `1rem` | `0.75rem` | `0.75rem` | `0.5rem` |

All authored lengths are scalable `rem` values. Runtime pixel measurements
exist only in browser assertions because layout engines report computed
geometry in CSS pixels.

Horizontal component facts are independent of the vertical baseline. Each
built-in tier uses a `0.25rem` inline unit; surface padding, the three insets,
and mark/icon gaps are whole counts of it. `--bf-leading-mark-gap` is the
single icon/mark-to-label gap owner at `0.5rem`, `0.5rem`, `0.5rem`, and
`0.25rem`. `--bf-space-*` remains the vertical rhythm scale and is not used by
explicit inline padding, inline margins, inline offsets, or column gaps.

## Regular block contract

Every body-sized single-line interface uses the same metric-derived ledger:

```text
line            = body line
padding         = control-block inset + body start nudge
painted block   = line + 2 × padding
compensation    = distance from painted block to the next baseline multiple
occupied block  = painted block + compensation
content start   = padding
visual offset   = content start + (line - visual size) / 2
```

The corresponding variables are:

- `--bf-interface-row-line-height`
- `--bf-interface-row-padding-block`
- `--bf-interface-row-painted-block-size`
- `--bf-interface-row-compensation-block-end`
- `--bf-interface-row-occupied-block-size`
- `--bf-interface-row-content-offset-block-start`
- `--bf-interface-row-visual-offset`

Standalone controls carry compensation in their block-end margin. Strokes are
paint and never enter this ledger. Marginless hosts use the same occupied target but absorb the
compensation inside the box through `--bf-in-box-row-padding-block-start` and
`--bf-in-box-row-padding-block-end`.

There is no independent compact control scale and no authored target height.

Unboxed text is intentionally not expanded to that interface height. Paragraph
copy, links, labels, help, list text, and breadcrumbs have no component-owned
paint or target area; their box contains only the measured font start nudge,
line box, and trailing baseline compensation. A container, not the text role,
owns any semantic separation around it.

Nonzero block-end margins are governed. Text roles use their generated metric
compensation, interface rows use
`--bf-interface-row-compensation-block-end`, and the linked-logo mark uses a
container-query residual that closes its exact 16:9 height on the baseline
grid. Other named block-end cases include native dialog centering,
visually-hidden ArticlePagination copy, equal-height divider centering, the
two zero-height rule constructions whose margin includes their painted
thickness, and invariant indicators' symmetric half-leading removal. Build validation rejects every other nonzero block-end margin.

Relational inline space also belongs to gaps and padding. Nested lists and
Table of Contents branches use logical padding; InlineList, Chip badge and Chip
dismiss relationships use their parent column gap; marker and separator paint
uses logical padding. The remaining nonzero inline margins form a closed,
build-validated exception ledger: automatic structural alignment/centring,
native file-button separation, flow-neutral pointer-target extension, and the
table leading-icon optical pull into its reserved cell slot. None supplies
ordinary sibling spacing.

## Density and invariant indicators

Cell context selection is separate from control construction. Within BF scope,
native `td`/`th` and ARIA `cell`, `gridcell`, `rowheader`, and `columnheader`
select the private `--_bf-cell-control-block-current` channel from the product's
dense member. No control consumes this channel. Product roots reset it to their
default member; neutral wrappers preserve it and a new cell selects again.
The isolated default/provider cascade layers make selection win when a product
root is itself a cell, regardless of stylesheet order. This does not extend
the existing table member enrollment or change any padding, alignment or fit.

The versioned policy in `src/component-density-policy.ts` enrolls descendants
by their DOM placement through neutral wrappers. Every `.bf-table td` and
`.bf-table th` provides context in all four tiers. Current subscribers are
Chips, boxed buttons, and the implemented native entry and textarea family.
Density binds `spacing.inset.control.block` to the generated dense member:
`0.25rem` for Editorial, Documentation, and App; `0rem` for OS. Provider scopes
stop at a nested cell or `.bf-theme` product root. Product roots belong at page
or section boundaries, not inside a component as a Reset mechanism.

A dense Chip uses the body line with the dense inset on both block edges and
no compensation margin. Its host absorbs those edges while preserving the
label baseline and ordinary single-line occupancy. Standalone Chips retain
the regular occupied seat. The legacy `is-nested` class is not an opt-in or
opt-out for automatic enrollment; its remaining Chip compatibility path is
limited to table cells.

Static `span.bf-chip` members also enroll in SideNavigation link or inert-text
trailing status slots. Chips never join Tab actions; Tabs support static Badge
indicators with invariant smaller type, a shared baseline, and no host growth.
The supported static Chip placement
excludes button-role or dismissible Chips. Host padding transfers the Chip's
dense inset without growing the plain row, and selected/focus paint stays
layout-neutral. Compound Search/Color seats, wider segmented/pagination
coverage, interactive navigation APIs, SideTab, and broader navigation
coverage remain separate work. The current selectors do not establish complete
coverage for those families.

Badge and StatusLabel never subscribe to density. Their built-in private type
is `0.75rem/1rem` in Editorial, Documentation, and App, and `0.625rem/1rem` in
OS, at every nesting level. Native baseline alignment and symmetric
half-leading removal keep the smaller indicator inside the host body line
without increasing occupancy. Badge paint keeps positive clearance from every
painted Chip edge. `is-nested` does not change indicator typography or seats.

The older explicit nested-control compatibility construction remains distinct
from automatic density:

One zero-layout-border ledger covers nested surfaces and controls:
`--bf-nested-row-line-height`, `--bf-nested-row-padding-block`,
`--bf-nested-row-painted-block-size`, and
`--bf-nested-row-visual-offset`. The nested line is body line minus one active
baseline. It fits within the host body line and contributes no external block
margin. Build validation rejects a tier when that designed line cannot contain
its body font or control visual.

The legacy modifier positively allowlists text, number, search, password,
email, URL, telephone, and select fields. It is unavailable to date/time,
textarea, file, color, range, link-button, and multiline content. An
unsupported input cannot acquire that legacy geometry merely by adding the
class. This restriction does not exclude textarea from its separate automatic
table-density binding.

Replaced text fields use a named paint owner around the native element. Keep
the ID, name, value, validation attributes, and interaction on the native
control:

```html
<div class="bf-control">
  <span class="bf-field-boundary">
    <input class="bf-input" type="text">
  </span>
</div>
```

The boundary owns the block-end compensation, one-sided paint overlay, and
focus relay. The native element retains its stepper, select opening, textarea
resize handle, or picker and has no layout border. Search compositions use
their existing search-box owner, while `bf-color-control` remains the colour
picker's metric and paint owner. The file selector button and range parts are
named browser-part adaptations inside those outer contracts.

## Component classification

| Component family | Inline inset | Block contract | Border/host rule |
|---|---|---|---|
| Text, number, select, search, password, email, URL, telephone | Field | Regular; paint-owner nested when explicitly hosted | `bf-field-boundary` owns the one-sided overlay; select reserves the tier icon plus mark gap and field edge inset, while number keeps its native stepper |
| Table header/body cell | Field | Regular in-box | Cell paints its separator on an out-of-flow overlay; stroke width never changes row geometry |
| StatusLabel | Field | Invariant smaller indicator | Private type and baseline-aligned seat stay the same at every level; no density subscription |
| Labelled button, segmented action, labelled previous/next pagination, file-selector button | Action | Regular; paint-owner nested for real buttons | Layout padding never subtracts stroke width; the file selector remains an explicit native-part paint owner |
| Chip | Action | Regular; automatic table density and supported static navigation placements | The host absorbs dense control-block edges while preserving its label baseline and occupancy. Standalone Chips retain their regular seat. Inset paint keeps the border out of layout. One-character Chips remain stadiums; use Badge for a circular counter. |
| Badge | Indicator-owned minimum | Invariant smaller indicator | Baseline-aligned type and paint fit within the host line; no density subscription or nested repointing |
| Icon-only button, bare numbered pagination | Block-derived minimum | Each member's own painted block; supported table button density is anatomy-bound | `--bf-square-block-size` follows the member contract rather than occupied compensation. Button and pagination retain their existing radius; Chip and Badge may own pill/circle radius. |
| Tab | Action | Regular in-box at block end | Active rule is paint and does not add height |
| Checkbox, radio, prose/list marks, validation | Continuation copy | Regular; framed nested for selection controls | Mark position is calculated backward from the continuation copy inset |
| Accordion, list tree, side-navigation copy, table of contents, notification | Continuation | Regular | Icon canvas and gap do not create another inset; TOC nesting adds only structural depth after the root inset |
| Reduced top navigation | Action | Regular in-box | Each command absorbs the complete occupied-row compensation; dropdown placement derives from that occupied row |
| Panel component content and tagged primary-navigation brand | Continuation | Region-owned | Panel exposes a local content-padding property; the tagged brand and navigation copy share the same start |
| Switch | Reviewed exception | Regular | Its wider track prevents reuse of the common mark canvas |
| Fieldset, modal regions, drawer chrome | Structural surface padding | Region-owned | Uses `--bf-panel-padding-inline`, not a component inset |
| Page, grid, navigation nesting | Structural layout | Layout-owned | Never folded into component padding |

The continuation-fit build guard uses the tier body-sized disclosure canvas
plus the active Canonical mark gap. Docs and OS sit exactly on that boundary,
so a tighter continuation value fails before CSS generation instead of
silently reaching a placement clamp.
Notifications retain the tier leading-mark size and Canonical gap. Their 3px
accent is non-consuming paint; if that paint would oversubscribe the rail, only
the paint protrudes by the exact shortfall so it cannot overlap the icon.

## Card overflow ownership

Card roots now use `overflow: visible`. This is an explicit change from the
former root scrollport: it lets Card-owned menus and other overlays cross the
surface edge. The paint overlay does not cause that escape by itself; removing
the root clip is what makes the popup visible and interactive.

Wrap intrinsically wide Card content in `bf-card-scroll`. That inner BF owner
provides horizontal scrolling. Tables, code snippets, and preformatted content
reuse the existing `bf-table-scroll` 48rem content-floor convention; this is an
intrinsic-content threshold rather than a spacing role. Keep popups as siblings
of the scroll owner so content remains scrollable while overlays remain
unclipped:

```html
<article class="bf-card">
  <div class="bf-card-content">
    <div class="bf-card-scroll" role="region" tabindex="0" aria-label="Wide Card content">
      <table class="bf-table">...</table>
    </div>
  </div>
  <div class="bf-contextual-menu">...</div>
</article>
```

## Reviewed compositions

Side-navigation lists preserve the same natural link paint and trailing
compensation as controls, but their grid tracks use the shared interface-row
token. The link is start-aligned inside each track so rasterised rem borders
do not stretch its text or paint; the track absorbs any subpixel remainder.
This keeps item-to-item baselines on one phase under browser zoom without
inventing a navigation-only height.

The replaced native color input composes through `bf-color-control`. Because a
color input has no body-text line box, the wrapper contributes an invisible
metric strut using the shared line and symmetric padding; the wrapper owns the
out-of-flow rule and trailing compensation while the native input stretches
into that row. Composite
sliders use their paired numeric field as the occupied-row owner and stretch
the range track within it. These are explicit component compositions, not
audit-page height patches.

Canonical tagged navigation exposes one derived brand line centre: tag block
size minus the fixed mark-bottom offset and half the mark. Twice that centre is
the 3rem brand/header block. Brand titles and adjacent breadcrumbs align to the
same line without optical transforms; the fixed 2.375rem-by-1.375rem tag and
1rem mark geometry remain independent of the header's inline extension.

Side navigation is a panel-level composition. It owns the page-margin token on
both edges, then derives one label keyline from the start gutter, the tier body
icon size and the tier mark gap. Rows without icons reserve the same lane;
nested rows do not add depth. Title rows, group headings and the outer edge of a
real ContextSwitcher select all use that keyline, while the select retains the
field inset inside its box. The fixed Canonical tagged-brand anatomy is a
separate named mark and does not redefine the row icon slot.

Grouped side navigation keeps three explicit block-spacing owners. The outer
`bf-side-navigation-groups` container uses the governed group gap;
`bf-side-navigation-group` uses the governed item gap from its header to its
list; and `bf-side-navigation-group-header` keeps a real compensated `hr` and
its H6-styled heading tight. The header's logical padding starts the rule and
heading on the label keyline and ends them at
the opposing page-margin gutter. A single-line heading's minimum plus its
metric compensation closes on the active baseline grid; longer headings may
still wrap and grow.

The mobile documentation drawer exposes two owned anatomy slots:
`bf-side-navigation-drawer-chrome` groups the optional brand and sticky toggle,
and `bf-side-navigation-drawer-body` contains the navigation content. The
drawer owns the governed group gap between those slots. At the persistent desktop
breakpoint the toggle disappears and the drawer returns to ordinary block flow,
so no child relationship margin survives.

The selected row keeps its background across the full panel and paints a 3px
indicator in the start gutter without changing row geometry. Forced-colors
mode replaces the filled indicator with an out-of-flow one-sided system-color
border.

Plain and middot inline lists share one fixed `0.5rem` inline-composition space.
Inline lists use a wrapping flex row so HTML source whitespace cannot become a
third, font-dependent spacing owner. The parent owns the inter-item column gap,
items keep zero inline margins, and the middot uses logical start padding before
its painted separator. The dot padding and the row gap mirror one another, while
`align-items: baseline` preserves mixed-height text alignment. The half-rem
value is a provisional component-local horizontal fact recorded for
replacement by Spec 020's canonical spacing vocabulary.
Logical padding and gaps preserve the same contract in RTL.

## Ownership and cascade

`src/css-component-contracts.ts` is the single owner of component input
emission and the derived regular, in-box, nested, and leading-mark ledgers.
Individual component modules consume those outputs. Component-specific aliases
remain only where the component has a real extra responsibility, such as a
table separator or slider track.

The cascade order is:

1. a product-tier scope supplies input facts;
2. the shared contract derives geometry;
3. a component consumes the contract;
4. a state modifier changes state, not product-tier metrics.

App-specific CSS owns application chrome only. It does not copy body
typography onto leaf components and contains no restorative nested selectors.
Direct tier bundles and class-scoped tier surfaces therefore use the same
formulas.

## Authoring rule

For a new component:

1. choose Field, Action, or Continuation for every author-visible first glyph;
2. use block-derived inline geometry only for reviewed content with no
   meaningful text advance, and map the member's own painted block rather than
   a shared occupied-block ledger;
3. classify its block behavior as regular, regular in-box, an existing
   invariant indicator, or a supported density placement; keep legacy explicit
   nesting separate;
4. account for every painted border exactly once;
5. keep structural layout offsets outside the component inset;
6. add a computed browser assertion if the component introduces a new host or
   border composition.

A new shared inset, density scale, target height, or tier-owned leaf override
requires an architecture decision. Numeric resemblance is not sufficient.

Inline `.bf-icon` paint aligns to the font's cap-height centre, not the line-box
bottom. `--bf-inline-icon-baseline-shift` derives the default placement from
`1cap`, the default icon size, and half the scalable border as an optical lift;
size modifiers add the difference between their active size and that default.
The icon keeps zero layout margin and applies that optical adjustment through
`vertical-align`, so raster placement does not change the compact body line or
reserve hidden block space. Sortable-table chevrons reuse the same default size
and baseline shift. Flex, grid, and positioned component owners retain their
own cross-axis placement without a layout trim to neutralize. Absolutely
positioned leading marks keep their separate `--bf-leading-icon-offset` row
contract.

Icon-only buttons extend their pointer target, not their paint, to at least
24-by-24 CSS pixels with an out-of-flow pseudo-element. The `24px` value is the
normative unit used by WCAG 2.2 success criterion 2.5.8, not a design-system
spacing token. It does not change the control's block size, occupied geometry,
or token-derived painted square.

Standard component icons and their slots follow `--bf-icon-size-default`:
16px Editorial, 14px Documentation/App, and 12px OS at the default root. The
fixed 16px Canonical tagged-brand mark is the named exception. Chip dismiss
uses the tier icon slot and a separate out-of-flow 24px target, so the compact
slot does not weaken pointer access or enlarge the Chip row.

An out-of-flow target still needs layout clearance. Each supported icon-only
button derives its own per-edge overflow from the same normative minimum and
reserves that space with `margin-inline`. The allowance therefore travels with
the target through `.bf-actions`, `.bf-cluster`, and other non-clipping
compositions without itself mutating a container gap token, and no container
infers geometry through `:has()`; the separate wrapping floor below can still
win in computed layout.

The built-in wrapping primitives, `.bf-actions` and `.bf-cluster`,
automatically apply a baseline-rounded `row-gap` floor. This prevents adjacent
target extensions from touching or overlapping without moving child paint or
changing a single-row footprint. It is unconditional behavior of containers
that already declare wrapping, not a consumer-selectable modifier and not
geometry inferred through `:has()`. Supporting engines round the exact
shortfall up to the active baseline; the conservative fallback uses one
baseline. Because the rule is deliberately descendant-agnostic, the floor can
exceed the authored gap in a wrapped container with no icon target; the current
demo impact is two multi-row OS form-atlas clusters whose row gap rises from
8px to 12px.

`.bf-actions.is-nowrap` declares its own horizontal scrollport. When it contains
a direct icon-only target, the scrollport owns symmetric, baseline-rounded
`padding-block` clearance; the target's existing `margin-inline` supplies the
logical-edge scroll extent, while its ordinary block-end compensation remains
part of the row ledger. Text-only nowrap strips receive no padding, retain their
leading keyline, and keep their original block size. Supporting engines resolve
the per-edge block allowance to zero in Editorial and one complete baseline in
Documentation, App, and OS; the fallback uses one safe baseline in every tier.
Exact rounding is deliberately uncapped for custom configurations. No public
wrap or scrollport opt-in class is exposed. `.bf-cluster.is-nowrap` is neither
a clipping scrollport nor covered by the owner-padding rule; any future clipping
owner outside `.bf-actions.is-nowrap` must provide and verify its own block
containment.

## Removed contracts

The migration intentionally removes the former padding/box aliases and the two
nested sub-scales:

```text
--bf-control-block-padding
--bf-control-block-padding-compact
--bf-control-box-size
--bf-control-box-size-compact
--bf-control-inline-padding
--bf-input-block-padding
--bf-button-block-padding
--bf-single-line-row-*
--bf-nested-auxiliary-*
--bf-nested-control-*
```

Build validation asserts that these names do not reappear in generated CSS.

## Verification

Required evidence covers all four product tiers, light and dark themes, direct
and class-scoped bundles, wide and constrained viewports, root-font scaling,
and non-100% browser zoom. The browser checks compare:

- first-glyph starts for Field, Action, and Continuation members;
- painted, compensated, and occupied regular rows;
- in-box table/menu rows with separators counted once;
- nested children against their host body line;
- number/select trailing artwork and truncation; and
- tagged brand, navigation, panel, disclosure, mark, and notification starts;
- rejected nested input and link-button cases; and
- circles, stadium overflow, square icon actions, and bare numbered pagination
  against each member's painted block; and
- a non-100% Chromium page-scale context in addition to root-font scaling.

The horizontal and vertical spacing demos are inspection surfaces. Their local
CSS may reveal guides, overflow, and measured ends, but may not alter component
geometry.

The correction matrix exercises the nested `@scope` density contracts in
Chromium. A focused Firefox 155 audit also covers the real Chip page at 1100px
and 390px in all four After tiers. It checks direct and neutral-wrapper provider
enrolment, nested product boundaries, and an explicitly restarted Site scope.
That focused audit does not imply full Firefox coverage for every component or
interaction.
