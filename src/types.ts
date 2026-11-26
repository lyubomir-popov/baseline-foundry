import type { ResolvedDtcgSpacing, ResolvedDtcgSpacingDensity } from "./dtcg-spacing.js";

export interface ThemeFontFile {
  family: string;
  path: string;
  cssFamily?: string;
  fontStyle?: string;
  fontWeight?: string;
  fontStretch?: string;
  fontDisplay?: string;
  emitFontFace?: boolean;
  runtimeOnly?: boolean;
}

export interface ThemeElementCompactConfig {
  fontSize: number;
  lineHeight: number;
}

export interface ThemeElementConfig {
  identifier: string;
  fontSize: number;
  lineHeight: number;
  spaceAfter: number;
  fontFamily?: string;
  fontWeight?: number;
  fontStyle?: string;
  fontVariantCaps?: string;
  letterSpacing?: string;
  textTransform?: string;
  /** Size used below the large viewport breakpoint (type scale §8.3). */
  compact?: ThemeElementCompactConfig;
}

export interface ThemeLayoutConfig {
  contentMaxWidthRem: number;
  contentPaddingInlineRem: number;
  measureRem: number;
  sectionSpaceBaselineUnits: number;
  sectionSpaceShallowBaselineUnits: number;
  sectionSpaceDeepBaselineUnits: number;
  stripSpaceBaselineUnits: number;
  gridGapInlineBaselineUnits: number;
  gridGapBlockBaselineUnits: number;
  pageMarginBaselineUnits: number;
}

export interface ThemeComponentsConfig {
  borderWidthRem: number;
  radiusRem: number;
  inlineInsetFieldUnits: number;
  inlineInsetActionUnits: number;
  markGapInlineUnits: number;
  controlBlockInsetBaselineUnits: number;
  controlVisualSizeRem: number;
  fieldGapBaselineUnits: number;
  panelPaddingInlineUnits: number;
  panelPaddingBlockBaselineUnits: number;
}

export interface ThemeConfig {
  baselineUnit: number;
  inlineUnitRem: number;
  fontFiles: ThemeFontFile[];
  fontStacks: Record<string, string>;
  elements: ThemeElementConfig[];
  roles: Record<string, string>;
  layout: ThemeLayoutConfig;
  components: ThemeComponentsConfig;
}

export interface BaselineGeneratorElementToken {
  fontSize: string;
  lineHeight: string;
  fontFamily?: string;
  fontWeight?: number;
  fontStyle?: string;
  spaceAfter: string;
  nudgeTop: string;
}

export interface BaselineGeneratorTokens {
  baselineUnit: string;
  fontFiles: ThemeFontFile[];
  elements: Record<string, BaselineGeneratorElementToken>;
}

export interface TypographyCompactToken {
  fontSize: string;
  lineHeight: string;
  nudgeTop: string;
  marginBottom: string;
}

export interface TypographyToken extends BaselineGeneratorElementToken {
  identifier: string;
  fontStack: string;
  marginBottom: string;
  fontVariantCaps?: string;
  letterSpacing?: string;
  textTransform?: string;
  compact?: TypographyCompactToken;
}

export interface LayoutTokens {
  contentMaxWidth: string;
  contentPaddingInline: string;
  measure: string;
  sectionSpace: string;
  sectionSpaceShallow: string;
  sectionSpaceDeep: string;
  stripSpace: string;
  gridGapInline: string;
  gridGapBlock: string;
  pageMargin: string;
}

export interface ComponentTokens {
  borderWidth: string;
  barThickness: string;
  radius: string;
  inlineInsetField: string;
  inlineInsetAction: string;
  inlineInsetContinuation: string;
  controlBlockInset: string;
  controlVisualSize: string;
  fieldGap: string;
  panelPaddingInline: string;
  panelPaddingBlock: string;
}

export interface ThemeTokens {
  baselineUnit: string;
  inlineUnit: string;
  canonicalSpacing?: ResolvedDtcgSpacing;
  canonicalSpacingDensity?: ResolvedDtcgSpacingDensity;
  spacing: ResolvedDtcgSpacing;
  spacingDensity: ResolvedDtcgSpacingDensity;
  fontFiles: ThemeFontFile[];
  fontStacks: Record<string, string>;
  roles: Record<string, TypographyToken>;
  elements: Record<string, TypographyToken>;
  layout: LayoutTokens;
  components: ComponentTokens;
}

export interface ThemeSurface {
  name: string;
  label?: string;
  className?: string;
  engine: string;
  configPath: string;
  baselineConfigPath: string;
  baselineTokensPath: string;
  tokens: ThemeTokens;
  metrics: BaselineGeneratorTokens;
}

export interface ThemeSurfaceManifestEntry {
  label?: string;
  className?: string;
  engine: string;
  tokens: ThemeTokens;
  metrics: BaselineGeneratorTokens;
}

export interface ThemeSurfaceManifest {
  defaultSurface: string;
  surfaces: Record<string, ThemeSurfaceManifestEntry>;
}

export interface BuildThemeResult {
  configPath: string;
  baselineConfigPath: string;
  baselineTokensPath: string;
  tokensPath: string;
  cssPath: string;
  surfaceManifestPath: string;
  tokens: ThemeTokens;
  css: string;
  surfaces: ThemeSurfaceManifest;
}

export interface DeriveBaselineTokensResult {
  configPath: string;
  baselineConfigPath: string;
  baselineTokensPath: string;
  tokens: BaselineGeneratorTokens;
}
