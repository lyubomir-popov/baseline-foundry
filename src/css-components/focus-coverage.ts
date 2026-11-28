import { focusReplacesStrokeCss } from "./stroke-paint.js";

/**
 * SP-17 coverage: a focused element's whole ring stays visible. Its own
 * current or selected mark steps aside while it is focused; marks that are
 * not selection (the switch knob, the Canonical tag) sit under a ring painted
 * on the owner's last-child overlay (FR-063h); a container rule the focused
 * descendant meets is silenced while it is focused.
 */
export function focusCoverageCss(): string {
  const containers: Array<[string, string]> = [
    [":where(.bf-theme) :where(.bf-tabs-list)", ":has(.bf-tabs-link:focus-visible)"],
    [":where(.bf-theme) :where(.bf-contextual-menu-dropdown)", ":has(.bf-contextual-menu-link:focus-visible)"],
    [":where(.bf-theme) :where(.bf-contextual-menu-group) + :where(.bf-contextual-menu-group)", ":has(.bf-contextual-menu-link:focus-visible)"],
    [":where(.bf-theme) :where(.bf-modal-footer)", ":has(:focus-visible)"],
    [":where(.bf-theme) :where(.bf-code-snippet.is-bordered)", ":has(.bf-code-snippet-block:focus-visible, .bf-code-snippet-dropdown:focus-visible)"],
    [":where(.bf-theme) :where(.bf-code-snippet-header)", ":has(.bf-code-snippet-dropdown:focus-visible)"],
    [":where(.bf-theme) :where(.bf-code-snippet-header.is-stacked) :where(.bf-code-snippet-dropdowns)", ":has(.bf-code-snippet-dropdown:focus-visible)"],
    [":where(.bf-theme) :where(.bf-notification:not(.is-borderless))", ":has(.bf-notification-close:focus-visible)"],
    [":where(.bf-theme) :where(.bf-aside)", ":has(> .bf-application-aside-resize-handle:focus-visible, .bf-side-navigation-link:focus-visible, .bf-side-navigation-accordion-button:focus-visible)"],
    [":where(.bf-theme) :where(.bf-navigation-drawer)", ":has(.bf-side-navigation-link:focus-visible)"]
  ];

  return `/* SP-17: current and selected marks give way to the focus ring. Forced
   colors keep the current bar as the only visual state cue, moved inside the
   ring band instead. */
@media (forced-colors: none) {
  :where(.bf-theme) :where(.bf-side-navigation-link:is(.is-active, [aria-current='page'], [aria-current='true']):focus-visible)::after,
  :where(.bf-theme) :where(.bf-top-navigation-item:is(.is-selected, .is-dropdown-toggle.is-active)) > :where(.bf-top-navigation-link:focus-visible)::before,
  :where(.bf-theme) :where(.bf-top-navigation-link[aria-current='page']:focus-visible)::before,
  :where(.bf-theme) :where(.bf-in-page-navigation-link:is(.is-active, [aria-current]):focus-visible)::before {
    visibility: hidden;
  }
}

@media (forced-colors: active) {
  :where(.bf-theme) :where(.bf-side-navigation-link:is(.is-active, [aria-current='page'], [aria-current='true']):focus-visible)::after,
  :where(.bf-theme) :where(.bf-top-navigation-item:is(.is-selected, .is-dropdown-toggle.is-active)) > :where(.bf-top-navigation-link:focus-visible)::before,
  :where(.bf-theme) :where(.bf-top-navigation-link[aria-current='page']:focus-visible)::before,
  :where(.bf-theme) :where(.bf-in-page-navigation-link:is(.is-active, [aria-current]):focus-visible)::before {
    block-size: auto;
    inset-block: 0.125rem;
    inset-inline-start: 0.125rem;
  }
}

@media (forced-colors: active) and (min-width: 64.75rem) {
  :where(.bf-theme) :where(.bf-top-navigation-item:is(.is-selected, .is-dropdown-toggle.is-active)) > :where(.bf-top-navigation-link:focus-visible)::before,
  :where(.bf-theme) :where(.bf-top-navigation-link[aria-current='page']:focus-visible)::before {
    block-size: var(--bf-bar-thickness);
    inline-size: auto;
    inset-block: auto 0.125rem;
    inset-inline: 0.125rem;
  }
}

:where(.bf-theme) :where(.bf-accordion-group:has(> .bf-accordion-heading .bf-accordion-tab:focus-visible))::after,
:where(.bf-theme) :where(.bf-in-page-navigation-list:has(> .bf-in-page-navigation-item > .bf-in-page-navigation-link:focus-visible))::after,
:where(.bf-theme) :where(.bf-application-aside-resize-handle:focus-visible)::after {
  visibility: hidden;
}

/* A positioned divider spanning a focused card stops at the ring band. */
:where(.bf-theme) :where(a.bf-linked-logo-section-card:focus-visible) :where(.bf-linked-logo-section-card-rule)::after {
  inset-inline: 0.125rem;
}

/* FR-063h: a focused In-page link paints above the list rail its ring meets. */
:where(.bf-theme) :where(.bf-in-page-navigation-link):focus-visible {
  z-index: 1;
}

/* FR-063h: the collapsed filter section's bottom stroke (its ::after) starts
   a sub-pixel below the last chip row and lands on the ring's outer device
   row. A focused chip paints above it. */
:where(.bf-theme) :where(.bf-filter-panel-section-chips > .bf-chip):focus-visible {
  z-index: 1;
}

/* A trailing status Chip is positioned, so it paints over the row's own
   outline. The ring is an overlay that paints above the row's content. */
:where(.bf-theme) :where(.bf-side-navigation-link:focus-visible) {
  outline: none;
}

:where(.bf-theme) :where(.bf-side-navigation-link:focus-visible)::before {
  content: "";
  inset: 0;
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
  pointer-events: none;
  position: absolute;
  z-index: 1;
}

@media (forced-colors: active) {
  :where(.bf-theme) :where(.bf-side-navigation-link:focus-visible)::before {
    outline-color: Highlight;
  }
}

/* A focused trigger paints above its own popup (Tooltip message z-index 12,
   Search and Filter panel z-index 20), so the popup's elevation shadow
   cannot dim its ring. */
:where(.bf-theme) :where(.bf-tooltip) > :where(:focus-visible) {
  position: relative;
  z-index: 13;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-container:has(:focus-visible)) {
  z-index: 21;
}

/* The search action's divider stops short of the group ring's band while the
   entry is focused, so it cannot show through the band's antialiased edge. */
:where(.bf-theme) :where(.bf-search-box:has(:is(input, select, textarea):focus-visible)) :where(.bf-search-box-button)::after {
  inset-block: 0.1875rem;
}

/* The knob and the Canonical tag stay; the ring paints above them. */
:where(.bf-theme) :where(.bf-switch-slider)::after {
  border-radius: inherit;
  box-sizing: border-box;
  content: "";
  inset: 0;
  pointer-events: none;
  position: absolute;
}

:where(.bf-theme) :where(.bf-top-navigation-logo) :where(.bf-top-navigation-link)::after {
  border-radius: inherit;
  box-sizing: border-box;
  content: "";
  inset: 0;
  pointer-events: none;
  position: absolute;
}

:where(.bf-theme) :where(.bf-switch-input:focus-visible + .bf-switch-slider),
:where(.bf-theme) :where(.bf-top-navigation-logo) :where(.bf-top-navigation-link:focus-visible) {
  outline: none;
}

:where(.bf-theme) :where(.bf-switch-input:focus-visible + .bf-switch-slider)::after,
:where(.bf-theme) :where(.bf-top-navigation-logo) :where(.bf-top-navigation-link:focus-visible)::after {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

/* Link-style buttons have no inline padding, and the compact password
   reveal lets a descender reach the band: an outline paints above the
   content where the inset slot cannot. */
@media (forced-colors: none) {
  :where(.bf-theme) :where(.bf-button:is(.is-link, .bf-password-reveal)):focus-visible {
    --bf-overlay-focus-layer: 0 0 0 0 transparent;
    outline: 0.125rem solid var(--bf-color-focus);
    outline-offset: -0.125rem;
  }
}

/* A focused scroll region's ring meets every row rule it scrolls. */
:where(.bf-theme) :is(.bf-table-scroll, .bf-card-scroll):focus-visible :where(th, td) {
  --bf-table-cell-stroke-color: transparent;
}

@media (forced-colors: active) {
  :where(.bf-theme) :is(.bf-table-scroll, .bf-card-scroll):focus-visible :where(th, td) {
    outline: none;
  }

  :where(.bf-theme) :is(.bf-table-scroll, .bf-card-scroll):focus-visible :where(th, td)::after {
    border-width: 0;
  }
}

${containers.map(([owner, state]) => focusReplacesStrokeCss(owner, state, "none")).join("\n\n")}
`;
}
