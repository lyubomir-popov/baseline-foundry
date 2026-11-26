import { gridCss } from "./css-grid.js";
import { componentsCss } from "./css-components.js";
import { componentDensityPolicy } from "./component-density-policy.js";
import { cellProviderContextCss } from "./css-cell-provider-context.js";
import { blockStartStrokeOverlayCss } from "./css-components/stroke-paint.js";
import { appTierPresetCss } from "./css-app-tier.js";
import { BASELINE_GRID_DARK_THEME_COLOR, BASELINE_GRID_DEFAULT_COLOR, BASELINE_GRID_LIGHT_THEME_COLOR } from "./baseline-grid-theme.js";
import { generateBaselineGridOverlayCss, generateBaselineGridThemeOverrideCss } from "./baseline-grid-overlay.js";
import { bfSpacingCompatibilityAliases, dtcgSpacingCssProperty, dtcgSpacingTokenIds, dtcgSpacingValue, type ResolvedDtcgSpacing } from "./dtcg-spacing.js";
import { foundryThemeRootColorVars, vanillaThemeColorVars } from "./vanilla-theme-colors.js";
import type { PrivateIndicatorTypography } from "./private-indicator-typography.js";
import type { BuiltInThemeName } from "./presets.js";
import type { ThemeFontFile, ThemeSurface, ThemeTokens, TypographyToken } from "./types.js";

function parseRemValue(rem: string): number {
  return Number.parseFloat(rem.replace("rem", ""));
}

function toRemLiteral(value: number): string {
  return `${Math.round(value * 100000) / 100000}rem`;
}

function fontFormat(path: string): string {
  const extension = path.split(".").pop()?.toLowerCase();

  if (extension === "woff2") {
    return "woff2";
  }

  if (extension === "woff") {
    return "woff";
  }

  if (extension === "ttf") {
    return "truetype";
  }

  if (extension === "otf") {
    return "opentype";
  }

  return extension ?? "woff";
}

function fontFaceRule(fontFile: ThemeFontFile): string {
  if (!fontFile.cssFamily || fontFile.emitFontFace === false) {
    return "";
  }

  return `@font-face {\n  font-family: "${fontFile.cssFamily}";\n  src: url("${fontFile.path}") format("${fontFormat(fontFile.path)}");\n  font-style: ${fontFile.fontStyle ?? "normal"};\n  font-weight: ${fontFile.fontWeight ?? "400"};\n  font-stretch: ${fontFile.fontStretch ?? "normal"};\n  font-display: ${fontFile.fontDisplay ?? "swap"};\n}\n`;
}

function baselineCompensation(lineHeight: string, nudgeTop: string, baselineUnit: string): string {
  const line = parseRemValue(lineHeight);
  const nudge = parseRemValue(nudgeTop);
  const unit = parseRemValue(baselineUnit);
  const closedBlockSize = Math.ceil(((line + (2 * nudge)) / unit) - 1e-10) * unit;
  return toRemLiteral(closedBlockSize - line - nudge);
}

function inBoxEndNudge(nudgeTop: string, baselineUnit: string): string {
  return toRemLiteral(parseRemValue(baselineUnit) - parseRemValue(nudgeTop));
}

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

function roleLineHeightVar(roleName: string, fallback?: string): string {
  return fallback ? `var(--bf-${roleName}-line-height, ${fallback})` : `var(--bf-${roleName}-line-height)`;
}

function roleFontVariantCapsVar(roleName: string, fallback = "normal"): string {
  return `var(--bf-${roleName}-font-variant-caps, ${fallback})`;
}

function roleLetterSpacingVar(roleName: string, fallback = "normal"): string {
  return `var(--bf-${roleName}-letter-spacing, ${fallback})`;
}

function roleTextTransformVar(roleName: string, fallback = "none"): string {
  return `var(--bf-${roleName}-text-transform, ${fallback})`;
}

function roleMarginBottomVar(roleName: string, fallback: string): string {
  return `var(--bf-${roleName}-margin-bottom, ${fallback})`;
}

function roleNudgeStartVar(roleName: string, fallback: string): string {
  return `var(--bf-${roleName}-nudge-start, ${fallback})`;
}

const ROLE_STYLE_DEFAULTS: Record<string, {
  fontVariantCaps?: string;
  letterSpacing?: string;
  textTransform?: string;
}> = {
  h1: { letterSpacing: "-0.03em" },
  h2: { letterSpacing: "-0.025em" },
  h3: { letterSpacing: "-0.02em" },
  h4: { letterSpacing: "-0.015em" }
};

function textRule(roleName: string, selectors: string[], token: TypographyToken, baselineUnit: string, extra = ""): string {
  const styleDefaults = ROLE_STYLE_DEFAULTS[roleName] ?? {};
  const marginBottom = token.marginBottom ?? baselineCompensation(token.lineHeight, token.nudgeTop, baselineUnit);
  const nudgeStart = token.nudgeTop;
  const fontWeight = roleFontWeightVar(roleName, token.fontWeight ?? 400);
  // The heading's own weight, carried for emphasis inside it (type scale §4.4).
  const headingWeight = HEADING_ROLES.includes(roleName) ? `  ${HEADING_WEIGHT_PROPERTY}: ${fontWeight};\n` : "";
  return `${selectors.join(",\n")} {\n  font-family: ${roleFontFamilyVar(roleName, token.fontStack)};\n  font-size: ${roleFontSizeVar(roleName, token.fontSize)};\n  font-style: ${roleFontStyleVar(roleName, token.fontStyle ?? "normal")};\n  font-weight: ${fontWeight};\n${headingWeight}  font-variant-caps: ${roleFontVariantCapsVar(roleName, token.fontVariantCaps ?? styleDefaults.fontVariantCaps ?? "normal")};\n  letter-spacing: ${roleLetterSpacingVar(roleName, token.letterSpacing ?? styleDefaults.letterSpacing ?? "normal")};\n  text-transform: ${roleTextTransformVar(roleName, token.textTransform ?? styleDefaults.textTransform ?? "none")};\n  line-height: ${roleLineHeightVar(roleName, token.lineHeight)};\n  margin-bottom: ${roleMarginBottomVar(roleName, marginBottom)};\n  padding-block-end: 0rem;\n  padding-block-start: ${roleNudgeStartVar(roleName, nudgeStart)};\n${extra}}\n`;
}

const HEADING_ROLES = ["h1", "h2", "h3", "h4", "h5", "h6"];
const HEADING_WEIGHT_PROPERTY = "--_bf-heading-weight";

// Strong emphasis inside any heading adds 200 to that heading's own weight.
function headingEmphasisRule(roleNames: string[]): string {
  const headings = HEADING_ROLES.filter(roleName => roleNames.includes(roleName))
    .flatMap(roleName => [roleName, `.bf-${roleName}`]);
  if (!headings.length) return "";
  return `:where(.bf-theme) :where(${headings.join(", ")}) :where(strong, b) {\n  font-weight: calc(var(${HEADING_WEIGHT_PROPERTY}) + 200);\n}\n`;
}

function roleVarDeclarations(roleName: string, token: TypographyToken, baselineUnit: string, rootFontSize?: string): string {
  const styleDefaults = ROLE_STYLE_DEFAULTS[roleName] ?? {};
  const compensation = token.marginBottom ?? baselineCompensation(token.lineHeight, token.nudgeTop, baselineUnit);
  const endNudge = inBoxEndNudge(token.nudgeTop, baselineUnit);
  // Root-size text takes the control seat: the control block inset on both
  // metric edges, so one line occupies exactly what a control does. Larger
  // roles keep their metric-only seat. The private knob exists for
  // before/after evidence only.
  const seated = rootFontSize !== undefined && parseRemValue(token.fontSize) === parseRemValue(rootFontSize);
  const seat = (value: string) => seated ? `calc(var(--_bf-text-seat-inset, var(--bf-control-block-inset)) + ${value})` : value;
  const metricNudge = `  --_bf-${roleName}-metric-nudge-start: ${token.nudgeTop};\n  --_bf-${roleName}-metric-nudge-end: ${endNudge};\n`;
  return `  --bf-${roleName}-font-family: ${token.fontStack};\n  --bf-${roleName}-font-size: ${token.fontSize};\n  --bf-${roleName}-font-style: ${token.fontStyle ?? "normal"};\n  --bf-${roleName}-font-weight: ${token.fontWeight ?? 400};\n  --bf-${roleName}-font-variant-caps: ${token.fontVariantCaps ?? styleDefaults.fontVariantCaps ?? "normal"};\n  --bf-${roleName}-letter-spacing: ${token.letterSpacing ?? styleDefaults.letterSpacing ?? "normal"};\n  --bf-${roleName}-text-transform: ${token.textTransform ?? styleDefaults.textTransform ?? "none"};\n  --bf-${roleName}-line-height: ${token.lineHeight};\n  --bf-${roleName}-space-after: ${token.spaceAfter};\n  --bf-${roleName}-baseline-compensation: ${seat(compensation)};\n  --bf-${roleName}-margin-bottom: ${seat(compensation)};\n${metricNudge}  --bf-${roleName}-nudge-start: ${seat(token.nudgeTop)};\n  --bf-${roleName}-nudge-end: ${seat(endNudge)};\n`;
}

function spacingVarDeclarations(tokens: ThemeTokens): string {
  const density = componentDensityPolicy.tableCell;
  if (!tokens.canonicalSpacing) {
    const bfValues = dtcgSpacingTokenIds
      .map(id => `  ${bfSpacingCompatibilityAliases[id]}: ${dtcgSpacingValue(tokens.spacing[id])};`)
      .join("\n");
    return `  /* Theme-config spacing remains in BF's namespace; it does not claim Canonical provenance. */
${bfValues}
  ${density.comfortableMember}: ${dtcgSpacingValue(tokens.spacingDensity.controlBlockDefault)};
  ${density.denseMember}: ${dtcgSpacingValue(tokens.spacingDensity.controlBlockDense)};
  ${density.currentMember}: var(${density.comfortableMember});
`;
  }

  const canonical = dtcgSpacingTokenIds
    .map(id => `  ${dtcgSpacingCssProperty(id)}: ${dtcgSpacingValue(tokens.canonicalSpacing?.[id] ?? tokens.spacing[id])};`)
    .join("\n");
  const compatibility = dtcgSpacingTokenIds
    .map(id => `  ${bfSpacingCompatibilityAliases[id]}: var(${dtcgSpacingCssProperty(id)});`)
    .join("\n");

  const canonicalDensity = tokens.canonicalSpacingDensity ?? tokens.spacingDensity;
  return `  /* Resolved Spec 024 spacing from the generated CSS provider. */
${canonical}
  --_spacing-inset-control-block-default: ${dtcgSpacingValue(canonicalDensity.controlBlockDefault)};
  --_spacing-inset-control-block-dense: ${dtcgSpacingValue(canonicalDensity.controlBlockDense)};
  /* BF consumer properties bind directly to the semantic provider roles. */
${compatibility}
  ${density.comfortableMember}: var(--_spacing-inset-control-block-default);
  ${density.denseMember}: var(--_spacing-inset-control-block-dense);
  ${density.currentMember}: var(${density.comfortableMember});
`;
}

function themeSurfaceRule(selector: string, tokens: ThemeTokens, indicatorInput?: PrivateIndicatorTypography): string {
  const body = tokens.roles.body;
  const smallFontFallback = body?.fontSize ?? tokens.roles.h6?.fontSize ?? "1rem";
  const indicator = indicatorInput ?? {
    fontSize: body?.fontSize ?? "1rem",
    lineHeight: body?.lineHeight ?? "1rem"
  };
  return `${selector} {
${spacingVarDeclarations(tokens)}  --bf-space-0: 0rem;
  --bf-inline-unit: ${tokens.inlineUnit};
  --bf-space-half: calc(var(--bf-baseline) / 2);
  --bf-space-1: var(--bf-baseline);
  --bf-space-2: calc(var(--bf-baseline) * 2);
  --bf-space-3: calc(var(--bf-baseline) * 3);
  --bf-space-4: calc(var(--bf-baseline) * 4);
  --bf-space-6: calc(var(--bf-baseline) * 6);
  --bf-space-8: calc(var(--bf-baseline) * 8);
  --bf-space-12: calc(var(--bf-baseline) * 12);
  --bf-space-16: calc(var(--bf-baseline) * 16);
  --bf-content-max-width: ${tokens.layout.contentMaxWidth};
  --bf-content-padding-inline: ${tokens.layout.contentPaddingInline};
  --bf-measure: ${tokens.layout.measure};
  --bf-section-space-deep: ${tokens.layout.sectionSpaceDeep};
  --bf-strip-space: ${tokens.layout.stripSpace};
  --bf-grid-gap-inline: ${tokens.layout.gridGapInline};
  --bf-grid-gap-block: ${tokens.layout.gridGapBlock};
  --bf-page-margin: ${tokens.layout.pageMargin};
  --bf-component-inline-inset-continuation: ${tokens.components.inlineInsetContinuation};
  --_bf-indicator-font-size: ${indicator.fontSize};
  --_bf-indicator-line-height: ${indicator.lineHeight};
${Object.entries(tokens.roles).map(([roleName, token]) => roleVarDeclarations(roleName, token, tokens.baselineUnit, body?.fontSize)).join("")}  --bf-font-size-small: var(--bf-body-font-size, ${smallFontFallback});
 }
${compactRoleRule(selector, tokens)}`;
}

// Vanilla switches Sites h1/h2 at its large breakpoint (type scale §8.3).
const COMPACT_TYPE_BREAKPOINT = "64.75rem";

function compactRoleRule(selector: string, tokens: ThemeTokens): string {
  const declarations = Object.entries(tokens.roles).flatMap(([roleName, token]) => {
    const compact = token.compact;
    if (!compact) return [];
    if (parseRemValue(compact.fontSize) === parseRemValue(tokens.roles.body?.fontSize ?? "0rem")) {
      throw new Error(`Compact ${roleName} cannot be root-sized: root-size text takes the control seat.`);
    }
    const endNudge = inBoxEndNudge(compact.nudgeTop, tokens.baselineUnit);
    return [
      `--bf-${roleName}-font-size: ${compact.fontSize};`,
      `--bf-${roleName}-line-height: ${compact.lineHeight};`,
      `--bf-${roleName}-baseline-compensation: ${compact.marginBottom};`,
      `--bf-${roleName}-margin-bottom: ${compact.marginBottom};`,
      `--_bf-${roleName}-metric-nudge-start: ${compact.nudgeTop};`,
      `--_bf-${roleName}-metric-nudge-end: ${endNudge};`,
      `--bf-${roleName}-nudge-start: ${compact.nudgeTop};`,
      `--bf-${roleName}-nudge-end: ${endNudge};`
    ];
  });
  if (!declarations.length) return "";
  return `@media (width < ${COMPACT_TYPE_BREAKPOINT}) {
  ${selector} {
${declarations.map(declaration => `    ${declaration}`).join("\n")}
  }
}
`;
}

function collectFontFiles(tokens: ThemeTokens, themeSurfaces: ThemeSurface[]): ThemeFontFile[] {
  const seen = new Set<string>();
  const fontFiles = [tokens, ...themeSurfaces.map(surface => surface.tokens)]
    .flatMap(surfaceTokens => surfaceTokens.fontFiles)
    .filter(fontFile => Boolean(fontFile.cssFamily));

  return fontFiles.filter(fontFile => {
    const key = [
      fontFile.cssFamily,
      fontFile.path,
      fontFile.fontStyle ?? "normal",
      fontFile.fontWeight ?? "400",
      fontFile.fontStretch ?? "normal",
      fontFile.fontDisplay ?? "swap"
    ].join("|");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function capEngineDemoRule(selectors: string[], token: TypographyToken): string {
  const capPosition = `calc((${token.lineHeight} + 1cap) / 2)`;
  const capStartNudge = `calc(var(--bf-baseline) - mod(${capPosition}, var(--bf-baseline)))`;
  const capEndNudge = `calc(var(--bf-baseline) - ${capStartNudge})`;
  const scopedSelectors = selectors.map(s => s.replace(":where(.bf-theme)", ":where(.bf-engine-cap)"));
  return `${scopedSelectors.join(",\n")} {\n  margin-block-end: 0;\n  padding-block-start: ${capStartNudge};\n  padding-block-end: ${capEndNudge};\n}\n`;
}

const SEMANTIC_SELECTORS_BY_ROLE: Record<string, string[]> = {
  body: [":where(.bf-theme) :where(p)"],
  h1: [":where(.bf-theme) :where(h1)"],
  h2: [":where(.bf-theme) :where(h2)"],
  h3: [":where(.bf-theme) :where(h3)"],
  h4: [":where(.bf-theme) :where(h4)"],
  h5: [":where(.bf-theme) :where(h5)"],
  h6: [":where(.bf-theme) :where(h6)"],
  meta: [":where(.bf-theme) :where(figcaption)"]
};

const EXTRA_STYLES_BY_ROLE: Record<string, string> = {
  body: "  max-inline-size: var(--bf-measure);\n",
  lead: "  color: var(--bf-color-muted);\n  max-inline-size: calc(var(--bf-measure) + var(--bf-space-4));\n",
  h1: "  max-inline-size: calc(var(--bf-measure) + var(--bf-space-6));\n",
  h2: "  max-inline-size: calc(var(--bf-measure) + var(--bf-space-4));\n",
  meta: "  color: var(--bf-color-muted);\n"
};

function selectorsForRole(roleName: string): string[] {
  const semanticSelectors = SEMANTIC_SELECTORS_BY_ROLE[roleName] ?? [];
  return [...semanticSelectors, `:where(.bf-theme) .bf-${roleName}`];
}

export function generateFoundryCss(tokens: ThemeTokens, options: { indicatorTypography?: PrivateIndicatorTypography; indicatorSurfaceTypography?: Record<string, PrivateIndicatorTypography>; presetName?: BuiltInThemeName; themeSurfaces?: ThemeSurface[]; } = {}): string {
  const body = tokens.roles.body;
  const baselineUnit = tokens.baselineUnit;
  const themeSurfaces = options.themeSurfaces ?? [];
  const hasAppDefault = options.presetName === "app" || options.presetName === "app-tier";
  const hasAppClassSurface = themeSurfaces.some(surface => surface.className === "bf-tier-app");
  const includesAppSurface = hasAppDefault || hasAppClassSurface;
  const fontFaces = options.presetName
    ? ""
    : collectFontFiles(tokens, themeSurfaces).map(fontFaceRule).filter(Boolean).join("\n");
  const roleRules = Object.entries(tokens.roles)
    .map(([roleName, token]) => textRule(roleName, selectorsForRole(roleName), token, baselineUnit, EXTRA_STYLES_BY_ROLE[roleName] ?? ""))
    .join("\n");
  const semanticMetricFlushSelectors = Object.keys(tokens.roles).flatMap(roleName => {
    if (roleName === "body") return ["p"];
    if (/^h[1-6]$/.test(roleName)) return [roleName];
    if (roleName === "meta") return ["figcaption"];
    return [];
  });
  const metricFlushTextSelectors = [...new Set([
    "blockquote",
    ...semanticMetricFlushSelectors,
    ...Object.keys(tokens.roles).map(roleName => `.bf-${roleName}`)
  ])].join(", ");

  const capEngineDemo = `/* DEMO ONLY — Cap-derived nudges are unreliable (ascender ≠ cap height).\n   The approximation (line-height + 1cap) / 2 drifts at larger sizes.\n   Kept as a reference for why metrics-derived nudges are used instead. */\n` +
    Object.entries(tokens.roles)
      .map(([roleName, token]) => capEngineDemoRule(selectorsForRole(roleName), token))
      .join("\n");
  const scopedThemeCss = themeSurfaces
    .filter(surface => surface.className)
    .map(surface => themeSurfaceRule(`:where(.bf-theme.${surface.className})`, surface.tokens, options.indicatorSurfaceTypography?.[surface.className!]))
    .join("\n");

  const appScopes = [
    ...(hasAppDefault ? [":where(.bf-theme)"] : []),
    ...(hasAppClassSurface ? [":where(.bf-theme.bf-tier-app)"] : [])
  ];
  const tableDensityProducts = new Set<string>(componentDensityPolicy.tableCell.products);
  const tableDensityDefaultProduct = options.presetName === "prose" ? "editorial"
    : options.presetName === "app-tier" ? "app"
    : options.presetName;
  // A direct tier bundle uses its own default product only when no explicit
  // tier class takes over; every class-switched surface gets its own scope.
  const explicitTierClasses = componentDensityPolicy.tableCell.products.map(tier => `.bf-tier-${tier}`).join(", ");
  const tableDensityScopesByProduct = [
    ...(tableDensityDefaultProduct && tableDensityProducts.has(tableDensityDefaultProduct)
      ? [{ product: tableDensityDefaultProduct, scope: `:where(.bf-theme:not(${explicitTierClasses}))` }]
      : []),
    ...componentDensityPolicy.tableCell.products
      .filter(tier => themeSurfaces.some(surface => surface.className === `bf-tier-${tier}`))
      .map(tier => ({ product: tier, scope: `:where(.bf-theme.bf-tier-${tier})` }))
  ];
  const tableDensityScopes = tableDensityScopesByProduct.map(({ scope }) => scope);
  const presetCss = includesAppSurface ? `\n${appTierPresetCss(appScopes)}` : "";
  const tokenRowStroke = blockStartStrokeOverlayCss(":where(.bf-theme) :where(.bf-token-row)", { anchor: "relative", color: "var(--bf-color-rule)", width: "0.0625rem" });

  if (!body) {
    throw new Error("Theme tokens require a body role.");
  }

  return `${fontFaces}${fontFaces ? "\n" : ""}${generateBaselineGridOverlayCss({ baselineUnit: tokens.baselineUnit })}

${themeSurfaceRule(":where(.bf-theme)", tokens, options.indicatorTypography)}
${scopedThemeCss}

${cellProviderContextCss()}

:where(.bf-theme) {
${vanillaThemeColorVars("light")}${foundryThemeRootColorVars("light")}
  background: var(--bf-color-bg);
  color: var(--bf-color-text);
  font-family: var(--bf-body-font-family, ${body.fontStack});
  font-size: var(--bf-body-font-size, ${body.fontSize});
  font-style: var(--bf-body-font-style, ${body.fontStyle ?? "normal"});
  font-weight: var(--bf-body-font-weight, ${body.fontWeight ?? 400});
  line-height: var(--bf-body-line-height, ${body.lineHeight});
}

:where(.bf-theme.is-dark) {
${vanillaThemeColorVars("dark")}${foundryThemeRootColorVars("dark")}
  color-scheme: dark;
}

:where(.bf-theme.is-light) {
  color-scheme: light;
}

:where(.bf-theme),
:where(.bf-theme) * {
  box-sizing: border-box;
}

${generateBaselineGridThemeOverrideCss()}

:where(.bf-theme) :where(h1, h2, h3, h4, h5, h6, p, blockquote, figure, ul, ol, dl, pre) {
  margin: 0;
}

:where(.bf-theme) :where(img, picture, svg, video) {
  block-size: auto;
  display: block;
  inline-size: auto;
  max-inline-size: 100%;
}

:where(.bf-theme) :where(a) {
  color: var(--bf-color-link);
  text-decoration: none;
  text-decoration-thickness: 0.0625rem;
  text-underline-offset: 0.12em;
}

:where(.bf-theme) :where(a:is(:hover, :active)) {
  text-decoration: underline;
}

:where(.bf-theme) :where(a:visited) {
  color: var(--bf-color-link-visited);
}

/* SP-17: any focusable without its own indicator gets the one inset ring,
 * never the browser's outward default. Component rules override it. */
:where(.bf-theme) :where(:focus-visible) {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

:where(.bf-theme) :where(a:focus-visible) {
  outline: 0.125rem solid var(--bf-color-focus);
  outline-offset: -0.125rem;
}

/* Standalone anchors need the same metric-owned text box as adjacent body
 * controls. Raw anchors remain inline so prose links still participate in the
 * surrounding line box. */
:where(.bf-theme) :where(a.bf-text-link) {
  display: inline-block;
  font-family: var(--bf-body-font-family);
  font-size: var(--bf-body-font-size);
  font-style: var(--bf-body-font-style);
  font-weight: var(--bf-body-font-weight);
  line-height: var(--bf-body-line-height);
  margin-block: 0 var(--bf-body-margin-bottom);
  padding-block: var(--bf-body-nudge-start) 0;
}

/* Prose text already owns its metric box. A link inside that text stays
 * inline so its nudge and compensation are not applied a second time. */
:where(.bf-theme) :where(.bf-prose :is(p, li, blockquote) a.bf-text-link) {
  display: inline;
  font: inherit;
  margin-block: 0;
  padding-block: 0;
}

:where(.bf-theme) :where(code) {
  font-family: "Ubuntu Sans Mono", ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.95em;
}

:where(.bf-theme) :where(.bf-page) {
  margin-inline: auto;
  max-inline-size: var(--bf-content-max-width);
  padding-inline: var(--bf-page-margin);
}

:where(.bf-theme) :where(.bf-page.is-fill) {
  min-block-size: 100vh;
  padding-block-end: var(--bf-section-space);
}

:where(.bf-theme) :where(.bf-section) {
  margin-block-end: 0;
}

:where(.bf-theme) :where(.bf-section.is-shallow) {
  margin-block-end: 0;
}

:where(.bf-theme) :where(.bf-section.is-deep) {
  margin-block-end: 0;
}

:where(.bf-theme) :where(.bf-strip) {
  padding-block-end: var(--bf-strip-space);
}

:where(.bf-theme) :where(.bf-fixed-width, .bf-measure) {
  inline-size: min(100%, var(--bf-measure));
}

:where(.bf-theme) :where(.bf-inline-size) {
  --bf-inline-size: 18rem;
  flex: 0 1 var(--bf-inline-size);
  inline-size: min(100%, var(--bf-inline-size));
  min-inline-size: min(100%, var(--bf-inline-size));
}

:where(.bf-theme) :where(.bf-inline-size.is-compact) {
  --bf-inline-size: 12rem;
}

:where(.bf-theme) :where(.bf-inline-size.is-regular) {
  --bf-inline-size: 18rem;
}

:where(.bf-theme) :where(.bf-inline-size.is-medium) {
  --bf-inline-size: 20rem;
}

:where(.bf-theme) :where(.bf-inline-size.is-wide) {
  --bf-inline-size: 24rem;
}

:where(.bf-theme) :where(.bf-inline-size.is-x-wide) {
  --bf-inline-size: 28rem;
}

:where(.bf-theme) :where(.bf-stage-shell) {
  --bf-stage-shell-gap: var(--bf-space-3);
  align-content: center;
  align-items: center;
  display: grid;
  gap: var(--bf-stage-shell-gap);
  justify-items: center;
  min-block-size: 100%;
  min-inline-size: 0;
  padding-block: var(--bf-space-4);
}

:where(.bf-theme) :where(.bf-stage-shell.is-tight) {
  --bf-stage-shell-gap: var(--bf-space-2);
}

:where(.bf-theme) :where(.bf-stage-shell.is-loose) {
  --bf-stage-shell-gap: var(--bf-space-4);
}

:where(.bf-theme) :where(.bf-stack) {
  --bf-stack-space: var(--bf-section-space-shallow);
  align-content: start;
  display: grid;
  gap: var(--bf-stack-space);
}

:where(.bf-theme) :where(.bf-stack.is-flush) {
  --bf-stack-space: 0rem;
}

/* A metric-flush stack is an explicit relationship between adjacent text
 * roles. It retains the outer role nudges while cancelling only the preceding
 * end compensation and following start nudge; no guessed negative gap is used. */
:where(.bf-theme) :where(.bf-stack.is-metric-flush) {
  --bf-stack-space: 0rem;
}

:where(.bf-theme) :where(.bf-stack.is-extra-dense) {
  --bf-stack-space: var(--bf-space-half);
}

:where(.bf-theme) :where(.bf-stack.is-dense) {
  --bf-stack-space: var(--bf-space-1);
}

:where(.bf-theme) :where(.bf-stack.is-loose) {
  --bf-stack-space: var(--bf-space-2);
}

:where(.bf-theme) :where(.bf-stack.is-section-shallow) {
  --bf-stack-space: var(--bf-section-space-shallow);
}

:where(.bf-theme) :where(.bf-stack.is-section) {
  --bf-stack-space: var(--bf-section-space);
}

:where(.bf-theme) :where(.bf-stack.is-section-deep) {
  --bf-stack-space: var(--bf-section-space-deep);
}

:where(.bf-theme) :where(.bf-cluster) {
  --bf-cluster-space: var(--bf-space-2);
  align-items: flex-start;
  display: flex;
  flex-wrap: wrap;
  gap: var(--bf-cluster-space);
}

:where(.bf-theme) :where(.bf-cluster.is-dense) {
  --bf-cluster-space: var(--bf-space-1);
}

:where(.bf-theme) :where(.bf-cluster.is-nowrap) {
  flex-wrap: nowrap;
}

:where(.bf-theme) :where(.bf-cluster.is-split) {
  justify-content: space-between;
}

:where(.bf-theme) :where(.bf-prose) {
  display: grid;
  gap: var(--bf-section-space-shallow);
  inline-size: min(100%, var(--bf-measure));
}

${roleRules}
${headingEmphasisRule(Object.keys(tokens.roles))}
:where(.bf-theme) .bf-stack.is-metric-flush > :where(${metricFlushTextSelectors}):has(+ :where(${metricFlushTextSelectors})) {
  margin-block-end: 0;
}

:where(.bf-theme) .bf-stack.is-metric-flush > :where(${metricFlushTextSelectors}) + :where(${metricFlushTextSelectors}) {
  padding-block-start: 0;
}

${capEngineDemo}

:where(.bf-theme) :where(ul, ol) {
  margin-bottom: 0;
  padding-block-end: 0;
}

:where(.bf-theme) :where(.bf-prose :is(ul, ol):not(.bf-stack, .bf-grid, .bf-cluster)) {
  display: flow-root;
}

:where(.bf-theme) :where(.bf-prose ol) {
  padding-inline-start: calc(var(--bf-leading-mark-group-inset) + var(--bf-leading-mark-offset) - (var(--bf-leading-mark-size) * 0.5));
}

:where(.bf-theme) :where(.bf-prose ol > li) {
  padding-inline-start: calc(var(--bf-leading-mark-size) * 0.5);
}

:where(.bf-theme) :where(.bf-prose ul) {
  list-style: none;
  padding-inline-start: var(--bf-leading-mark-group-inset);
}

:where(.bf-theme) :where(.bf-prose ul > li) {
  padding-inline-start: var(--bf-leading-mark-offset);
  position: relative;
}

:where(.bf-theme) :where(.bf-prose ul > li)::before {
  background: currentColor;
  block-size: var(--bf-list-marker-dot-size);
  border-radius: 50%;
  content: "";
  inline-size: var(--bf-list-marker-dot-size);
  inset-block-start: calc(var(--bf-tick-box-offset) + ((var(--bf-leading-mark-size) - var(--bf-list-marker-dot-size)) * 0.5));
  inset-inline-start: calc((var(--bf-leading-mark-size) - var(--bf-list-marker-dot-size)) * 0.5);
  position: absolute;
}

:where(.bf-theme) :where(.bf-prose li) {
  margin: 0 0 ${roleMarginBottomVar("body", baselineCompensation(body.lineHeight, body.nudgeTop, baselineUnit))};
  padding-block-end: 0rem;
  padding-block-start: ${roleNudgeStartVar("body", body.nudgeTop)};
}

:where(.bf-theme) :where(.bf-prose blockquote) {
  color: var(--bf-color-text-default);
  font-family: ${roleFontFamilyVar("body", body.fontStack)};
  font-size: ${roleFontSizeVar("body", body.fontSize)};
  font-style: ${roleFontStyleVar("body", body.fontStyle ?? "normal")};
  font-weight: ${roleFontWeightVar("body", body.fontWeight ?? 400)};
  line-height: ${roleLineHeightVar("body", body.lineHeight)};
  margin-bottom: ${roleMarginBottomVar("body", baselineCompensation(body.lineHeight, body.nudgeTop, baselineUnit))};
  max-inline-size: var(--bf-measure);
  padding-block-end: 0rem;
  padding-block-start: ${roleNudgeStartVar("body", body.nudgeTop)};
}

:where(.bf-theme) :where(hr) {
  background: var(--bf-color-rule);
  block-size: 0.0625rem;
  border: 0;
  inline-size: 100%;
  /* Reserve one half-rem rhythm step after the rule, including its */
  /* thickness, so borderless content does not touch the divider. */
  margin: 0 0 calc(var(--bf-field-gap) - 0.0625rem);
}

/* Highlight rules share the same scalable emphasis-bar geometry as active
 * navigation, tabs, notifications, and document-navigation markers. */
:where(.bf-theme) :where(hr.is-highlighted) {
  block-size: var(--bf-bar-thickness);
  margin-block-end: calc(var(--bf-field-gap) - var(--bf-bar-thickness));
}

${tokenRowStroke.owner}

:where(.bf-theme) :where(.bf-token-row) {
  display: grid;
  gap: var(--bf-space-1);
  padding-top: var(--bf-space-2);
}

:where(.bf-theme) :where(.bf-token-row:first-child) {
  --bf-stroke-width: 0rem;
  padding-top: 0;
}

${tokenRowStroke.painter}

${componentsCss(
  tokens,
  themeSurfaces,
  tableDensityScopes
)}

${gridCss(appScopes)}${presetCss}
`;
}
