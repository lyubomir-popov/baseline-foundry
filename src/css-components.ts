import { buttonActionsCss } from "./css-components/button-actions.js";
import { articlePaginationCss } from "./css-components/article-pagination.js";
import { applicationGeometryCss } from "./css-components/application-geometry.js";
import { cardsOptionsCss } from "./css-components/cards-options.js";
import { chipBadgeStatusCss } from "./css-components/chip-badge-status.js";
import { ctaFigureAspectCss } from "./css-components/cta-figure-aspect.js";
import { controlRowCss } from "./css-components/control-row.js";
import { contentCardCss } from "./css-components/content-card.js";
import { alignedVisualStart, controlGeometryCss } from "./css-components/control-geometry.js";
import { documentNavigationCss } from "./css-components/document-navigation.js";
import { editorialContentCss } from "./css-components/editorial-content.js";
import { iconCss } from "./css-components/icon.js";
import { interactiveFeedbackCss } from "./css-components/interactive-feedback.js";
import { interactiveTablesCss } from "./css-components/interactive-tables.js";
import { listCss } from "./css-components/list.js";
import { listTreeCss } from "./css-components/list-tree.js";
import { legacyNavigationCss } from "./css-components/legacy-navigation.js";
import { linkedLogoSiteLayoutCss } from "./css-components/linked-logo-site-layout.js";
import { logoMediaCss } from "./css-components/logo-media.js";
import { navigationLayoutCss } from "./css-components/navigation-layout.js";
import { navigationGeometryCss } from "./css-components/navigation-geometry.js";
import { nestedControlsCss } from "./css-components/nested-controls.js";
import { panelCss } from "./css-components/panel.js";
import { searchBoxAndFilterCss } from "./css-components/search-box-and-filter.js";
import { sitesFoundationCss } from "./css-components/sites-foundation.js";
import { sitesEditorialPortsCss } from "./css-components/sites-editorial-ports.js";
import { sitesRichListsCss } from "./css-components/sites-rich-lists.js";
import { staticContentPortsCss } from "./css-components/static-content-ports.js";
import { allSidedStrokeOverlayCss, allSidedStrokeSelfPaintCss, blockEndStrokeOverlayCss, blockStartStrokeOverlayCss, focusReplacesStrokeCss, inlineEndStrokeOverlayCss, inlineStartStrokeOverlayCss } from "./css-components/stroke-paint.js";
import { tableCss } from "./css-components/table.js";
import { tabSectionCss } from "./css-components/tab-section.js";
import { tabsChoiceBreadcrumbsCss } from "./css-components/tabs-choice-breadcrumbs.js";
import { tieredListEqualHeightRowCss } from "./css-components/tiered-list-equal-height-row.js";
import { componentContractsCss } from "./css-component-contracts.js";
import { focusCoverageCss } from "./css-components/focus-coverage.js";
import { selectionCss } from "./css-components/selection.js";
import { foundryComponentColorVars } from "./vanilla-theme-colors.js";
import type { ThemeSurface, ThemeTokens, TypographyToken } from "./types.js";

function roleFontFamilyVar(roleName: string, fallback?: string): string {
  return fallback ? `var(--bf-${roleName}-font-family, ${fallback})` : `var(--bf-${roleName}-font-family)`;
}

function roleFontSizeVar(roleName: string, fallback?: string): string {
  return fallback ? `var(--bf-${roleName}-font-size, ${fallback})` : `var(--bf-${roleName}-font-size)`;
}

function roleFontStyleVar(roleName: string, fallback?: string): string {
  return fallback ? `var(--bf-${roleName}-font-style, ${fallback})` : `var(--bf-${roleName}-font-style)`;
}

function roleFontWeightVar(roleName: string, fallback?: number): string {
  return fallback !== undefined ? `var(--bf-${roleName}-font-weight, ${fallback})` : `var(--bf-${roleName}-font-weight)`;
}

function typeStyles(token: TypographyToken, options: {
  fontWeight?: number;
  fontSize?: string;
  includeCase?: boolean;
  lineHeight?: string;
} = {}): string {
  const roleName = token.identifier;
  const fontVariantCaps = options.includeCase !== false && token.fontVariantCaps
    ? `  font-variant-caps: ${token.fontVariantCaps};\n`
    : "";
  const letterSpacing = options.includeCase !== false && token.letterSpacing
    ? `  letter-spacing: ${token.letterSpacing};\n`
    : "";
  const textTransform = options.includeCase !== false && token.textTransform
    ? `  text-transform: ${token.textTransform};\n`
    : "";

  if (!roleName) {
    return `  font-family: ${token.fontStack};\n  font-size: ${options.fontSize ?? token.fontSize};\n  font-style: ${token.fontStyle ?? "normal"};\n  font-weight: ${options.fontWeight ?? token.fontWeight ?? 400};\n${fontVariantCaps}${letterSpacing}${textTransform}  line-height: ${options.lineHeight ?? token.lineHeight};\n`;
  }

  return `  font-family: ${roleFontFamilyVar(roleName, token.fontStack)};\n  font-size: ${options.fontSize ?? roleFontSizeVar(roleName, token.fontSize)};\n  font-style: ${roleFontStyleVar(roleName, token.fontStyle ?? "normal")};\n  font-weight: ${options.fontWeight ?? roleFontWeightVar(roleName, token.fontWeight ?? 400)};\n${fontVariantCaps}${letterSpacing}${textTransform}  line-height: ${options.lineHeight ?? roleLineHeightVar(roleName, token.lineHeight)};\n`;
}

function roleLineHeightVar(roleName: string, fallback?: string): string {
  return fallback ? `var(--bf-${roleName}-line-height, ${fallback})` : `var(--bf-${roleName}-line-height)`;
}

function roleSelectedStartNudgeVar(roleName: string, fallback?: string): string {
  return fallback ? `var(--bf-${roleName}-nudge-start, ${fallback})` : `var(--bf-${roleName}-nudge-start)`;
}

export function componentsCss(
  tokens: ThemeTokens,
  themeSurfaces?: ThemeSurface[],
  tableDensityScopes: string[] = []
): string {
  const body = tokens.roles.body;
  const h4 = tokens.roles.h4 ?? body;
  const h5 = tokens.roles.h5 ?? body;
  const h6 = tokens.roles.h6 ?? body;
  const baselineUnit = tokens.baselineUnit;
  const bodyLineHeight = roleLineHeightVar("body", body.lineHeight);
  const inputMarginBottom = "var(--bf-interface-row-compensation-block-end)";
  const buttonMarginBottom = "var(--bf-interface-row-compensation-block-end)";
  const bodySelectedStartNudge = roleSelectedStartNudgeVar("body", body.nudgeTop);
  const h4LineHeight = roleLineHeightVar("h4", h4.lineHeight);
  const h5LineHeight = roleLineHeightVar("h5", h5.lineHeight);
  const h6LineHeight = roleLineHeightVar("h6", h6.lineHeight);
  const bodyTypeStyles = typeStyles(body, { includeCase: false });
  const indicatorTypeStyles = typeStyles(body, {
    fontSize: `var(--_bf-indicator-font-size, ${body.fontSize})`,
    includeCase: false,
    lineHeight: `var(--_bf-indicator-line-height, ${body.lineHeight})`
  });
  const h6TypeStyles = typeStyles(h6, { includeCase: false });
  const paginationStroke = allSidedStrokeSelfPaintCss(":where(.bf-theme) :where(.bf-pagination-link, .bf-pagination-link.is-previous, .bf-pagination-link.is-next)", { color: "var(--bf-color-border-high-contrast)" });
  const fieldBoundarySelector = ":where(.bf-theme) :where(.bf-field-boundary, .bf-color-control, .bf-search-box, .bf-search-and-filter-search-container)";
  const fieldStroke = blockEndStrokeOverlayCss(fieldBoundarySelector, { anchor: "relative" });
  const navigationBarSelector = ":where(.bf-theme) :where(.bf-navigation-bar)";
  const navigationBarStroke = blockEndStrokeOverlayCss(navigationBarSelector, { anchor: "existing", color: "var(--bf-color-border-low-contrast)" });
  const navigationDrawerStroke = inlineEndStrokeOverlayCss(":where(.bf-theme) :where(.bf-navigation-drawer)", { anchor: "existing", color: "var(--bf-color-border-low-contrast)" });
  const applicationAsideStroke = inlineStartStrokeOverlayCss(":where(.bf-theme) :where(.bf-aside)", { anchor: "existing", color: "var(--bf-color-border-default)" });
  const contextualMenuStroke = allSidedStrokeOverlayCss(":where(.bf-theme) :where(.bf-contextual-menu-dropdown)", { anchor: "existing" });
  const contextualMenuGroupStroke = blockStartStrokeOverlayCss(":where(.bf-theme) :where(.bf-contextual-menu-group) + :where(.bf-contextual-menu-group)", { anchor: "relative" });
  const tooltipMessageStroke = allSidedStrokeOverlayCss(":where(.bf-theme) :where(.bf-tooltip-message)", { anchor: "existing" });
  const modalDialogStroke = allSidedStrokeOverlayCss(":where(.bf-theme) :where(.bf-modal-dialog)", { anchor: "relative" });
  const modalHeaderStroke = blockEndStrokeOverlayCss(":where(.bf-theme) :where(.bf-modal-header)", { anchor: "relative" });
  const modalFooterStroke = blockStartStrokeOverlayCss(":where(.bf-theme) :where(.bf-modal-footer)", { anchor: "relative" });
  const codeSnippetStroke = allSidedStrokeOverlayCss(":where(.bf-theme) :where(.bf-code-snippet.is-bordered)", { anchor: "relative" });
  const codeSnippetHeaderStroke = blockEndStrokeOverlayCss(":where(.bf-theme) :where(.bf-code-snippet-header)", { anchor: "relative" });
  const codeSnippetStackedDropdownStroke = blockStartStrokeOverlayCss(":where(.bf-theme) :where(.bf-code-snippet-header.is-stacked) :where(.bf-code-snippet-dropdowns)", { anchor: "relative" });
  const codeSnippetDropdownStroke = inlineStartStrokeOverlayCss(":where(.bf-theme) :where(.bf-code-snippet-dropdown) + :where(.bf-code-snippet-dropdown)", { anchor: "relative" });
  const copiedCodeSnippetStroke = allSidedStrokeOverlayCss(":where(.bf-theme) :where(.bf-code-snippet-block.is-icon.is-copied)", { anchor: "existing", color: "var(--bf-color-border-information)" });

  return `${componentContractsCss(tokens, themeSurfaces)}
${controlGeometryCss({ bodyLineHeight, bodySelectedStartNudge })}
${applicationGeometryCss()}
${navigationGeometryCss()}
${contextualMenuStroke.owner}
${contextualMenuGroupStroke.owner}
${tooltipMessageStroke.owner}
${modalDialogStroke.owner}
${modalHeaderStroke.owner}
${modalFooterStroke.owner}
${codeSnippetStroke.owner}
${codeSnippetHeaderStroke.owner}
${codeSnippetStackedDropdownStroke.owner}
${codeSnippetDropdownStroke.owner}
${copiedCodeSnippetStroke.owner}
${navigationDrawerStroke.owner}
${applicationAsideStroke.owner}
:where(.bf-theme) {
${foundryComponentColorVars("light")}
  --bf-ui-icon-chevron-down: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23000' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4.25 6.25 8 10l3.75-3.75'/%3E%3C/svg%3E");
  --bf-ui-icon-chevron-up: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23000' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4.25 9.75 8 6l3.75 3.75'/%3E%3C/svg%3E");
  --bf-ui-icon-close: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M4.25 4.25 11.75 11.75M11.75 4.25 4.25 11.75' fill='none' stroke='%23111' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E");
  --bf-ui-icon-error-grey: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M8 1.52588e-05C12.4183 1.52588e-05 16 3.58174 16 8.00002C16 12.4183 12.4183 16 8 16C3.58172 16 0 12.4183 0 8.00002C0 3.58174 3.58172 1.52588e-05 8 1.52588e-05ZM10.2821 4.63808L11.3427 5.69874L9.05007 7.99008L11.3427 10.2821L10.2821 11.3427L7.99007 9.05008L5.69873 11.3427L4.63807 10.2821L6.92907 7.99008L4.63807 5.69874L5.69873 4.63808L7.99007 6.92908L10.2821 4.63808ZM1.5 8.00002C1.5 4.41016 4.41015 1.50002 8 1.50002C11.5899 1.50002 14.5 4.41016 14.5 8.00002C14.5 11.5899 11.5899 14.5 8 14.5C4.41015 14.5 1.5 11.5899 1.5 8.00002Z' fill='%23111' fill-rule='evenodd'/%3E%3C/svg%3E");
  --bf-ui-icon-search: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M6.964 1a5.964 5.964 0 014.709 9.623l4.303 4.305-1.06 1.06-4.306-4.305A5.964 5.964 0 116.963 1zm0 1.5a4.464 4.464 0 100 8.927 4.464 4.464 0 000-8.927z' fill='%23111' fill-rule='nonzero'/%3E%3C/svg%3E");
  --bf-ui-icon-success-grey: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M8 0a8 8 0 110 16A8 8 0 018 0zm0 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zm2.814 2.45l1.203.897-5.537 7.43-3.485-3.694 1.09-1.03 2.259 2.394 4.47-5.997z' fill='%23111' fill-rule='nonzero'/%3E%3C/svg%3E");
  color: var(--bf-color-text-default);
}

/* DEMO ONLY — Cap-derived component nudges are unreliable (ascender ≠ cap height). */
:where(.bf-theme.bf-engine-cap) {
  --bf-body-nudge-start: calc(var(--bf-baseline) - mod(calc((${bodyLineHeight} + 1cap) / 2), var(--bf-baseline)));
  --_bf-body-metric-nudge-start: var(--bf-body-nudge-start);
  --bf-body-nudge-end: calc(var(--bf-baseline) - var(--bf-body-nudge-start));
  --_bf-body-metric-nudge-end: var(--bf-body-nudge-end);
  --bf-h4-nudge-start: calc(var(--bf-baseline) - mod(calc((${h4LineHeight} + 1cap) / 2), var(--bf-baseline)));
  --bf-h4-nudge-end: calc(var(--bf-baseline) - var(--bf-h4-nudge-start));
  --bf-h5-nudge-start: calc(var(--bf-baseline) - mod(calc((${h5LineHeight} + 1cap) / 2), var(--bf-baseline)));
  --bf-h5-nudge-end: calc(var(--bf-baseline) - var(--bf-h5-nudge-start));
  --bf-h6-nudge-start: calc(var(--bf-baseline) - mod(calc((${h6LineHeight} + 1cap) / 2), var(--bf-baseline)));
  --_bf-h6-metric-nudge-start: var(--bf-h6-nudge-start);
  --bf-h6-nudge-end: calc(var(--bf-baseline) - var(--bf-h6-nudge-start));
}

:where(.bf-theme.bf-engine-cap) :where(.bf-field-boundary, .bf-color-control, .bf-search-box, .bf-search-and-filter-search-container) {
  margin-bottom: ${inputMarginBottom};
}

:where(.bf-theme.is-dark) {
${foundryComponentColorVars("dark")}
  --bf-ui-icon-chevron-down: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23fff' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4.25 6.25 8 10l3.75-3.75'/%3E%3C/svg%3E");
  --bf-ui-icon-chevron-up: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%23fff' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4.25 9.75 8 6l3.75 3.75'/%3E%3C/svg%3E");
  --bf-ui-icon-close: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M4.25 4.25 11.75 11.75M11.75 4.25 4.25 11.75' fill='none' stroke='%23fff' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E");
  --bf-ui-icon-error-grey: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M8 1.52588e-05C12.4183 1.52588e-05 16 3.58174 16 8.00002C16 12.4183 12.4183 16 8 16C3.58172 16 0 12.4183 0 8.00002C0 3.58174 3.58172 1.52588e-05 8 1.52588e-05ZM10.2821 4.63808L11.3427 5.69874L9.05007 7.99008L11.3427 10.2821L10.2821 11.3427L7.99007 9.05008L5.69873 11.3427L4.63807 10.2821L6.92907 7.99008L4.63807 5.69874L5.69873 4.63808L7.99007 6.92908L10.2821 4.63808ZM1.5 8.00002C1.5 4.41016 4.41015 1.50002 8 1.50002C11.5899 1.50002 14.5 4.41016 14.5 8.00002C14.5 11.5899 11.5899 14.5 8 14.5C4.41015 14.5 1.5 11.5899 1.5 8.00002Z' fill='%23fff' fill-rule='evenodd'/%3E%3C/svg%3E");
  --bf-ui-icon-search: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M6.964 1a5.964 5.964 0 014.709 9.623l4.303 4.305-1.06 1.06-4.306-4.305A5.964 5.964 0 116.963 1zm0 1.5a4.464 4.464 0 100 8.927 4.464 4.464 0 000-8.927z' fill='%23fff' fill-rule='nonzero'/%3E%3C/svg%3E");
  --bf-ui-icon-success-grey: url("data:image/svg+xml,%3Csvg width='16' height='16' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M8 0a8 8 0 110 16A8 8 0 018 0zm0 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zm2.814 2.45l1.203.897-5.537 7.43-3.485-3.694 1.09-1.03 2.259 2.394 4.47-5.997z' fill='%23fff' fill-rule='nonzero'/%3E%3C/svg%3E");
  color-scheme: dark;
}

:where(.bf-theme.is-light) {
  color-scheme: light;
}

:where(.bf-theme) :where(.bf-tabs-link, .bf-button, .bf-button.is-base, .bf-accordion-tab) {
  margin: 0;
}

:where(.bf-theme) :where(button) {
  font: inherit;
}



:where(.bf-theme) :where(.bf-form-label) {
${typeStyles(body, { includeCase: false })}  color: var(--bf-color-text-default);
  display: block;
  margin: 0 0 var(--bf-body-margin-bottom);
  overflow-wrap: anywhere;
  padding-block-end: 0;
  padding-block-start: ${bodySelectedStartNudge};
  text-align: start;
}

:where(.bf-theme) :where(.bf-form-help) {
${typeStyles(body, { includeCase: false })}  color: var(--bf-color-text-muted);
  display: block;
  margin: 0 0 var(--bf-body-margin-bottom);
  max-inline-size: 42ch;
  overflow-wrap: anywhere;
  padding-block-end: 0;
  padding-block-start: ${bodySelectedStartNudge};
}

/* Field items abut (SP-6): root-size text seats carry the separation. */
:where(.bf-theme) :where(.bf-field) {
  column-gap: var(--bf-field-gap);
  display: grid;
  margin: 0;
  min-inline-size: 0;
  row-gap: 0;
}

:where(.bf-theme) :where(.bf-control) {
  display: grid;
  gap: var(--bf-field-gap);
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-field.is-range) {
  align-items: start;
  column-gap: var(--bf-element-gap-inline);
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
}

:where(.bf-theme) :where(.bf-field.is-range) > :where(.bf-form-label) {
  grid-column: 1;
}

/* A horizontal Range is one interface row. Seat its label on the same
   content offset as the numeric peer; stacked fields keep normal label flow. */
:where(.bf-theme) :where(.bf-field.is-range:not(.is-stacked)) > :where(.bf-form-label) {
  padding-block-start: var(--bf-interface-row-content-offset-block-start);
}

:where(.bf-theme) :where(.bf-field.is-range) > :where(.bf-control) {
  grid-column: 2;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-field.is-range) > :where(.bf-form-help) {
  grid-column: 2;
}

:where(.bf-theme) :where(.bf-field.is-range.is-stacked) {
  grid-template-columns: minmax(0, 1fr);
}

:where(.bf-theme) :where(.bf-field.is-range.is-stacked) > :where(.bf-control, .bf-form-help) {
  grid-column: 1;
}

:where(.bf-theme) :where(.bf-field.is-range.is-stacked) > :where(.bf-control) {
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-field.is-checkbox) {
  column-gap: 0;
}

/* SP-6 (owner, 2026-11-28): stacked plain options are root-size text rows
   that abut. Each row's SP-16 text seat separates them, so consecutive
   options step one control seat apart. */
:where(.bf-theme) :where(.bf-field.is-checkbox, .bf-field.is-radio) :where(.bf-control) {
  gap: 0;
}

:where(.bf-theme) :where(fieldset, .bf-fieldset) {
  /* The native fieldset/legend pair keeps its boundary below the legend and
     arbitrary filled descendants. This named anatomy self-paints the frame. */
  border: 0;
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-border-default);
  margin: 0;
  min-inline-size: 0;
  padding-block-end: var(--bf-panel-padding-block);
  padding-inline: var(--bf-panel-padding-inline);
  padding-block-start: var(--bf-panel-padding-block);
}

:where(.bf-theme) :where(fieldset, .bf-fieldset) > :where(legend, .bf-legend) {
  background: var(--bf-color-background-default);
  margin-bottom: 0;
  padding-inline: var(--bf-inline-unit);
}

${fieldStroke.owner}

/* Replaced fields keep native interaction on the form element while this
   named boundary owns the out-of-flow one-sided stroke and occupied-row end
   compensation. Unwrapped text-like fields retain a self-painted compatibility
   boundary so existing consumer markup never becomes boundaryless. */
:where(.bf-theme) :where(.bf-field-boundary) {
  border-radius: var(--bf-radius);
  display: grid;
  grid-template-areas: "field-boundary";
  inline-size: 100%;
  margin-block-end: ${inputMarginBottom};
  max-inline-size: 100%;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-field-boundary) > :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], input[type='file'], textarea, select) {
  grid-area: field-boundary;
}

:where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select) {
${typeStyles(body, { includeCase: false })}  appearance: none;
  background-color: var(--bf-color-background-inputs);
  border: 0;
  border-radius: var(--bf-radius);
  color: var(--bf-color-text-default);
  inline-size: 100%;
  max-inline-size: 100%;
  min-inline-size: 0;
  margin: 0;
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-component-inline-inset-field);
}

/* The named wrapper is the preferred anatomy. This compatibility path is
   intentionally limited to bare replaced fields and paints inside the native
   box, preserving zero layout borders and avoiding a doubled wrapped edge. */
:where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):not(:where(.bf-field-boundary *, .bf-color-control *, .bf-search-box *, .bf-search-and-filter-search-container *)) {
  --bf-native-field-stroke-color: var(--bf-color-border-high-contrast);
  box-shadow: inset 0 calc(var(--bf-border-width) * -1) 0 var(--bf-native-field-stroke-color);
  margin-block-end: ${inputMarginBottom};
}

:where(.bf-theme) :where(.bf-color-control) {
  display: grid;
  grid-template-areas: "color-control";
  inline-size: 4rem;
  margin-block-end: ${inputMarginBottom};
}

/* Native color inputs do not expose a body-text line box. This invisible
   metric strut gives their wrapper the same natural padding/border/margin
   construction as every textual control, including under browser zoom. */
:where(.bf-theme) :where(.bf-color-control)::before {
  border-block: 0;
  content: "\\00a0";
  grid-area: color-control;
  line-height: var(--bf-body-line-height);
  margin: 0;
  padding-block: var(--bf-interface-row-padding-block);
  visibility: hidden;
}

:where(.bf-theme) :where(.bf-color-control) > :where(input[type='color'].bf-color-input) {
  align-self: stretch;
  block-size: auto;
  grid-area: color-control;
  inline-size: 100%;
  margin: 0;
  min-block-size: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):hover {
  background-color: var(--bf-color-background-hover);
}

:where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):focus:not(:focus-visible) {
  outline: none;
}

:where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):focus-visible {
  background-color: var(--bf-color-background-active);
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-field-boundary) > :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], input[type='file'], textarea, select):focus-visible,
:where(.bf-theme) :where(.bf-color-control) > :where(input[type='color'].bf-color-input):focus-visible,
:where(.bf-theme) :where(.bf-search-box, .bf-search-and-filter-search-container) :where(input):focus-visible {
  outline: none;
}

/* The group ring stands for its entry. A focused action inside the group
   paints its own ring, so the group then silences its stroke instead. */
:where(.bf-theme) :where(.bf-field-boundary, .bf-color-control, .bf-search-box, .bf-search-and-filter-search-container):has(:is(input, select, textarea):focus-visible) {
  --bf-overlay-focus-layer: inset 0 0 0 0.125rem var(--bf-color-focus);
}

:where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

:where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select)[readonly] {
  background-color: var(--bf-color-background-alt);
  color: var(--bf-color-text-muted);
}

:where(.bf-theme) :where(textarea) {
  block-size: auto;
  min-block-size: calc((var(--bf-interface-row-occupied-block-size) * 2) - var(--bf-interface-row-compensation-block-end));
  resize: vertical;
}

:where(.bf-theme) :where(input[type='file']) {
${typeStyles(body, { includeCase: false })}  background: transparent;
  border: 0;
  box-shadow: none;
  color: var(--bf-color-text-default);
  margin: 0;
  max-inline-size: 100%;
  min-inline-size: 0;
  padding-block: 0;
  padding-inline: 0;
  width: 100%;
}

:where(.bf-theme) :where(input[type='file'])::file-selector-button {
${typeStyles(body, { includeCase: false })}  appearance: none;
  background: var(--bf-color-background-alt);
  border: 0;
  border-radius: var(--bf-radius);
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-border-default);
  color: var(--bf-color-text-default);
  cursor: pointer;
  margin-inline-end: var(--bf-field-gap);
  min-block-size: 0;
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-component-inline-inset-action);
}

:where(.bf-theme) :where(input[type='file'])::file-selector-button:hover {
  background: var(--bf-color-background-hover);
}

:where(.bf-theme) :where(select) {
  background-image: var(--bf-ui-icon-chevron-down);
  background-position: right var(--bf-component-inline-inset-field) center;
  background-repeat: no-repeat;
  background-size: var(--bf-icon-size-default) var(--bf-icon-size-default);
  overflow: hidden;
  padding-inline-end: calc(var(--bf-icon-size-default) + var(--bf-leading-mark-gap) + var(--bf-component-inline-inset-field));
  text-overflow: ellipsis;
  white-space: nowrap;
}

:where(.bf-theme) :where(input[type='number'], .bf-slider-input) {
  font-variant-numeric: tabular-nums;
}

/* Keep the browser-owned number stepper. A painted replacement cannot expose
   the native pointer targets, min/max handling, or platform accessibility. */
:where(.bf-theme) :where(input[type='number']) {
  appearance: auto;
}

/* Platform pickers keep their native affordance. The named boundary owns the
   component rule without replacing the browser's calendar or time controls. */
:where(.bf-theme) :where(input.bf-input:is([type='date'], [type='datetime-local'], [type='time'], [type='month'], [type='week'])) {
  appearance: auto;
  background-image: none;
}

:where(.bf-theme) :where(select:dir(rtl)) {
  background-position: left var(--bf-component-inline-inset-field) center;
}

:where(.bf-theme) :where(.bf-slider-input) {
  inline-size: 100%;
  max-inline-size: 100%;
  min-inline-size: 0;
  text-align: right;
}

:where(.bf-theme) :where(.bf-slider) > :where(.bf-field-boundary:has(> .bf-slider-input)) {
  flex: 0 1 5rem;
  inline-size: min(100%, 5rem);
  justify-self: end;
}

${fieldStroke.painter}

${focusReplacesStrokeCss(fieldBoundarySelector, ":has(:focus-visible)", "none")}

${focusReplacesStrokeCss(fieldBoundarySelector, ":has(:is(input, select, textarea):focus-visible)")}

@media (forced-colors: active) {
  :where(.bf-theme) :where(.bf-field-boundary, .bf-color-control, .bf-search-box, .bf-search-and-filter-search-container):not(:has(:is(input, select, textarea):focus-visible)) {
    outline: none;
  }

  :where(.bf-theme) :where(select) {
    appearance: auto;
    background-image: none;
  }

  /* Replaced controls cannot reliably host a generated paint pseudo. An inset
     system outline is the named all-sided native self-paint fallback; it keeps
     the compatibility path at zero layout-border width in forced colours. */
  :where(.bf-theme) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):not(:where(.bf-field-boundary *, .bf-color-control *, .bf-search-box *, .bf-search-and-filter-search-container *)) {
    border: 0;
    box-shadow: none;
    outline: var(--bf-border-width) solid CanvasText;
    outline-offset: calc(var(--bf-border-width) * -1);
  }

  :where(.bf-theme) :where(input[type='file'])::file-selector-button {
    box-shadow: none;
    outline: var(--bf-border-width) solid ButtonText;
    outline-offset: calc(var(--bf-border-width) * -1);
  }
}

:where(.bf-theme) :where(.bf-checkbox, .bf-radio) {
  display: grid;
  margin: 0;
  padding-inline-start: var(--bf-leading-mark-group-inset);
  position: relative;
}

:where(.bf-theme) :where(.bf-checkbox-input, .bf-radio-input) {
  block-size: var(--bf-control-visual-size);
  inline-size: var(--bf-control-visual-size);
  left: 0;
  margin: 0;
  opacity: 0;
  position: absolute;
  top: var(--bf-tick-box-offset);
}

:where(.bf-theme) :where(.bf-checkbox-label, .bf-radio-label) {
${typeStyles(body, { includeCase: false })}  color: var(--bf-color-text-default);
  border-block: 0;
  cursor: pointer;
  display: block;
  margin: 0 0 var(--bf-interface-row-compensation-block-end);
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline-start: var(--bf-tick-label-offset);
  position: relative;
}

:where(.bf-theme) :where(.bf-checkbox-label, .bf-radio-label)::before,
:where(.bf-theme) :where(.bf-checkbox-label, .bf-radio-label)::after {
  box-sizing: border-box;
  content: "";
  position: absolute;
}

:where(.bf-theme) :where(.bf-checkbox-label, .bf-radio-label)::before {
  background: var(--bf-color-background-default);
  block-size: var(--bf-control-visual-size);
  border: 0;
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-border-high-contrast);
  inline-size: var(--bf-control-visual-size);
  inset-inline-start: 0;
  inset-block-start: var(--bf-tick-box-offset);
}

:where(.bf-theme) :where(.bf-checkbox-label:hover, .bf-radio-label:hover)::before {
  background: var(--bf-color-background-hover);
}

/* SP-17: the check never reaches the 0.125rem focus band. At a 0.875rem box
   or smaller the check shrinks about its own centre by a share of the
   shortfall from 1rem. The step is exact: sign() is 1 or 0 at 0.875rem and
   smaller and -1 above it, so every larger box gets zero shrink and keeps
   its original geometry. */
:where(.bf-theme) :where(.bf-checkbox-label)::after {
  --_bf-check-shrink: calc((1rem - var(--bf-control-visual-size)) * clamp(0, sign(0.875rem - var(--bf-control-visual-size)) + 1, 1));
  block-size: calc((var(--bf-control-visual-size) * 0.35) - (var(--_bf-check-shrink) * 0.25));
  border-bottom: calc(var(--bf-border-width) * 2) solid var(--bf-color-background-default);
  border-left: calc(var(--bf-border-width) * 2) solid var(--bf-color-background-default);
  inline-size: calc((var(--bf-control-visual-size) * 0.6) - (var(--_bf-check-shrink) * 0.55));
  inset-inline-start: calc((var(--bf-control-visual-size) * 0.2) + (var(--_bf-check-shrink) * 0.275));
  inset-block-start: calc(var(--bf-tick-box-offset) + (var(--bf-control-visual-size) * 0.18) + (var(--bf-border-width) * 2) + (var(--_bf-check-shrink) * 0.125));
  opacity: 0;
  transform: rotate(-45deg);
}

/* The dot is the circle's own centre, left by an inset ring. The ring is a
   whole 0.125rem step (two CSS pixels, three device pixels at 1.5x), so the
   dot keeps the outer circle's parity and is centred by construction. It
   resolves on each radio, so a local visual size or stroke width applies. */
:where(.bf-theme) :where(.bf-radio-label) {
  --bf-radio-ring-size: round(nearest, calc((var(--bf-control-visual-size) - (var(--bf-control-visual-size) * 0.375) - var(--bf-border-width)) / 2), 0.125rem);
  --bf-radio-dot-size: calc(var(--bf-control-visual-size) - (var(--bf-radio-ring-size) * 2));
}

:where(.bf-theme) :where(.bf-radio-label)::before {
  border-radius: 50%;
}

:where(.bf-theme) :where(.bf-checkbox-input:checked + .bf-checkbox-label)::before {
  background: var(--bf-color-link-default);
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-link-default);
}

:where(.bf-theme) :where(.bf-checkbox-input:checked + .bf-checkbox-label)::after {
  opacity: 1;
}

:where(.bf-theme) :where(.bf-radio-input:checked + .bf-radio-label)::before {
  background: var(--bf-color-background-default);
  box-shadow: inset 0 0 0 var(--bf-radio-ring-size) var(--bf-color-link-default);
}

:where(.bf-theme) :where(.bf-checkbox-input:focus-visible + .bf-checkbox-label)::before {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-radio-input:focus-visible + .bf-radio-label)::before {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

/* The visible square or circle carries the ring, not the hidden input. */
:where(.bf-theme) :where(.bf-checkbox-input, .bf-radio-input, .bf-switch-input):focus-visible {
  outline: none;
}

:where(.bf-theme) :where(.bf-switch) {
  align-items: flex-start;
  display: inline-flex;
  gap: var(--bf-leading-mark-gap);
  position: relative;
}

:where(.bf-theme) :where(.bf-switch-input) {
  block-size: var(--bf-control-visual-size);
  inline-size: calc(var(--bf-control-visual-size) * 2);
  inset-block-start: var(--bf-switch-track-offset);
  inset-inline-start: 0;
  margin: 0;
  opacity: 0;
  position: absolute;
}

:where(.bf-theme) :where(.bf-switch-slider) {
  background: var(--bf-color-border-high-contrast);
  block-size: var(--bf-control-visual-size);
  border-radius: var(--bf-control-visual-size);
  display: inline-block;
  flex: none;
  inline-size: calc(var(--bf-control-visual-size) * 2);
  inset-block-start: var(--bf-switch-track-offset);
  position: relative;
}

:where(.bf-theme) :where(.bf-switch-slider)::before {
  background: var(--bf-color-background-default);
  block-size: var(--bf-control-visual-size);
  box-sizing: border-box;
  border: 0;
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-border-high-contrast);
  border-radius: 50%;
  content: "";
  inline-size: var(--bf-control-visual-size);
  inset-block-start: 0;
  inset-inline-start: 0;
  position: absolute;
  transition: transform 160ms ease;
}

:where(.bf-theme) :where(.bf-switch-input:checked + .bf-switch-slider) {
  background: var(--bf-color-link-default);
}

:where(.bf-theme) :where(.bf-switch-input:checked + .bf-switch-slider)::before {
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-link-default);
  transform: translateX(100%);
}

:where(.bf-theme) :where(.bf-switch-input:focus-visible + .bf-switch-slider) {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-switch-input:disabled + .bf-switch-slider) {
  opacity: 0.6;
}

:where(.bf-theme) :where(.bf-switch-label) {
${typeStyles(body, { includeCase: false })}  color: var(--bf-color-text-default);
  border-block: 0;
  cursor: pointer;
  display: inline-block;
  margin: 0 0 var(--bf-interface-row-compensation-block-end);
  padding-block: var(--bf-interface-row-padding-block);
}

:where(.bf-theme) :where(.bf-validation-message) {
${typeStyles(body, { includeCase: false })}  border-block: 0;
  color: var(--bf-color-text-muted);
  margin: 0 0 var(--bf-interface-row-compensation-block-end);
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline-start: calc(var(--bf-leading-mark-group-inset) + var(--bf-leading-mark-offset));
  position: relative;
}

:where(.bf-theme) :where(.bf-validation-message)::before {
  background: var(--bf-color-border-information);
  block-size: calc(var(--bf-control-visual-size) * 0.5);
  border-radius: 50%;
  content: "";
  inline-size: calc(var(--bf-control-visual-size) * 0.5);
  inset-block-start: ${alignedVisualStart(bodyLineHeight, "(var(--bf-control-visual-size) * 0.5)", bodySelectedStartNudge)};
  inset-inline-start: var(--bf-leading-mark-group-inset);
  position: absolute;
}

:where(.bf-theme) :where(.is-caution, .bf-validation.is-caution) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select) {
  --bf-native-field-stroke-color: var(--bf-color-border-caution);
  background-color: var(--bf-color-background-caution-default);
}

:where(.bf-theme) :where(.is-caution, .bf-validation.is-caution) :where(.bf-field-boundary, .bf-search-box, .bf-search-and-filter-search-container) {
  --bf-stroke-color: var(--bf-color-border-caution);
}

:where(.bf-theme) :where(.is-caution, .bf-validation.is-caution) :where(.bf-input, input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):hover {
  background-color: var(--bf-color-background-caution-hover);
}

:where(.bf-theme) :where(.is-caution, .bf-validation.is-caution) :where(.bf-input, input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):focus-visible {
  background-color: var(--bf-color-background-caution-active);
}

:where(.bf-theme) :where(.is-caution, .bf-validation.is-caution) :where(.bf-validation-message) {
  color: var(--bf-color-border-caution);
}

:where(.bf-theme) :where(.is-caution, .bf-validation.is-caution) :where(.bf-validation-message)::before {
  background: var(--bf-color-border-caution);
}

:where(.bf-theme) :where(.is-error, .bf-validation.is-error) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select) {
  --bf-native-field-stroke-color: var(--bf-color-border-negative);
  background-color: var(--bf-color-background-negative-default);
}

:where(.bf-theme) :where(.is-error, .bf-validation.is-error) :where(.bf-field-boundary, .bf-search-box, .bf-search-and-filter-search-container) {
  --bf-stroke-color: var(--bf-color-border-negative);
}

:where(.bf-theme) :where(.is-error, .bf-validation.is-error) :where(.bf-input, input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):hover {
  background-color: var(--bf-color-background-negative-hover);
}

:where(.bf-theme) :where(.is-error, .bf-validation.is-error) :where(.bf-input, input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):focus-visible {
  background-color: var(--bf-color-background-negative-active);
}

:where(.bf-theme) :where(.is-error, .bf-validation.is-error) :where(.bf-validation-message) {
  color: var(--bf-color-border-negative);
}

:where(.bf-theme) :where(.is-error, .bf-validation.is-error) :where(.bf-validation-message)::before {
  background: var(--bf-color-border-negative);
}

:where(.bf-theme) :where(.is-success, .bf-validation.is-success) :where(.bf-input, input:not([type]), input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select) {
  --bf-native-field-stroke-color: var(--bf-color-border-positive);
  background-color: var(--bf-color-background-positive-default);
}

:where(.bf-theme) :where(.is-success, .bf-validation.is-success) :where(.bf-field-boundary, .bf-search-box, .bf-search-and-filter-search-container) {
  --bf-stroke-color: var(--bf-color-border-positive);
}

:where(.bf-theme) :where(.is-success, .bf-validation.is-success) :where(.bf-input, input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):hover {
  background-color: var(--bf-color-background-positive-hover);
}

:where(.bf-theme) :where(.is-success, .bf-validation.is-success) :where(.bf-input, input[type='text'], input[type='number'], input[type='search'], input[type='password'], input[type='email'], input[type='url'], textarea, select):focus-visible {
  background-color: var(--bf-color-background-positive-active);
}

:where(.bf-theme) :where(.is-success, .bf-validation.is-success) :where(.bf-validation-message) {
  color: var(--bf-color-border-positive);
}

:where(.bf-theme) :where(.is-success, .bf-validation.is-success) :where(.bf-validation-message)::before {
  background: var(--bf-color-border-positive);
}

:where(.bf-theme) :where(.bf-slider) {
  align-items: flex-start;
  column-gap: var(--bf-element-gap-inline);
  display: inline-flex;
  flex-wrap: nowrap;
  inline-size: 100%;
  max-inline-size: 100%;
  min-inline-size: 0;
  row-gap: var(--bf-field-gap);
}

:where(.bf-theme) :where(.bf-slider.is-stacked),
:where(.bf-theme) :where(.bf-field.is-range.is-stacked) :where(.bf-slider) {
  align-items: stretch;
  display: grid;
  gap: var(--bf-field-gap);
  grid-template-columns: minmax(0, 1fr);
}

:where(.bf-theme) :where(.bf-slider) :where(input[type='range']) {
  align-self: flex-start;
  flex: 1 1 8rem;
  inline-size: 100%;
  min-inline-size: 0;
}

:where(.bf-theme) :where(input[type='range']) {
  appearance: none;
  background: linear-gradient(
    to right,
    var(--bf-color-link-default) 0,
    var(--bf-color-link-default) var(--bf-slider-fill-percent, 0%),
    var(--bf-color-border-default) var(--bf-slider-fill-percent, 0%),
    var(--bf-color-border-default) 100%
  );
  block-size: var(--bf-slider-track-size);
  border: 0;
  border-radius: var(--bf-baseline);
  margin: 0;
  padding: 0;
  position: relative;
  inset-block-start: var(--bf-slider-track-offset);
}

/* A composite slider's numeric field owns the shared occupied row. Stretching
   the track within that real sibling height avoids a second nominal-height
   calculation that can diverge when rem borders are rasterised under zoom. */
:where(.bf-theme) :where(.bf-slider:not(.is-stacked)):not(:where(.bf-field.is-range.is-stacked) :where(.bf-slider)) > :where(input[type='range']) {
  --bf-slider-composite-track-offset: calc(var(--bf-interface-row-content-offset-block-start) + ((var(--bf-interface-row-line-height) - var(--bf-slider-track-size)) / 2));
  --bf-slider-track-center-adjustment: calc(var(--bf-slider-composite-track-offset) - ((var(--bf-slider-row-block-size) - var(--bf-slider-track-size)) / 2));
  align-self: stretch;
  background-position: center var(--bf-slider-composite-track-offset);
  background-repeat: no-repeat;
  background-size: 100% var(--bf-slider-track-size);
  block-size: auto;
  inset-block-start: 0;
  margin-block: 0;
}

:where(.bf-theme) :where(.bf-slider:not(.is-stacked)):not(:where(.bf-field.is-range.is-stacked) :where(.bf-slider)) > :where(input[type='range'])::-webkit-slider-runnable-track {
  transform: translateY(var(--bf-slider-track-center-adjustment));
}

:where(.bf-theme) :where(.bf-slider:not(.is-stacked)):not(:where(.bf-field.is-range.is-stacked) :where(.bf-slider)) > :where(input[type='range'])::-moz-range-track,
:where(.bf-theme) :where(.bf-slider:not(.is-stacked)):not(:where(.bf-field.is-range.is-stacked) :where(.bf-slider)) > :where(input[type='range'])::-moz-range-progress,
:where(.bf-theme) :where(.bf-slider:not(.is-stacked)):not(:where(.bf-field.is-range.is-stacked) :where(.bf-slider)) > :where(input[type='range'])::-moz-range-thumb {
  transform: translateY(var(--bf-slider-track-center-adjustment));
}

:where(.bf-theme) :where(.bf-slider.is-stacked, .bf-field.is-range.is-stacked .bf-slider) :where(input[type='range']) {
  background-position: center;
  background-repeat: no-repeat;
  background-size: 100% var(--bf-slider-track-size);
  block-size: var(--bf-slider-row-block-size);
  inset-block-start: 0;
}

/* The thumb is the keyboard stop's visible owner and carries the ring. */
:where(.bf-theme) :where(input[type='range']):focus {
  outline: none;
}

:where(.bf-theme) :where(input[type='range'])::-webkit-slider-runnable-track {
  background: transparent;
  block-size: var(--bf-slider-track-size);
  border-radius: var(--bf-baseline);
}

:where(.bf-theme) :where(input[type='range'])::-webkit-slider-thumb {
  appearance: none;
  background: var(--bf-color-background-default);
  border: 0;
  block-size: var(--bf-control-visual-size);
  border-radius: 50%;
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-border-high-contrast), 0 0 calc(var(--bf-control-visual-size) * 0.25) 0.0625rem rgba(0, 0, 0, 0.2);
  inline-size: var(--bf-control-visual-size);
  margin-top: calc((var(--bf-slider-track-size) - var(--bf-control-visual-size)) / 2);
}

:where(.bf-theme) :where(input[type='range']):focus-visible::-webkit-slider-thumb {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(input[type='range'])::-moz-range-track {
  background: var(--bf-color-border-default);
  block-size: var(--bf-slider-track-size);
  border-radius: var(--bf-baseline);
}

:where(.bf-theme) :where(input[type='range'])::-moz-range-progress {
  background: var(--bf-color-link-default);
  block-size: var(--bf-slider-track-size);
  border-radius: var(--bf-baseline);
}

:where(.bf-theme) :where(input[type='range'])::-moz-range-thumb {
  background: var(--bf-color-background-default);
  border: 0;
  block-size: var(--bf-control-visual-size);
  border-radius: 50%;
  box-shadow: inset 0 0 0 var(--bf-border-width) var(--bf-color-border-high-contrast), 0 0 calc(var(--bf-control-visual-size) * 0.25) 0.0625rem rgba(0, 0, 0, 0.2);
  inline-size: var(--bf-control-visual-size);
}

:where(.bf-theme) :where(input[type='range'])::-moz-focus-outer {
  border: 0;
}

:where(.bf-theme) :where(input[type='range']):focus-visible::-moz-range-thumb {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

@media (forced-colors: active) {
  :where(.bf-theme) :where(fieldset, .bf-fieldset) {
    box-shadow: none;
    outline: var(--bf-border-width) solid CanvasText;
    outline-offset: calc(var(--bf-border-width) * -1);
  }

  :where(.bf-theme) :where(.bf-checkbox-label, .bf-radio-label)::before,
  :where(.bf-theme) :where(.bf-switch-slider)::before {
    border: 0;
    box-shadow: none;
    outline: var(--bf-border-width) solid CanvasText;
    outline-offset: calc(var(--bf-border-width) * -1);
  }

  :where(.bf-theme) :where(input[type='range'])::-webkit-slider-thumb {
    border: 0;
    box-shadow: none;
    outline: var(--bf-border-width) solid CanvasText;
    outline-offset: calc(var(--bf-border-width) * -1);
  }

  :where(.bf-theme) :where(input[type='range'])::-moz-range-thumb {
    border: 0;
    box-shadow: none;
    outline: var(--bf-border-width) solid CanvasText;
    outline-offset: calc(var(--bf-border-width) * -1);
  }

  :where(.bf-theme) :where(.bf-checkbox-input:focus-visible + .bf-checkbox-label, .bf-radio-input:focus-visible + .bf-radio-label)::before {
    outline: 0.125rem solid Highlight;
    outline-offset: -0.125rem;
  }
}

${iconCss()}

${buttonActionsCss({ bodyTypeStyles, buttonMarginBottom })}

${nestedControlsCss()}

${ctaFigureAspectCss()}

${editorialContentCss({ noticeTitleTypeStyles: typeStyles(h4, { includeCase: false }) })}

${staticContentPortsCss()}

${interactiveFeedbackCss()}

${interactiveTablesCss()}

${logoMediaCss()}

${linkedLogoSiteLayoutCss()}

${sitesFoundationCss()}

${sitesEditorialPortsCss()}

${sitesRichListsCss()}

${panelCss({
  bodyTypeStyles,
  h4TypeStyles: typeStyles(h4, { includeCase: false })
})}

${cardsOptionsCss({
  bodyTypeStyles
})}

${contentCardCss()}

${tabsChoiceBreadcrumbsCss({
  bodyCaseTypeStyles: typeStyles(body),
  bodyTypeStyles,
  buttonMarginBottom,
})}

${tabSectionCss()}

${articlePaginationCss({
  bodyCaseTypeStyles: typeStyles(body),
  titleTypeStyles: typeStyles(h5, { includeCase: false })
})}

${listCss({ bodyTypeStyles })}

:where(.bf-theme) :where(.bf-skip-link) {
${typeStyles(body, { includeCase: false })}  background: var(--bf-color-background-alt);
  color: var(--bf-color-link-default);
  display: block;
  inset-inline-start: -62.4375rem;
  max-inline-size: calc(100vw - (var(--bf-inline-unit) * 2));
  position: absolute;
  text-decoration: none;
  top: -62.4375rem;
}

:where(.bf-theme) :where(.bf-skip-link:hover) {
  text-decoration: underline;
}

:where(.bf-theme) :where(.bf-skip-link:focus, .bf-skip-link:focus-visible) {
  inset-inline-start: var(--bf-inline-unit);
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
  padding-block: calc(var(--bf-baseline) * 1.5);
  padding-inline: var(--bf-component-inline-inset-action);
  position: fixed;
  top: calc(var(--bf-baseline) * 0.5);
  z-index: 999999;
}

${tableCss({
  bodyLineHeight,
  bodyTypeStyles,
  tableDensityScopes
})}

${chipBadgeStatusCss({
  bodyCaseTypeStyles: typeStyles(body),
  bodyTypeStyles,
  indicatorLineHeight: `var(--_bf-indicator-line-height, ${body.lineHeight})`,
  indicatorTypeStyles,
  tableDensityScopes,
})}

:where(.bf-theme) :where(.bf-chip-dismiss, .bf-search-box-reset, .bf-search-and-filter-clear) {
  appearance: none;
  background: transparent;
  border: 0;
  color: var(--bf-color-text-default);
  cursor: pointer;
  flex: 0 0 auto;
  margin: 0;
  padding: 0;
  position: relative;
  text-indent: -624.9375rem;
}

:where(.bf-theme) :where(.bf-chip-dismiss) {
  align-self: center;
  block-size: var(--bf-icon-size-default);
  inline-size: var(--bf-icon-size-default);
  z-index: 1;
}

:where(.bf-theme) :where(.bf-chip, .bf-chip.is-positive, .bf-chip.is-caution, .bf-chip.is-negative, .bf-chip.is-information):has(> .bf-chip-dismiss) {
  column-gap: var(--bf-leading-mark-gap);
}

:where(.bf-theme) :where(.bf-chip-dismiss, .bf-search-box-reset, .bf-search-and-filter-clear)::before {
  background: currentColor;
  block-size: var(--bf-icon-size-default);
  content: "";
  inline-size: var(--bf-icon-size-default);
  left: 50%;
  mask-image: var(--bf-ui-icon-close);
  mask-position: center;
  mask-repeat: no-repeat;
  mask-size: var(--bf-icon-size-default) var(--bf-icon-size-default);
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  -webkit-mask-image: var(--bf-ui-icon-close);
  -webkit-mask-position: center;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-size: var(--bf-icon-size-default) var(--bf-icon-size-default);
}

:where(.bf-theme) :where(.bf-chip-dismiss)::after {
  content: "";
  inset: 50% auto auto 50%;
  min-block-size: var(--bf-pointer-target-minimum);
  min-inline-size: var(--bf-pointer-target-minimum);
  pointer-events: auto;
  position: absolute;
  transform: translate(-50%, -50%);
}

@media (forced-colors: active) {
  :where(.bf-theme) :where(.bf-chip-dismiss, .bf-search-box-reset, .bf-search-and-filter-clear)::before {
    background: CanvasText;
    forced-color-adjust: none;
  }
}


${searchBoxAndFilterCss({
  bodySelectedStartNudge,
  bodyTypeStyles,
  inputMarginBottom,
})}

${controlRowCss()}

${listTreeCss({ bodyTypeStyles })}

${legacyNavigationCss({
  bodySemiboldTypeStyles: typeStyles(body, { fontWeight: 600, includeCase: false }),
  bodyTypeStyles,
  buttonMarginBottom
})}

:where(.bf-theme) :where(.bf-contextual-menu, .bf-contextual-menu.is-left, .bf-contextual-menu.is-center) {
  display: inline-block;
  margin: 0;
  position: relative;
  vertical-align: top;
}

:where(.bf-theme) :where(.bf-contextual-menu-dropdown) {
  --bf-overlay-elevation-layer: 0 0.75rem 2rem rgba(0, 0, 0, 0.28);
  background: var(--bf-color-background-default);
  border: 0;
  box-shadow: none;
  display: none;
  list-style: none;
  margin: 0;
  max-inline-size: 21rem;
  min-inline-size: 10rem;
  padding: 0;
  position: absolute;
  right: 0;
  top: 100%;
  width: fit-content;
  z-index: 9;
}

/* Menu rows touch; the intrinsic menu block closes to the grid once. */
:where(.bf-theme) :where(.bf-contextual-menu-dropdown[aria-hidden='false']) {
  block-size: calc-size(max-content, round(up, size, var(--bf-baseline)));
}

:where(.bf-theme) :where(.bf-contextual-menu-dropdown[aria-hidden='false']) {
  display: block;
}

:where(.bf-theme) :where(.bf-contextual-menu.is-left) :where(.bf-contextual-menu-dropdown) {
  left: 0;
  right: auto;
}

:where(.bf-theme) :where(.bf-contextual-menu.is-center) :where(.bf-contextual-menu-dropdown) {
  left: 50%;
  right: auto;
  transform: translateX(-50%);
}

:where(.bf-theme) :where(.bf-contextual-menu-group) {
  display: flow-root;
}

:where(.bf-theme) :where(.bf-contextual-menu-group) + :where(.bf-contextual-menu-group) {
  box-shadow: none;
}

:where(.bf-theme) :where(.bf-contextual-menu-link) {
${typeStyles(body, { includeCase: false })}  background: transparent;
  border: 0;
  clear: both;
  color: var(--bf-color-text-default);
  cursor: pointer;
  display: block;
  margin: 0 0 var(--bf-interface-row-compensation-block-end);
  overflow: hidden;
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-component-inline-inset-action);
  text-align: left;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
  width: 100%;
}

:where(.bf-theme) :where(.bf-contextual-menu-dropdown) :where(.bf-contextual-menu-link) {
  margin-block-end: 0;
}

:where(.bf-theme) :where(.bf-contextual-menu-link):visited {
  color: var(--bf-color-text-default);
}

:where(.bf-theme) :where(.bf-contextual-menu-link):hover {
  background: var(--bf-color-background-hover);
  text-decoration: none;
}

:where(.bf-theme) :where(.bf-contextual-menu-link):active {
  background: var(--bf-color-background-active);
}

:where(.bf-theme) :where(.bf-contextual-menu-link):focus:not(:focus-visible) {
  outline: none;
}

:where(.bf-theme) :where(.bf-contextual-menu-link):focus-visible {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-contextual-menu-link.is-disabled, .bf-contextual-menu-link[disabled]) {
  color: var(--bf-color-text-muted);
  cursor: default;
  pointer-events: none;
}

${contextualMenuStroke.painter}
${contextualMenuGroupStroke.painter}

:where(.bf-theme) :where(.bf-tooltip) {
  --bf-tooltip-arrow-size: calc(var(--bf-baseline) * 0.5);
  --bf-tooltip-arrow-offset-inline: calc(var(--bf-tooltip-arrow-size) * 1.5);
  display: inline-flex;
  position: relative;
  text-decoration: inherit;
}

:where(.bf-theme) :where(.bf-tooltip.is-detached) {
  display: inline-grid;
  gap: var(--bf-field-gap);
  position: relative;
}

:where(.bf-theme) :where(.bf-tooltip-message) {
  --bf-overlay-elevation-layer: 0 0.75rem 2rem rgba(0, 0, 0, 0.24);
  background-color: var(--bf-color-background-alt);
  box-shadow: none;
  color: var(--bf-color-text-default);
  display: flow-root;
  inline-size: max-content;
  inset-inline-start: 0;
  margin: 0;
  max-inline-size: min(20rem, calc(100vw - (var(--bf-baseline) * 4)));
  opacity: 0;
  padding-block: var(--bf-surface-compact-inset-block);
  padding-inline: var(--bf-surface-compact-inset-inline);
  pointer-events: none;
  position: absolute;
  top: 100%;
  transform: translateY(var(--bf-baseline));
  visibility: hidden;
  white-space: normal;
  z-index: 12;
}

:where(.bf-theme) :where(.bf-tooltip-text) {
${typeStyles(body, { includeCase: false })}  display: block;
  margin: 0 0 var(--bf-body-margin-bottom);
  padding-block-end: 0;
  padding-block-start: ${bodySelectedStartNudge};
}

:where(.bf-theme) :where(.bf-tooltip):is(:hover, :focus-within) > :where(.bf-tooltip-message),
:where(.bf-theme) :where(.bf-tooltip.is-detached) > :where(.bf-tooltip-message) {
  opacity: 1;
  visibility: visible;
}

:where(.bf-theme) :where(.bf-tooltip-message)::before {
  block-size: 0;
  border-bottom: var(--bf-tooltip-arrow-size) solid var(--bf-color-background-alt);
  border-inline: var(--bf-tooltip-arrow-size) solid transparent;
  bottom: 100%;
  content: "";
  inline-size: 0;
  inset-inline-start: var(--bf-tooltip-arrow-offset-inline);
  position: absolute;
}

:where(.bf-theme) :where(.bf-tooltip.is-detached) > :where(.bf-tooltip-message) {
  inset-inline-start: auto;
  pointer-events: auto;
  position: relative;
  top: auto;
  transform: none;
}

:where(.bf-theme) :where(.bf-tooltip.is-detached) > :where(.bf-tooltip-message)::before {
  content: none;
}

:where(.bf-theme) :where(.bf-tooltip.is-btm-center) > :where(.bf-tooltip-message) {
  inset-inline-start: 50%;
  transform: translate(-50%, var(--bf-baseline));
}

:where(.bf-theme) :where(.bf-tooltip.is-btm-center) > :where(.bf-tooltip-message)::before {
  inset-inline-start: 50%;
  transform: translateX(-50%);
}

:where(.bf-theme) :where(.bf-tooltip.is-btm-right) > :where(.bf-tooltip-message) {
  inset-inline-end: 0;
  inset-inline-start: auto;
}

:where(.bf-theme) :where(.bf-tooltip.is-btm-right) > :where(.bf-tooltip-message)::before {
  inset-inline-end: var(--bf-tooltip-arrow-offset-inline);
  inset-inline-start: auto;
}

:where(.bf-theme) :where(.bf-tooltip.is-top-left, .bf-tooltip.is-top-center, .bf-tooltip.is-top-right) > :where(.bf-tooltip-message) {
  bottom: 100%;
  top: auto;
  transform: translateY(calc(var(--bf-baseline) * -1));
}

:where(.bf-theme) :where(.bf-tooltip.is-top-left, .bf-tooltip.is-top-center, .bf-tooltip.is-top-right) > :where(.bf-tooltip-message)::before {
  border-bottom: 0;
  border-inline: var(--bf-tooltip-arrow-size) solid transparent;
  border-top: var(--bf-tooltip-arrow-size) solid var(--bf-color-background-alt);
  bottom: auto;
  top: 100%;
}

:where(.bf-theme) :where(.bf-tooltip.is-top-center) > :where(.bf-tooltip-message) {
  inset-inline-start: 50%;
  transform: translate(-50%, calc(var(--bf-baseline) * -1));
}

:where(.bf-theme) :where(.bf-tooltip.is-top-center) > :where(.bf-tooltip-message)::before {
  inset-inline-start: 50%;
  transform: translateX(-50%);
}

:where(.bf-theme) :where(.bf-tooltip.is-top-right) > :where(.bf-tooltip-message) {
  inset-inline-end: 0;
  inset-inline-start: auto;
}

:where(.bf-theme) :where(.bf-tooltip.is-top-right) > :where(.bf-tooltip-message)::before {
  inset-inline-end: var(--bf-tooltip-arrow-offset-inline);
  inset-inline-start: auto;
}

${tooltipMessageStroke.painter}

${paginationStroke}

:where(.bf-theme) :where(nav.bf-pagination) {
  display: block;
}

:where(.bf-theme) :where(.bf-pagination-items) {
  align-items: flex-start;
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  gap: var(--bf-field-gap);
  list-style: none;
  margin: 0;
  min-inline-size: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-pagination-item) {
  align-items: flex-start;
  display: flex;
  margin: 0;
  min-inline-size: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-pagination-item.is-truncation) {
${typeStyles(body, { includeCase: false })}  color: var(--bf-color-text-muted);
  border-block: 0;
  margin-block-end: var(--bf-interface-row-compensation-block-end);
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-inline-unit);
}

:where(.bf-theme) :where(.bf-pagination-link, .bf-pagination-link.is-previous, .bf-pagination-link.is-next) {
${typeStyles(body, { includeCase: false })}  align-items: center;
  background-color: var(--bf-color-background-default);
  border: 0;
  border-radius: var(--bf-radius);
  color: var(--bf-color-text-default);
  cursor: pointer;
  display: inline-flex;
  gap: var(--bf-leading-mark-gap);
  justify-content: center;
  margin-bottom: ${buttonMarginBottom};
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-component-inline-inset-action);
  text-align: center;
  text-decoration: none;
}

:where(.bf-theme) :where(.bf-pagination-link:not(.is-previous):not(.is-next)) {
  min-inline-size: var(--bf-square-block-size);
  padding-inline: 0;
}

:where(.bf-theme) :where(.bf-pagination-link:hover, .bf-pagination-link.is-previous:hover, .bf-pagination-link.is-next:hover) {
  background-color: var(--bf-color-background-hover);
}

:where(.bf-theme) :where(.bf-pagination-link:focus:not(:focus-visible), .bf-pagination-link.is-previous:focus:not(:focus-visible), .bf-pagination-link.is-next:focus:not(:focus-visible)) {
  --bf-overlay-focus-layer: 0 0 0 0 transparent;
  outline: none;
}

:where(.bf-theme) :where(.bf-pagination-link:focus-visible, .bf-pagination-link.is-previous:focus-visible, .bf-pagination-link.is-next:focus-visible) {
  --bf-overlay-focus-layer: inset 0 0 0 0.125rem var(--bf-color-focus);
  outline: none;
}

:where(.bf-theme) :where(.bf-pagination-link.is-active, .bf-pagination-link[aria-current='page'], .bf-pagination-link[aria-current='true']) {
  background-color: var(--bf-color-background-active);
}

:where(.bf-theme) :where(.bf-pagination-link.is-previous, .bf-pagination-link.is-next)::before {
  background-image: var(--bf-ui-icon-chevron-down);
  background-position: center;
  background-repeat: no-repeat;
  background-size: var(--bf-icon-size-default) var(--bf-icon-size-default);
  block-size: var(--bf-icon-size-default);
  content: "";
  display: inline-block;
  inline-size: var(--bf-icon-size-default);
}

:where(.bf-theme) :where(.bf-pagination-link.is-previous)::before {
  transform: rotate(90deg);
}

:where(.bf-theme) :where(.bf-pagination-link.is-next)::before {
  order: 2;
  transform: rotate(-90deg);
}

:where(.bf-theme) :where(.bf-pagination-link.is-disabled, .bf-pagination-link.is-previous.is-disabled, .bf-pagination-link.is-next.is-disabled, .bf-pagination-link[aria-disabled='true'], .bf-pagination-link.is-previous[aria-disabled='true'], .bf-pagination-link.is-next[aria-disabled='true']) {
  cursor: not-allowed;
  opacity: 0.5;
  pointer-events: none;
}


:where(.bf-theme) :where(.bf-accordion) {
  display: grid;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-accordion-list) {
  list-style: none;
  margin: 0;
  padding: 0;
}

:where(.bf-theme) :where(.bf-accordion-group) {
  position: relative;
}

:where(.bf-theme) :where(.bf-accordion-group) + :where(.bf-accordion-group)::after {
  background-color: var(--bf-color-border-default);
  block-size: var(--bf-border-width);
  content: "";
  inset-inline: 0;
  position: absolute;
  top: 0;
}

:where(.bf-theme) :where(.bf-accordion-heading) {
  margin-bottom: 0;
}

:where(.bf-theme) :where(.bf-accordion-tab) {
${typeStyles(body, { includeCase: false })}  align-items: center;
  appearance: none;
  background: transparent;
  border: 0;
  border-block: 0;
  color: var(--bf-color-text-default);
  cursor: pointer;
  display: flex;
  gap: var(--bf-disclosure-gap);
  inline-size: 100%;
  justify-content: flex-start;
  margin-block-end: var(--bf-interface-row-compensation-block-end);
  padding-block: var(--bf-interface-row-padding-block);
  padding-inline: var(--bf-disclosure-group-inset) 0;
  text-align: left;
}

:where(.bf-theme) :where(.bf-accordion-tab):focus:not(:focus-visible) {
  outline: none;
}

:where(.bf-theme) :where(.bf-accordion-tab):focus-visible {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-accordion-tab)::before {
  background-image: var(--bf-ui-icon-chevron-down);
  background-position: center;
  background-repeat: no-repeat;
  background-size: var(--bf-disclosure-icon-inline-size) var(--bf-disclosure-icon-inline-size);
  block-size: var(--bf-disclosure-icon-inline-size);
  content: "";
  display: inline-block;
  flex: none;
  inline-size: var(--bf-disclosure-icon-inline-size);
  transform: translateY(var(--bf-disclosure-icon-optical-offset-block));
  transition: transform 120ms ease;
}

:where(.bf-theme) :where(.bf-accordion-tab[aria-expanded='false'])::before {
  transform: translateY(var(--bf-disclosure-icon-optical-offset-block)) rotate(-90deg);
}

:where(.bf-theme) :where(.bf-accordion-panel) {
  margin: 0;
  overflow: hidden;
  padding-block-start: var(--bf-baseline);
  padding-inline-start: var(--bf-component-inline-inset-continuation);
}

:where(.bf-theme) :where(.bf-accordion-panel[aria-hidden='true']) {
  block-size: 0;
  opacity: 0;
  padding-block-start: 0;
  visibility: hidden;
}

:where(.bf-theme) :where(.bf-accordion-panel[aria-hidden='false']) {
  block-size: auto;
  opacity: 1;
  visibility: visible;
}

:where(.bf-theme) :where(.bf-modal) {
  background: transparent;
  border: 0;
  inset: 0;
  margin: auto;
  max-inline-size: min(calc(100vw - (var(--bf-page-margin) * 2)), 36rem);
  padding: 0;
}

:where(.bf-theme) :where(.bf-modal.is-workflow) {
  --bf-modal-workflow-viewport-gap: calc(var(--bf-page-margin) * 2);
  --bf-modal-workflow-max-inline-size: 42rem;
  --bf-modal-workflow-min-inline-size: 32rem;
  --bf-modal-workflow-max-block-size: 40rem;
  --bf-modal-workflow-min-block-size: 24rem;
  block-size: min(calc(100dvh - var(--bf-modal-workflow-viewport-gap)), var(--bf-modal-workflow-max-block-size));
  inline-size: min(calc(100vw - var(--bf-modal-workflow-viewport-gap)), var(--bf-modal-workflow-max-inline-size));
  max-block-size: calc(100dvh - var(--bf-modal-workflow-viewport-gap));
  max-inline-size: calc(100vw - var(--bf-modal-workflow-viewport-gap));
  min-block-size: min(calc(100dvh - var(--bf-modal-workflow-viewport-gap)), var(--bf-modal-workflow-min-block-size));
  min-inline-size: min(calc(100vw - var(--bf-modal-workflow-viewport-gap)), var(--bf-modal-workflow-min-inline-size));
  overflow: hidden;
}

:where(.bf-theme) :where(.bf-modal.is-workflow.is-resizable) {
  resize: both;
}

:where(.bf-theme) :where(.bf-modal)::backdrop {
  background: var(--bf-color-background-overlay);
}

:where(.bf-theme) :where(.bf-modal-dialog) {
  background: var(--bf-color-background-default);
  border: 0;
  display: grid;
  gap: var(--bf-section-space-shallow);
  padding-block: var(--bf-panel-padding-block);
  padding-inline: var(--bf-page-margin);
}

:where(.bf-theme) :where(.bf-modal.is-workflow > .bf-modal-dialog) {
  block-size: 100%;
  grid-template-rows: auto minmax(0, 1fr) auto;
  inline-size: 100%;
  min-block-size: 0;
  overflow: hidden;
}

:where(.bf-theme) :where(.bf-modal-header, .bf-modal-body, .bf-modal-footer) {
  padding: 0;
}

:where(.bf-theme) :where(.bf-modal-header) {
  align-items: start;
  border: 0;
  display: flex;
  column-gap: var(--bf-element-gap-inline);
  row-gap: var(--bf-field-gap);
  justify-content: space-between;
}

:where(.bf-theme) :where(.bf-modal-body) {
  padding: 0;
}

:where(.bf-theme) :where(.bf-modal.is-workflow) :where(.bf-modal-header, .bf-modal-footer) {
  background: var(--bf-color-background-default);
}

:where(.bf-theme) :where(.bf-modal.is-workflow) :where(.bf-modal-body) {
  min-block-size: 0;
  overflow: auto;
  overscroll-behavior: contain;
}

:where(.bf-theme) :where(.bf-modal-title) {
${typeStyles(h4, { includeCase: false })}  margin: 0 0 var(--bf-h4-margin-bottom);
  padding-block-end: 0;
  padding-block-start: var(--bf-h4-nudge-start);
}

:where(.bf-theme) :where(.bf-modal-footer) {
  align-items: start;
  border: 0;
  column-gap: var(--bf-element-gap-inline);
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  row-gap: var(--bf-field-gap);
}

:where(.bf-theme) :where(.bf-modal-close) {
${typeStyles(body, { includeCase: false })}  appearance: none;
  background: transparent;
  border: 0;
  color: var(--bf-color-text-default);
  cursor: pointer;
  padding: 0;
}

${modalDialogStroke.painter}
${modalHeaderStroke.painter}
${modalFooterStroke.painter}

:where(.bf-theme) :where(.bf-code-snippet) {
  display: grid;
  gap: 0;
  margin: 0;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-code-snippet.is-bordered) {
  box-shadow: none;
}

:where(.bf-theme) :where(.bf-code-snippet-header) {
  align-items: start;
  background: var(--bf-color-background-active);
  box-shadow: none;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-code-snippet-header.is-stacked) {
  flex-direction: column;
}

:where(.bf-theme) :where(.bf-code-snippet-title) {
${typeStyles(h6, { includeCase: false })}  color: var(--bf-color-text-default);
  flex: 1 1 14rem;
  margin: 0;
  overflow-wrap: anywhere;
  padding-block: var(--bf-panel-padding-block);
  padding-inline: var(--bf-component-inline-inset-continuation);
}

:where(.bf-theme) :where(.bf-code-snippet-dropdowns) {
  display: flex;
  flex: 1 0 auto;
  flex-wrap: wrap;
  justify-content: flex-end;
  margin-inline-start: auto;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-code-snippet-header.is-stacked) :where(.bf-code-snippet-dropdowns) {
  justify-content: stretch;
  margin-inline-start: 0;
  box-shadow: none;
  width: 100%;
}

:where(.bf-theme) :where(.bf-code-snippet-dropdown) {
${typeStyles(body, { includeCase: false })}  appearance: none;
  background: transparent;
  border: 0;
  color: var(--bf-color-text-default);
  cursor: pointer;
  margin: 0;
  min-block-size: calc(${bodyLineHeight} + (var(--bf-panel-padding-block) * 2));
  min-inline-size: 0;
  padding-block: var(--bf-panel-padding-block);
  padding-inline: var(--bf-component-inline-inset-action);
  text-align: start;
}

:where(.bf-theme) :where(.bf-code-snippet-dropdown) + :where(.bf-code-snippet-dropdown) {
  box-shadow: none;
}

:where(.bf-theme) :where(.bf-code-snippet-dropdown):focus:not(:focus-visible) {
  outline: none;
}

:where(.bf-theme) :where(.bf-code-snippet-dropdown):focus-visible {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-code-snippet-block, .bf-code-snippet-block.is-icon, .bf-code-snippet-block.is-numbered) {
  background: var(--bf-color-background-alt);
  color: var(--bf-color-text-default);
  display: block;
  font-family: "Ubuntu Sans Mono", "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: ${roleFontSizeVar("body", body.fontSize)};
  line-height: ${bodyLineHeight};
  margin: 0;
  max-inline-size: 100%;
  min-inline-size: 0;
  overflow-x: auto;
  padding-block: var(--bf-panel-padding-block);
  padding-inline: var(--bf-component-inline-inset-continuation);
  tab-size: 2;
  white-space: pre;
}

:where(.bf-theme) :where(.bf-code-snippet-block, .bf-code-snippet-block.is-icon, .bf-code-snippet-block.is-numbered) > :where(code) {
  display: block;
  font: inherit;
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-wrapped, .bf-code-snippet-block.is-icon.is-wrapped) {
  white-space: pre-wrap;
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-icon) {
  cursor: copy;
  padding-inline-start: calc(var(--bf-component-inline-inset-continuation) + var(--bf-leading-mark-gap));
  position: relative;
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-icon)::before {
${typeStyles(h6, { includeCase: false })}  color: var(--bf-color-text-muted);
  content: "$";
  inset-inline-start: var(--bf-component-inline-inset-continuation);
  inset-block-start: var(--bf-panel-padding-block);
  position: absolute;
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-icon.is-windows-prompt)::before {
  content: ">";
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-icon.is-url)::before {
  content: "\\1F517";
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-icon.is-copied) {
  background: color-mix(in srgb, var(--bf-color-background-alt) 78%, var(--bf-color-background-information-default));
  box-shadow: none;
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-icon):focus:not(:focus-visible) {
  outline: none;
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-icon):focus-visible {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-numbered) {
  counter-reset: code-line;
}

:where(.bf-theme) :where(.bf-code-snippet-line) {
  counter-increment: code-line;
  display: block;
  min-block-size: ${bodyLineHeight};
}

:where(.bf-theme) :where(.bf-code-snippet-block.is-numbered) :where(.bf-code-snippet-line)::before {
  color: var(--bf-color-text-muted);
  content: counter(code-line);
  display: inline-block;
  font-variant-numeric: tabular-nums;
  min-inline-size: calc(var(--bf-baseline) * 5);
  padding-inline-end: var(--bf-panel-padding-inline);
  text-align: right;
  user-select: none;
}

${codeSnippetStroke.painter}
${codeSnippetHeaderStroke.painter}
${codeSnippetStackedDropdownStroke.painter}
${codeSnippetDropdownStroke.painter}
${copiedCodeSnippetStroke.painter}

:where(.bf-theme) :where(.bf-application) {
  background: var(--bf-color-background-default);
  display: grid;
  grid-template-areas:
    "main"
    "aside";
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) min-content;
  min-block-size: 100%;
  overflow: hidden;
  position: relative;
  width: 100%;
}

:where(.bf-theme) :where(.bf-application.is-fill) {
  block-size: 100dvb;
  max-block-size: 100dvb;
  min-block-size: 100dvb;
}

:where(.bf-theme) :where(.bf-application:has(> .bf-navigation)) {
  grid-template-areas:
    "navigation-bar"
    "main"
    "aside";
  grid-template-rows: min-content minmax(0, 1fr) min-content;
}

${navigationBarStroke.owner}

:where(.bf-theme) :where(.bf-navigation-bar) {
  background: var(--bf-color-background-alt);
  grid-area: navigation-bar;
  min-block-size: var(--bf-navigation-bar-min-block-size);
  min-inline-size: 0;
  position: relative;
  z-index: 40;
}

${navigationBarStroke.painter}

/* A responsive application brand occupies the persistent bar only while the
 * full navigation brand is unavailable. The same public tagged-logo contract
 * is used in both locations; state CSS guarantees that only one copy is
 * visible and exposed at a time. */
:where(.bf-theme) :where(.bf-navigation-bar.is-responsive) :where(.bf-panel-header.is-navigation-brand) {
  align-items: start;
  column-gap: var(--bf-leading-mark-gap);
  padding-inline-end: var(--bf-panel-content-padding-inline);
}

:where(.bf-theme) :where(.bf-navigation-bar.is-responsive) :where(.bf-panel-header.is-navigation-brand) > :where(.bf-top-navigation-logo.is-canonical-tagged) {
  flex: 1 1 12rem;
  inline-size: auto;
  min-inline-size: 0;
}

:where(.bf-theme) :where(.bf-application:has(> .bf-navigation:not(.is-collapsed)))
  > :where(.bf-navigation-bar.is-responsive)
  :where(.bf-top-navigation-logo) {
  visibility: hidden;
}

:where(.bf-theme) :where(.bf-navigation) {
  grid-column: 1 / -1;
  grid-row: 1 / -1;
  min-block-size: 0;
  min-inline-size: 0;
  pointer-events: none;
  position: relative;
  z-index: 41;
}

:where(.bf-theme) :where(.bf-navigation-overlay) {
  background: var(--bf-color-background-overlay);
  inset: 0;
  opacity: 0;
  pointer-events: none;
  position: fixed;
  transition: opacity 160ms ease, visibility 160ms ease;
  visibility: hidden;
  z-index: 41;
}

:where(.bf-theme) :where(.bf-navigation:not(.is-collapsed)) > :where(.bf-navigation-overlay) {
  opacity: 1;
  pointer-events: auto;
  visibility: visible;
}

:where(.bf-theme) :where(.bf-navigation-drawer) {
  background: var(--bf-color-background-alt);
  block-size: 100dvh;
  border: 0;
  bottom: 0;
  inline-size: min(100%, var(--bf-application-navigation-width));
  left: 0;
  max-inline-size: 100%;
  overflow: auto;
  pointer-events: auto;
  position: fixed;
  top: 0;
  transform: translateX(-100%);
  transition: transform 160ms ease, box-shadow 160ms ease, visibility 160ms ease;
  visibility: hidden;
  z-index: 42;
}

:where(.bf-theme) :where(.bf-navigation:not(.is-collapsed)) > :where(.bf-navigation-drawer) {
  --bf-overlay-elevation-layer: 0 1.5rem 4.5rem rgba(0, 0, 0, 0.38);
  box-shadow: none;
  transform: translateX(0);
  visibility: visible;
}

:where(.bf-theme) :where(.bf-navigation.is-collapsed) :where(.is-fading-when-collapsed, .bf-side-navigation-heading, .bf-side-navigation-status) {
  display: none;
}

:where(.bf-theme) :where(.bf-navigation.is-collapsed) :where(.bf-side-navigation-label) {
  block-size: 0.0625rem;
  clip-path: inset(50%);
  inline-size: 0.0625rem;
  max-inline-size: 0.0625rem;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  position: absolute;
  white-space: nowrap;
}

:where(.bf-theme) :where(.bf-navigation.is-collapsed) :where(.bf-side-navigation-list .bf-side-navigation-list) {
  display: none;
}

:where(.bf-theme) :where(.bf-navigation.is-collapsed) :where(.bf-side-navigation-link, .bf-side-navigation-text) {
  align-items: center;
  justify-content: center;
  padding-inline: var(--bf-component-inline-inset-action);
}

:where(.bf-theme) :where(.bf-navigation.is-collapsed) :where(.bf-side-navigation-list)::after {
  content: none;
}

:where(.bf-theme) :where(.bf-navigation.is-collapsed) :where(.bf-side-navigation-item.is-title > .bf-side-navigation-link, .bf-side-navigation-item.is-title > .bf-side-navigation-text) {
  padding-inline: var(--bf-component-inline-inset-action);
}

:where(.bf-theme) :where(.bf-application:has(> .bf-aside.is-pinned:not(.is-collapsed))) {
  grid-template-areas: "main aside";
  grid-template-columns: minmax(0, 1fr) minmax(0, var(--bf-application-aside-width));
  grid-template-rows: minmax(0, 1fr);
}

:where(.bf-theme) :where(.bf-application:has(> .bf-navigation)):has(> .bf-aside.is-pinned:not(.is-collapsed)) {
  grid-template-areas:
    "navigation-bar navigation-bar"
    "main aside";
  grid-template-columns: minmax(0, 1fr) minmax(0, var(--bf-application-aside-width));
  grid-template-rows: min-content minmax(0, 1fr);
}

:where(.bf-theme) :where(.bf-main) {
  grid-area: main;
  min-block-size: 0;
  min-inline-size: 0;
  overflow: auto;
}

:where(.bf-theme) :where(.bf-application-overlay) {
  background: var(--bf-color-background-overlay);
  inset: 0;
  opacity: 0;
  pointer-events: none;
  position: absolute;
  transition: opacity 160ms ease, visibility 160ms ease;
  visibility: hidden;
  z-index: 20;
}

:where(.bf-theme) :where(.bf-application.is-drawer-expanded) > :where(.bf-application-overlay) {
  opacity: 1;
  pointer-events: auto;
  visibility: visible;
}

:where(.bf-theme) :where(.bf-aside) {
  background: var(--bf-color-background-default);
  border: 0;
  grid-area: aside;
  inline-size: 100%;
  min-block-size: 0;
  min-inline-size: 0;
  overflow: auto;
  position: relative;
}

:where(.bf-theme) :where(.bf-aside.is-overlay, .bf-aside.is-drawer) {
  align-self: stretch;
  block-size: auto;
  --bf-overlay-elevation-layer: 0 1.5rem 4.5rem rgba(0, 0, 0, 0.38);
  box-shadow: none;
  bottom: 0;
  grid-column: 1 / -1;
  grid-row: 1 / -1;
  inline-size: min(100%, var(--bf-application-aside-width));
  justify-self: end;
  left: auto;
  max-inline-size: 100%;
  min-block-size: 100%;
  pointer-events: none;
  position: absolute;
  right: 0;
  top: 0;
  transform: translateX(100%);
  transition: transform 160ms ease, visibility 160ms ease, box-shadow 160ms ease;
  visibility: hidden;
  z-index: 30;
}

${navigationDrawerStroke.painter}
${applicationAsideStroke.painter}

:where(.bf-theme) :where(.bf-aside.is-overlay.is-icon, .bf-aside.is-drawer.is-icon) {
  inline-size: min(100%, var(--bf-application-drawer-width-icon));
}

:where(.bf-theme) :where(.bf-aside.is-overlay.is-small, .bf-aside.is-drawer.is-small) {
  inline-size: min(100%, var(--bf-application-drawer-width-small-max));
}

:where(.bf-theme) :where(.bf-aside.is-overlay.is-medium, .bf-aside.is-drawer.is-medium) {
  inline-size: min(100%, var(--bf-application-drawer-width-medium-max));
}

:where(.bf-theme) :where(.bf-aside.is-overlay.is-large, .bf-aside.is-drawer.is-large) {
  inline-size: min(100%, var(--bf-application-drawer-width-large));
}

:where(.bf-theme) :where(.bf-application:has(> .bf-aside.is-pinned.is-small)) {
  --bf-application-aside-width: var(--bf-application-drawer-width-small-max);
}

:where(.bf-theme) :where(.bf-application:has(> .bf-aside.is-pinned.is-medium)) {
  --bf-application-aside-width: var(--bf-application-drawer-width-medium);
}

:where(.bf-theme) :where(.bf-application:has(> .bf-aside.is-pinned.is-large)) {
  --bf-application-aside-width: min(var(--bf-application-drawer-width-large), var(--bf-application-drawer-width-medium-max));
}

:where(.bf-theme) :where(.bf-application.is-drawer-expanded) > :where(.bf-aside.is-overlay, .bf-aside.is-drawer),
:where(.bf-theme) :where(.bf-aside.is-overlay.is-open, .bf-aside.is-drawer.is-open) {
  pointer-events: auto;
  transform: translateX(0);
  visibility: visible;
}

:where(.bf-theme) :where(.bf-aside.is-collapsed) {
  display: none;
}

:where(.bf-theme) :where(.bf-aside.is-pinned) {
  display: block;
}

:where(.bf-theme) :where(.bf-aside.is-overlay, .bf-aside.is-drawer) :where(.bf-application-aside-resize-handle) {
  display: none;
}

:where(.bf-theme) :where(.bf-application-aside-resize-handle) {
  background: transparent;
  border: 0;
  cursor: ew-resize;
  display: none;
  inset-block: 0;
  inset-inline-start: calc(var(--bf-inline-unit) * -3);
  outline: none;
  position: absolute;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  width: calc(var(--bf-baseline) * 6);
  z-index: 3;
}

:where(.bf-theme) :where(.bf-application:has(> .bf-aside.is-pinned:not(.is-collapsed)))
  :where(.bf-aside.is-pinned:not(.is-collapsed))
  > :where(.bf-application-aside-resize-handle) {
  display: block;
}

:where(.bf-theme) :where(.bf-application-aside-resize-handle)::after {
  background: transparent;
  border-radius: 62.4375rem;
  content: "";
  inset-block: var(--bf-panel-padding-block);
  inset-inline-start: calc(50% - 0.0625rem);
  opacity: 0.95;
  position: absolute;
  transition: background-color 120ms ease, opacity 120ms ease;
  width: 0.125rem;
}

/* The aside scrolls and clips the handle's outer half, and its sticky panel
   header (z-index 5) paints over the handle. The separator's ring is
   therefore a strip along the aside edge that the aside itself paints above
   its content while the handle is focused. The hit area keeps its reach. */
:where(.bf-theme) :where(.bf-aside:has(> .bf-application-aside-resize-handle:focus-visible))::before {
  content: "";
  inline-size: 0.5rem;
  inset-block: 0;
  inset-inline-start: 0;
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
  pointer-events: none;
  position: absolute;
  z-index: 6;
}

@media (forced-colors: active) {
  :where(.bf-theme) :where(.bf-aside:has(> .bf-application-aside-resize-handle:focus-visible))::before {
    outline-color: Highlight;
  }
}

:where(.bf-theme) :where(.bf-application-aside-resize-handle):hover::after,
:where(.bf-theme) :where(.bf-application-aside-resize-handle):focus-visible::after,
:where(.bf-theme) :where(.bf-application.is-resizing-aside) :where(.bf-application-aside-resize-handle)::after {
  background: var(--bf-application-resize-handle-active);
}

:where(.bf-theme) :where(.bf-application-aside-resize-handle):focus-visible {
  outline: none;
}

/* Application navigation becomes persistent at 48rem. Standalone top and
 * document navigation keep their own large-screen contracts. */
@media (min-width: 48rem) {
  :where(.bf-theme) :where(.bf-application:has(> .bf-navigation)) {
    grid-template-areas:
      "navigation-bar navigation-bar"
      "navigation main";
    grid-template-columns: minmax(0, var(--bf-application-navigation-width)) minmax(0, 1fr);
    grid-template-rows: min-content minmax(0, 1fr);
  }

  :where(.bf-theme) :where(.bf-application:has(> .bf-navigation)):has(> .bf-aside.is-pinned:not(.is-collapsed)) {
    grid-template-areas:
      "navigation-bar navigation-bar navigation-bar"
      "navigation main aside";
    grid-template-columns: minmax(0, var(--bf-application-navigation-width)) minmax(0, 1fr) minmax(0, var(--bf-application-aside-width));
  }

  :where(.bf-theme) :where(.bf-application:has(> .bf-navigation:not(.is-collapsed))) > :where(.bf-navigation-bar.is-responsive) {
    block-size: 0;
    border: 0;
    min-block-size: 0;
    overflow: hidden;
    pointer-events: none;
    position: absolute;
    visibility: hidden;
  }

  :where(.bf-theme) :where(.bf-application:has(> .bf-navigation.is-collapsed)) {
    --bf-application-navigation-width: var(--bf-application-navigation-width-collapsed);
  }

  :where(.bf-theme) :where(.bf-navigation.is-collapsed) :where(.bf-navigation-drawer > .bf-panel > .bf-panel-header) {
    display: none;
  }

  :where(.bf-theme) :where(.bf-navigation) {
    grid-area: navigation;
    pointer-events: auto;
  }

  :where(.bf-theme) :where(.bf-navigation-overlay) {
    display: none;
  }

  :where(.bf-theme) :where(.bf-application) :where(.bf-side-navigation-toggle) {
    display: none;
  }

  :where(.bf-theme) :where(.bf-navigation-drawer),
  :where(.bf-theme) :where(.bf-navigation:not(.is-collapsed)) > :where(.bf-navigation-drawer) {
    block-size: 100%;
    --bf-overlay-elevation-layer: 0 0 0 0 transparent;
    box-shadow: none;
    inline-size: 100%;
    min-block-size: 0;
    position: relative;
    transform: translateX(0);
    visibility: visible;
  }

  :where(.bf-theme) :where(.bf-navigation.is-pinned) {
    position: sticky;
    top: 0;
  }
}

${navigationLayoutCss()}

${documentNavigationCss({
  bodyCaseTypeStyles: typeStyles(body),
  bodyTypeStyles,
  headingTypeStyles: typeStyles(h6, { includeCase: false })
})}

${tieredListEqualHeightRowCss()}

${focusCoverageCss()}

${selectionCss()}
`;
}
