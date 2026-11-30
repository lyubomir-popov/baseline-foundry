import { cellProviderContextPolicy, compoundSearchSeat, seatedEntryCss } from "../component-density-policy.js";
import { allSidedStrokeOverlayCss, blockEndStrokeOverlayCss, inlineStartStrokeOverlayCss } from "./stroke-paint.js";

type SearchBoxAndFilterCssOptions = {
  bodySelectedStartNudge: string;
  bodyTypeStyles: string;
  inputMarginBottom: string;
};

export function searchBoxAndFilterCss(options: SearchBoxAndFilterCssOptions): string {
  const {
    bodySelectedStartNudge,
    bodyTypeStyles,
    inputMarginBottom,
  } = options;
  const panelSelector = ":where(.bf-theme) :where(.bf-search-and-filter-panel)";
  const panelStroke = allSidedStrokeOverlayCss(panelSelector, { anchor: "existing" });
  const sectionStroke = blockEndStrokeOverlayCss(":where(.bf-theme) :where(.bf-filter-panel-section:not(:last-child))", { anchor: "relative", color: "var(--bf-color-border-low-contrast)" });
  const searchActionStroke = inlineStartStrokeOverlayCss(":where(.bf-theme) :where(.bf-search-box-button)", { anchor: "existing" });
  const cell = `:is(${cellProviderContextPolicy.providers.join(", ")})`;
  const cellSearch = `:where(:scope${cell}, :scope ${cell}) :where(${compoundSearchSeat.owner})`;

  return `${panelStroke.owner}
${sectionStroke.owner}
${searchActionStroke.owner}

:where(.bf-theme) :where(.bf-search-box) {
  --bf-search-box-action-inline-size: max(var(--bf-pointer-target-minimum), calc(var(--bf-icon-size-default) + (var(--bf-component-inline-inset-field) * 2)));
  --bf-search-box-trailing-inline-size: calc(var(--bf-search-box-action-inline-size) * 2);
  display: flex;
  inline-size: 100%;
  margin: 0 0 ${inputMarginBottom};
  max-inline-size: 100%;
  min-inline-size: 0;
  position: relative;
}

:where(.bf-theme) :where(.bf-search-box-input) {
  margin-bottom: 0;
  padding-inline-end: calc(var(--bf-search-box-trailing-inline-size) + var(--bf-component-inline-inset-field));
}

/* Where BF draws its own clear action, the browser's search controls never
   paint, in any state. A bare search field keeps the native clear. */
:where(.bf-theme) :where(:is(.bf-search-box, .bf-search-and-filter-search-container):has(.bf-search-box-reset, .bf-search-and-filter-clear) input[type='search'])::-webkit-search-cancel-button,
:where(.bf-theme) :where(:is(.bf-search-box, .bf-search-and-filter-search-container):has(.bf-search-box-reset, .bf-search-and-filter-clear) input[type='search'])::-webkit-search-decoration {
  appearance: none;
  display: none;
}

/* The cell supplies the baseline seat. The compound owns the field paint
   and removes its standalone end compensation while the actions fill it. */
@scope (:where(.bf-theme)) to (:where(.bf-theme)) {
  ${cellSearch} {
    margin-block-end: 0;
  }

  ${cellSearch} > :where(${compoundSearchSeat.entry}) {
${seatedEntryCss(cellProviderContextPolicy.currentMember).split("\n").map(declaration => `    ${declaration}`).join("\n")}
  }
}

:where(.bf-theme) :where(.bf-search-box-reset, .bf-search-box-button) {
  align-items: center;
  block-size: auto;
  display: inline-flex;
  inline-size: var(--bf-search-box-action-inline-size);
  inset-block: 0;
  justify-content: center;
  position: absolute;
}

:where(.bf-theme) :where(.bf-search-box-reset) {
  inset-inline-end: var(--bf-search-box-action-inline-size);
}

:where(.bf-theme) :where(.bf-search-box-button) {
  appearance: none;
  background: transparent;
  border: 0;
  box-shadow: none;
  color: var(--bf-color-text-default);
  cursor: pointer;
  inset-inline-end: 0;
  margin: 0;
  padding: 0;
  text-indent: -624.9375rem;
}

:where(.bf-theme) :where(.bf-search-box-button)::before {
  background-image: var(--bf-ui-icon-search);
  background-position: center;
  background-repeat: no-repeat;
  background-size: var(--bf-icon-size-default) var(--bf-icon-size-default);
  block-size: var(--bf-icon-size-default);
  content: "";
  inline-size: var(--bf-icon-size-default);
  left: 50%;
  position: absolute;
  text-indent: 0;
  top: 50%;
  transform: translate(-50%, -50%);
}

:where(.bf-theme) :where(.bf-search-box-reset:focus:not(:focus-visible), .bf-search-box-button:focus:not(:focus-visible)) {
  outline: none;
}

:where(.bf-theme) :where(.bf-search-box-reset:focus-visible, .bf-search-box-button:focus-visible) {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-search-and-filter) {
  display: grid;
  inline-size: 100%;
  margin: 0;
  max-inline-size: 100%;
  min-inline-size: 0;
  position: relative;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-container) {
  align-items: stretch;
  background: transparent;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bf-field-gap);
  margin: 0 0 ${inputMarginBottom};
  min-block-size: 0;
  overflow: visible;
  padding: 0;
  position: relative;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-container[aria-expanded='false']) {
  min-block-size: var(--bf-interface-row-painted-block-size);
}

:where(.bf-theme) :where(.bf-search-and-filter-box) {
  --bf-search-and-filter-action-inline-size: max(var(--bf-pointer-target-minimum), calc(var(--bf-icon-size-default) + (var(--bf-component-inline-inset-field) * 2)));
  --bf-search-and-filter-trailing-inline-size: calc(var(--bf-search-and-filter-action-inline-size) * 2);
  display: inline-flex;
  flex: 1 1 12rem;
  max-inline-size: 100%;
  min-inline-size: 0;
  position: relative;
}

:where(.bf-theme) :where(.bf-search-and-filter-input) {
  margin-bottom: 0;
  padding-inline-end: var(--bf-search-and-filter-trailing-inline-size);
}

:where(.bf-theme) :where(.bf-search-and-filter-search-button) {
  appearance: none;
  background: transparent;
  block-size: auto;
  border: 0;
  color: var(--bf-color-text-default);
  cursor: pointer;
  inline-size: var(--bf-search-and-filter-action-inline-size);
  inset-block: 0;
  inset-inline-end: 0;
  margin: 0;
  padding: 0;
  position: absolute;
  text-indent: -624.9375rem;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-button)::before {
  background-image: var(--bf-ui-icon-search);
  background-position: center;
  background-repeat: no-repeat;
  background-size: var(--bf-icon-size-default) var(--bf-icon-size-default);
  block-size: var(--bf-icon-size-default);
  content: "";
  inline-size: var(--bf-icon-size-default);
  left: 50%;
  position: absolute;
  text-indent: 0;
  top: 50%;
  transform: translate(-50%, -50%);
}

:where(.bf-theme) :where(.bf-search-and-filter-search-button)::after {
  content: none;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-button:focus:not(:focus-visible), .bf-search-and-filter-selected-count:focus:not(:focus-visible)) {
  outline: none;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-button:focus-visible, .bf-search-and-filter-selected-count:focus-visible) {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-search-and-filter-clear) {
  block-size: auto;
  inline-size: var(--bf-search-and-filter-action-inline-size);
  inset-block: 0;
  inset-inline-end: var(--bf-search-and-filter-action-inline-size);
  position: absolute;
}

:where(.bf-theme) :where(.bf-search-and-filter-selected-count) {
${bodyTypeStyles}  appearance: none;
  align-items: flex-start;
  background: transparent;
  border: 0;
  color: var(--bf-color-link-default);
  cursor: pointer;
  display: inline-flex;
  margin: 0;
  padding-block: ${bodySelectedStartNudge};
  padding-inline: 0;
  position: static;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-container[aria-expanded='true']) :where(.bf-search-and-filter-selected-count) {
  display: none;
}

:where(.bf-theme) :where(.bf-search-and-filter-panel) {
  --bf-overlay-elevation-layer: 0 1.5rem 4.5rem rgba(0, 0, 0, 0.38);
  --bf-overlay-stroke-layer: inset var(--bf-stroke-width) 0 0 var(--bf-stroke-color), inset calc(var(--bf-stroke-width) * -1) 0 0 var(--bf-stroke-color), inset 0 calc(var(--bf-stroke-width) * -1) 0 var(--bf-stroke-color);
  background-color: var(--bf-color-background-inputs);
  border: 0;
  box-shadow: none;
  display: grid;
  gap: var(--bf-section-space-shallow);
  opacity: 1;
  padding-bottom: var(--bf-panel-padding-block);
  padding-inline: var(--bf-component-inline-inset-action);
  padding-top: var(--bf-panel-padding-block);
  position: absolute;
  top: 100%;
  width: 100%;
  z-index: 20;
}

:where(.bf-theme) :where(.bf-search-and-filter-panel[aria-hidden='true']) {
  opacity: 0;
  pointer-events: none;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-prompt) {
  background: var(--bf-color-background-inputs);
  color: var(--bf-color-text-muted);
  cursor: pointer;
  margin: 0;
  overflow: hidden;
  padding-block-end: 0;
  padding-block-start: ${bodySelectedStartNudge};
  padding-inline: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:where(.bf-theme) :where(.bf-search-and-filter-search-query) {
  color: var(--bf-color-text-default);
  font-weight: 400;
}

:where(.bf-theme) :where(.bf-filter-panel-section) {
  border: 0;
  display: grid;
  gap: var(--bf-field-gap);
  margin: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-filter-panel-section-heading) {
  margin: 0;
  padding-block: 0;
}

:where(.bf-theme) :where(.bf-filter-panel-section-chips) {
  overflow: hidden;
  position: relative;
}

:where(.bf-theme) :where(.bf-filter-panel-section-chips[aria-expanded='false']) {
  max-block-size: calc(var(--bf-baseline) * 5);
}

:where(.bf-theme) :where(.bf-filter-panel-section-counter) {
  appearance: none;
  background: transparent;
  border: 0;
  bottom: 0;
  color: var(--bf-color-link-default);
  cursor: pointer;
  margin: 0;
  padding: 0;
  position: absolute;
  right: 0;
}

${panelStroke.painter}
${sectionStroke.painter}
${searchActionStroke.painter}

@media (forced-colors: active) {
  :where(.bf-theme) :where(.bf-search-and-filter-panel)::after {
    border-block-end: var(--bf-stroke-width) solid CanvasText;
    border-block-start: 0;
    border-inline: var(--bf-stroke-width) solid CanvasText;
    outline: none;
  }
}
`;
}
