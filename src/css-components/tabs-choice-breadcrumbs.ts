import { allSidedStrokeSelfPaintCss, blockEndStrokeOverlayCss, focusReplacesStrokeCss } from "./stroke-paint.js";

type TabsChoiceBreadcrumbsCssOptions = {
  bodyCaseTypeStyles: string;
  bodyTypeStyles: string;
  buttonMarginBottom: string;
};

export function tabsChoiceBreadcrumbsCss(options: TabsChoiceBreadcrumbsCssOptions): string {
  const {
    bodyCaseTypeStyles,
    bodyTypeStyles,
    buttonMarginBottom,
  } = options;
  const choiceRowSelector = ":where(.bf-theme) :where(.bf-choice-row)";
  const segmentedButtonSelector = ":where(.bf-theme) :where(.bf-segmented-control-button, .bf-tab-buttons-button)";
  const choiceStrokeCss = allSidedStrokeSelfPaintCss(choiceRowSelector, {});
  const segmentedStrokeCss = allSidedStrokeSelfPaintCss(segmentedButtonSelector, { color: "var(--bf-color-border-high-contrast)" });
  const tabsListStroke = blockEndStrokeOverlayCss(":where(.bf-theme) :where(.bf-tabs-list)", { anchor: "relative", color: "var(--bf-color-border-default)" });
  const activeTabStroke = blockEndStrokeOverlayCss(":where(.bf-theme) :where(.bf-tabs-link.is-active, .bf-tabs-link[aria-selected='true'])", { anchor: "relative", color: "var(--bf-color-text-default)", width: "var(--bf-bar-thickness)" });
  const inlineOptionsStroke = blockEndStrokeOverlayCss(":where(.bf-theme) :where(.bf-inline-options)", { anchor: "relative", color: "var(--bf-color-border-default)" });

  return `${choiceStrokeCss}

${segmentedStrokeCss}

${tabsListStroke.owner}

${activeTabStroke.owner}

${inlineOptionsStroke.owner}

:where(.bf-theme) :where(.bf-tabs) {
  display: grid;
  gap: var(--bf-space-2);
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-tabs-list) {
  display: flex;
  gap: 0;
  list-style: none;
  margin: 0 0 var(--bf-interface-row-compensation-block-end);
  min-inline-size: 0;
  overflow-x: auto;
  padding: 0;
  white-space: nowrap;
}

:where(.bf-theme) :where(.bf-tabs-item) {
  /* Long lists scroll rather than shrink tabs. */
  flex: 0 0 auto;
  margin: 0;
  min-inline-size: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-tabs-link) {
${bodyTypeStyles}  align-items: center;
  background: transparent;
  border: 0;
  border-block: 0;
  color: var(--bf-color-text-muted);
  cursor: pointer;
  display: flex;
  gap: var(--bf-leading-mark-gap);
  justify-content: center;
  margin-bottom: var(--bf-interface-row-compensation-block-end);
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-component-inline-inset-action);
  text-decoration: none;
}

/* A static Badge is part of the tab's single action. Its private indicator
   type shares the label baseline and stays inside the existing body line. */
:where(.bf-theme) :where(.bf-tabs-link):has(:where(.bf-badge, .bf-badge.is-negative)) {
  align-items: baseline;
}

:where(.bf-theme) :where(.bf-tabs-list .bf-tabs-link) {
  margin-bottom: 0;
}

:where(.bf-theme) :where(.bf-tabs-link:hover) {
  background: var(--bf-color-background-hover);
  color: var(--bf-color-text-default);
}

:where(.bf-theme) :where(a.bf-tabs-link:hover) {
  text-decoration: none;
}

:where(.bf-theme) :where(.bf-tabs-link:focus:not(:focus-visible)) {
  outline: none;
}

:where(.bf-theme) :where(.bf-tabs-link:focus-visible) {
  color: var(--bf-color-text-default);
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-tabs-link.is-active, .bf-tabs-link[aria-selected='true']) {
  color: var(--bf-color-text-default);
}

:where(.bf-theme) :where(.bf-tabs-panel) {
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-tabs-panel)[aria-hidden='true'] {
  display: none;
}

:where(.bf-theme) :where(.bf-tabs.is-equal) {
  --bf-ui-tabs-equal-min: 8rem;
}

:where(.bf-theme) :where(.bf-tabs.is-equal) :where(.bf-tabs-list) {
  /* The Tabs runtime measures wrapped intrinsic height and supplies one
     trailing remainder; the fallback retains the single-row closure. */
  display: grid;
  gap: var(--bf-component-inline-inset-action);
  grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--bf-ui-tabs-equal-min)), 1fr));
  margin-block-end: var(--bf-tabs-equal-closure, var(--bf-interface-row-compensation-block-end));
  overflow: visible;
  white-space: normal;
}

:where(.bf-theme) :where(.bf-tabs.is-equal) :where(.bf-tabs-item) {
  min-inline-size: 0;
  white-space: normal;
}

:where(.bf-theme) :where(.bf-tabs.is-equal) :where(.bf-tabs-link) {
  display: flex;
  inline-size: 100%;
  text-align: center;
  white-space: normal;
}

:where(.bf-theme) :where(.bf-choice-list) {
  display: grid;
  gap: var(--bf-field-gap);
}

:where(.bf-theme) :where(.bf-choice-row) {
  align-items: center;
  background: var(--bf-color-background-default);
  border: 0;
  color: var(--bf-color-text-default);
  cursor: pointer;
  display: grid;
  gap: var(--bf-leading-mark-gap);
  grid-template-columns: minmax(0, 1fr) auto;
  margin: 0 0 ${buttonMarginBottom};
  min-inline-size: 0;
  padding-block: 0;
  padding-inline: var(--bf-component-inline-inset-field);
}

/* The row reuses the official radio, so one mark serves both. The radio
   label carries the row's block inset; the row keeps its own end
   compensation and stays the one visible focus owner. */
:where(.bf-theme) :where(.bf-choice-row) > :where(.bf-radio) {
  min-inline-size: 0;
  padding-inline-start: 0;
}

:where(.bf-theme) :where(.bf-choice-row) :where(.bf-radio-label) {
  margin-block-end: 0;
}

:where(.bf-theme) :where(.bf-choice-row) :where(.bf-radio-input:focus-visible + .bf-radio-label)::before {
  outline: none;
}

/* Rows written with the original anatomy (a native radio, then name and
   meta) keep their original layout. */
:where(.bf-theme) :where(.bf-choice-row:not(:has(> .bf-radio))) {
  grid-template-columns: auto minmax(0, 1fr) auto;
  padding-block: var(--bf-interface-row-padding-block);
}

:where(.bf-theme) :where(.bf-choice-row:not(:has(> .bf-radio)) input[type='radio']) {
  margin: 0;
}

:where(.bf-theme) :where(.bf-choice-row:not(:has(> .bf-radio)) input[type='radio']):focus-visible {
  outline: none;
}

:where(.bf-theme) :where(.bf-choice-row:hover) {
  background: var(--bf-color-background-hover);
}

:where(.bf-theme) :where(.bf-choice-row:has(:focus-visible)) {
  --bf-overlay-focus-layer: inset 0 0 0 0.125rem var(--bf-color-focus);
  outline: none;
}

:where(.bf-theme) :where(.bf-choice-row-name) {
${bodyTypeStyles}  display: block;
  margin: 0;
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

:where(.bf-theme) :where(.bf-choice-row-meta) {
${bodyTypeStyles}  color: var(--bf-color-text-muted);
  display: block;
  margin: 0;
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:where(.bf-theme) :where(.bf-choice-row.is-active),
:where(.bf-theme) :where(.bf-choice-row:has(input[type='radio']:checked)) {
  background: var(--bf-color-background-active);
}

:where(.bf-theme) :where(.bf-inline-options) {
  border: 0;
  display: grid;
  gap: var(--bf-field-gap);
  padding-block-end: var(--bf-panel-padding-block);
  padding-block-start: var(--bf-panel-padding-block);
  padding-inline: var(--bf-component-inline-inset-continuation);
}

:where(.bf-theme) :where(.bf-inline-options-heading) {
${bodyCaseTypeStyles}  color: var(--bf-color-text-muted);
  display: block;
  margin: 0;
}

:where(.bf-theme) :where(.bf-inline-options-heading) :where(.bf-form-label) {
  color: inherit;
}

:where(.bf-theme) :where(.bf-inline-options-options) {
  column-gap: var(--bf-element-gap-inline);
  display: flex;
  flex-wrap: wrap;
  row-gap: var(--bf-field-gap);
}

:where(.bf-theme) :where(.bf-inline-options-option) {
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: var(--bf-field-gap);
}

:where(.bf-theme) :where(.bf-inline-options-option) input[type='radio'] {
  margin: 0;
}

:where(.bf-theme) :where(.bf-segmented-control, .bf-tab-buttons) {
  display: block;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-segmented-control-list, .bf-tab-buttons-list) {
  display: flex;
  flex-wrap: wrap;
  list-style: none;
  margin: 0;
  min-inline-size: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-segmented-control-item, .bf-tab-buttons-item) {
  margin: 0;
  min-inline-size: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-segmented-control-item + .bf-segmented-control-item, .bf-tab-buttons-item + .bf-tab-buttons-item) {
  margin-inline-start: 0;
}

:where(.bf-theme) :where(.bf-segmented-control-button, .bf-tab-buttons-button) {
${bodyTypeStyles}  align-items: center;
  appearance: none;
  background-color: var(--bf-color-background-default);
  border: 0;
  border-radius: 0;
  color: var(--bf-color-text-default);
  cursor: pointer;
  display: inline-flex;
  justify-content: center;
  margin-bottom: ${buttonMarginBottom};
  max-inline-size: 100%;
  overflow: hidden;
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-component-inline-inset-action);
  text-align: center;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:where(.bf-theme) :where(.bf-segmented-control-item:first-child .bf-segmented-control-button, .bf-tab-buttons-item:first-child .bf-tab-buttons-button) {
  border-end-start-radius: var(--bf-radius);
  border-start-start-radius: var(--bf-radius);
}

:where(.bf-theme) :where(.bf-segmented-control-item:last-child .bf-segmented-control-button, .bf-tab-buttons-item:last-child .bf-tab-buttons-button) {
  border-end-end-radius: var(--bf-radius);
  border-start-end-radius: var(--bf-radius);
}

:where(.bf-theme) :where(.bf-segmented-control-button:hover, .bf-tab-buttons-button:hover) {
  background-color: var(--bf-color-background-hover);
}

:where(.bf-theme) :where(.bf-segmented-control-button:focus:not(:focus-visible), .bf-tab-buttons-button:focus:not(:focus-visible)) {
  --bf-overlay-focus-layer: 0 0 0 0 transparent;
  outline: none;
}

:where(.bf-theme) :where(.bf-segmented-control-button:focus-visible, .bf-tab-buttons-button:focus-visible) {
  --bf-overlay-focus-layer: inset 0 0 0 0.125rem var(--bf-color-focus);
  outline: none;
  z-index: 2;
}

:where(.bf-theme) :where(.bf-segmented-control-button.is-active, .bf-tab-buttons-button.is-active, .bf-segmented-control-button[aria-pressed='true'], .bf-tab-buttons-button[aria-pressed='true'], .bf-segmented-control-button[aria-selected='true'], .bf-tab-buttons-button[aria-selected='true']) {
  background-color: var(--bf-color-background-active);
  color: var(--bf-color-text-default);
  z-index: 1;
}

:where(.bf-theme) :where(.bf-segmented-control-button:focus-visible, .bf-tab-buttons-button:focus-visible) {
  z-index: 2;
}

${focusReplacesStrokeCss(choiceRowSelector, ":has(:focus-visible)")}

:where(.bf-theme) :where(.bf-breadcrumbs) {
  /* Contain the trail's one trailing metric compensation. */
  display: flow-root;
  margin: 0;
  width: 100%;
}

:where(.bf-theme) :where(.bf-breadcrumbs-items) {
${bodyCaseTypeStyles}  align-items: center;
  display: flex;
  flex-wrap: wrap;
  /* Wrapped rows are text lines, not separately spaced stack items. */
  gap: 0 var(--bf-leading-mark-gap);
  list-style: none;
  margin: 0 0 var(--bf-body-margin-bottom);
  min-inline-size: 0;
  padding: var(--bf-body-nudge-start) 0 0;
}

:where(.bf-theme) :where(.bf-breadcrumbs-item) {
  color: var(--bf-color-text-muted);
  margin: 0;
  min-inline-size: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-breadcrumbs-item) + :where(.bf-breadcrumbs-item)::before {
  color: var(--bf-color-text-muted);
  content: "/";
  padding-inline-end: var(--bf-leading-mark-gap);
}

:where(.bf-theme) :where(.bf-breadcrumbs-item) a {
  color: inherit;
  text-decoration: none;
}

:where(.bf-theme) :where(.bf-breadcrumbs-item) a:hover {
  color: var(--bf-color-text-default);
  text-decoration: underline;
}

:where(.bf-theme) :where(.bf-breadcrumbs-item [aria-current='page'], .bf-breadcrumbs-item.is-active) {
  color: var(--bf-color-text-default);
}
${tabsListStroke.painter}

${activeTabStroke.painter}

${inlineOptionsStroke.painter}
`;
}
