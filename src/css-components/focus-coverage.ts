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
    [":where(.bf-theme) :where(.bf-aside)", ":has(> .bf-application-aside-resize-handle:focus-visible)"],
    [":where(.bf-theme) :where(.bf-navigation-drawer)", ":has(.bf-side-navigation-link:focus-visible)"]
  ];

  return `/* SP-17: current and selected marks give way to the focus ring. */
:where(.bf-theme) :where(.bf-side-navigation-link:is(.is-active, [aria-current='page'], [aria-current='true']):focus-visible)::after,
:where(.bf-theme) :where(.bf-top-navigation-item:is(.is-selected, .is-dropdown-toggle.is-active)) > :where(.bf-top-navigation-link:focus-visible)::before,
:where(.bf-theme) :where(.bf-top-navigation-link[aria-current='page']:focus-visible)::before,
:where(.bf-theme) :where(.bf-in-page-navigation-link:is(.is-active, [aria-current]):focus-visible)::before,
:where(.bf-theme) :where(.bf-accordion-group:has(> .bf-accordion-heading .bf-accordion-tab:focus-visible))::after,
:where(.bf-theme) :where(.bf-in-page-navigation-list:has(> .bf-in-page-navigation-item > .bf-in-page-navigation-link:focus-visible))::after,
:where(.bf-theme) :where(.bf-application-aside-resize-handle:focus-visible)::after {
  visibility: hidden;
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

/* Link-style buttons have no inline padding, so their text meets the edge:
   an outline paints above the text where the inset slot cannot. */
@media (forced-colors: none) {
  :where(.bf-theme) :where(.bf-button.is-link):focus-visible {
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
