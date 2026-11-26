import fs from "node:fs/promises";
import path from "node:path";
import { generateFoundryCss } from "./css.js";
import {
  assertSpacingSetsEqual,
  canonicalProductForBuiltInTheme,
  dtcgSpacingValue,
  legacyThemeConfigSpacing,
  readCanonicalSpacingProduct,
  type DtcgSpacingTokenId,
  type ResolvedDtcgSpacing,
  type ResolvedDtcgSpacingDensity
} from "./dtcg-spacing.js";
import type { BuiltInThemeName, PresetName, TierName } from "./presets.js";
import { normalizeBuiltInThemeName, presetNames, resolveBuiltInThemePath, resolvePresetPath, resolveTierPath, tierNames } from "./presets.js";
import type {
  BaselineGeneratorElementToken,
  BaselineGeneratorTokens,
  BuildThemeResult,
  ComponentTokens,
  DeriveBaselineTokensResult,
  ThemeConfig,
  ThemeElementConfig,
  ThemeSurface,
  ThemeSurfaceManifest,
  ThemeTokens,
  TypographyToken
} from "./types.js";
import { readSpacingProviderProbeOption } from "./internal/spacing-provider-probe.js";
import { privateIndicatorTypography, type PrivateIndicatorTypography } from "./private-indicator-typography.js";

const indicatorTypographyBySurface = new WeakMap<ThemeSurface, PrivateIndicatorTypography>();

export interface AdditionalThemeSurfaceBuildConfig {
  name: string;
  configPath: string;
  className?: string;
  label?: string;
}

export interface BuildThemeFromConfigOptions {
  distDir?: string;
  baselineDir?: string;
  surfaceLabel?: string;
  additionalSurfaces?: AdditionalThemeSurfaceBuildConfig[];
}

function parseRem(remValue: string): number {
  return Number.parseFloat(remValue.replace("rem", ""));
}

function roundRemValue(value: number): number {
  return Math.round(value * 100000) / 100000;
}

function toRem(value: number): string {
  return `${roundRemValue(value)}rem`;
}

function compactIdentifier(identifier: string): string {
  return `${identifier}-compact`;
}

async function ensureDirectory(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

async function emptyDirectory(dirPath: string): Promise<void> {
  await ensureDirectory(dirPath);

  const entries = await fs.readdir(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const entryPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      await emptyDirectory(entryPath);
      continue;
    }

    await fs.rm(entryPath, { recursive: true, force: true });
  }
}

async function writeJsonFileAtomic(filePath: string, value: unknown): Promise<void> {
  const tempFilePath = `${filePath}.tmp`;
  await fs.writeFile(tempFilePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fs.rm(filePath, { force: true });
  await fs.rename(tempFilePath, filePath);
}

function assertFiniteNumberConfigField(value: unknown, fieldPath: string): void {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Theme config field "${fieldPath}" must be a finite number.`);
  }
}

const REQUIRED_LAYOUT_FIELDS = [
  "contentMaxWidthRem",
  "contentPaddingInlineRem",
  "measureRem",
  "sectionSpaceBaselineUnits",
  "sectionSpaceShallowBaselineUnits",
  "sectionSpaceDeepBaselineUnits",
  "stripSpaceBaselineUnits",
  "gridGapInlineBaselineUnits",
  "gridGapBlockBaselineUnits",
  "pageMarginBaselineUnits"
] as const satisfies readonly (keyof ThemeConfig["layout"])[];

const REQUIRED_COMPONENT_FIELDS = [
  "borderWidthRem",
  "radiusRem",
  "inlineInsetFieldUnits",
  "inlineInsetActionUnits",
  "markGapInlineUnits",
  "controlBlockInsetBaselineUnits",
  "controlVisualSizeRem",
  "fieldGapBaselineUnits",
  "panelPaddingInlineUnits",
  "panelPaddingBlockBaselineUnits"
] as const satisfies readonly (keyof ThemeConfig["components"])[];

function assertNoDuplicateRoleKeys(raw: string, configPath: string): void {
  const rolesMatch = raw.match(/"roles"\s*:\s*\{([\s\S]*?)\}/);
  if (!rolesMatch) {
    throw new Error(`Theme config "${configPath}" requires a roles object.`);
  }

  const seen = new Set<string>();
  for (const match of rolesMatch[1].matchAll(/^\s*"([^"]+)"\s*:/gm)) {
    const roleName = match[1];
    if (seen.has(roleName)) {
      throw new Error(`Theme config "${configPath}" contains duplicate role key "${roleName}".`);
    }
    seen.add(roleName);
  }
}

export function validateThemeConfig(config: ThemeConfig): void {
  if (!config.fontFiles.length) {
    throw new Error("Theme config requires at least one font file.");
  }

  if (!config.fontFiles.some(fontFile => !fontFile.runtimeOnly)) {
    throw new Error("Theme config requires at least one build-time font file.");
  }

  if (!config.elements.length) {
    throw new Error("Theme config requires at least one typography element.");
  }

  if (!config.roles.body) {
    throw new Error('Theme config requires a "body" role.');
  }

  if (!config.components) {
    throw new Error("Theme config requires a components block.");
  }

  assertFiniteNumberConfigField(config.baselineUnit, "baselineUnit");
  if (config.baselineUnit <= 0) {
    throw new Error('Theme config field "baselineUnit" must be greater than zero.');
  }
  assertFiniteNumberConfigField(config.inlineUnitRem, "inlineUnitRem");
  if (config.inlineUnitRem <= 0) {
    throw new Error('Theme config field "inlineUnitRem" must be greater than zero.');
  }

  for (const field of REQUIRED_LAYOUT_FIELDS) {
    assertFiniteNumberConfigField(config.layout[field], `layout.${field}`);
  }

  for (const field of REQUIRED_COMPONENT_FIELDS) {
    assertFiniteNumberConfigField(config.components[field], `components.${field}`);
  }

  if (config.components.borderWidthRem <= 0 || config.components.controlVisualSizeRem <= 0) {
    throw new Error("Component border width and control visual size must be greater than zero.");
  }

  if (
    config.components.radiusRem < 0 ||
    config.components.inlineInsetFieldUnits < 0 ||
    config.components.inlineInsetActionUnits < 0 ||
    config.components.markGapInlineUnits < 0 ||
    config.components.controlBlockInsetBaselineUnits < 0 ||
    config.components.fieldGapBaselineUnits < 0 ||
    config.components.panelPaddingInlineUnits < 0 ||
    config.components.panelPaddingBlockBaselineUnits < 0
  ) {
    throw new Error("Component radius, inline insets, gaps, and surface padding must be non-negative.");
  }

  for (const field of [
    "inlineInsetFieldUnits",
    "inlineInsetActionUnits",
    "markGapInlineUnits",
    "panelPaddingInlineUnits"
  ] as const) {
    if (!Number.isInteger(config.components[field])) {
      throw new Error(`Theme config field "components.${field}" must be a whole inline-unit count.`);
    }
  }

  if (
    config.components.inlineInsetFieldUnits > config.components.inlineInsetActionUnits
  ) {
    throw new Error("Component inline inset counts must be ordered field <= action.");
  }

  const elementIdentifiers = new Set<string>();
  for (const [index, element] of config.elements.entries()) {
    if (elementIdentifiers.has(element.identifier)) {
      throw new Error(`Theme config contains duplicate element identifier "${element.identifier}".`);
    }
    elementIdentifiers.add(element.identifier);
    assertFiniteNumberConfigField(element.fontSize, `elements[${index}].fontSize`);
    assertFiniteNumberConfigField(element.lineHeight, `elements[${index}].lineHeight`);
    assertFiniteNumberConfigField(element.spaceAfter, `elements[${index}].spaceAfter`);
    if (element.fontWeight !== undefined) {
      assertFiniteNumberConfigField(element.fontWeight, `elements[${index}].fontWeight`);
    }
    if (element.fontSize <= 0 || element.lineHeight <= 0) {
      throw new Error(`Theme element "${element.identifier}" requires positive fontSize and lineHeight values.`);
    }
    if (element.spaceAfter < 1) {
      throw new Error(`Theme element "${element.identifier}" requires spaceAfter >= 1 baseline unit so semantic margin is non-negative.`);
    }
    if (element.compact !== undefined) {
      assertFiniteNumberConfigField(element.compact.fontSize, `elements[${index}].compact.fontSize`);
      assertFiniteNumberConfigField(element.compact.lineHeight, `elements[${index}].compact.lineHeight`);
      if (element.compact.fontSize <= 0 || element.compact.lineHeight <= 0) {
        throw new Error(`Theme element "${element.identifier}" requires positive compact fontSize and lineHeight values.`);
      }
    }
  }

  for (const element of config.elements) {
    if (element.compact !== undefined && elementIdentifiers.has(compactIdentifier(element.identifier))) {
      throw new Error(`Theme element "${compactIdentifier(element.identifier)}" collides with the compact variant of "${element.identifier}".`);
    }
  }

  for (const [roleName, identifier] of Object.entries(config.roles)) {
    if (!elementIdentifiers.has(identifier)) {
      throw new Error(`Role "${roleName}" points to missing element "${identifier}".`);
    }
  }
}

export async function readThemeConfig(configPath: string): Promise<ThemeConfig> {
  const raw = await fs.readFile(configPath, "utf8");
  assertNoDuplicateRoleKeys(raw, configPath);
  const config = JSON.parse(raw) as ThemeConfig;
  validateThemeConfig(config);
  return config;
}

function createBaselineConfig(
  config: ThemeConfig,
  sourceConfigPath: string,
  baselineConfigPath: string
): Pick<ThemeConfig, "baselineUnit" | "fontFiles" | "elements"> {
  const sourceConfigDir = path.dirname(sourceConfigPath);
  const baselineConfigDir = path.dirname(baselineConfigPath);

  return {
    baselineUnit: config.baselineUnit,
    fontFiles: config.fontFiles.filter(fontFile => !fontFile.runtimeOnly).map(fontFile => {
      const absoluteFontPath = path.resolve(sourceConfigDir, fontFile.path);
      const relativeFontPath = path.relative(baselineConfigDir, absoluteFontPath).replace(/\\/g, "/");

      return {
        family: fontFile.family,
        path: relativeFontPath
      };
    }),
    elements: config.elements.flatMap((element: ThemeElementConfig) => {
      const measured = {
        identifier: element.identifier,
        fontSize: element.fontSize,
        lineHeight: element.lineHeight,
        spaceAfter: element.spaceAfter,
        fontFamily: element.fontFamily,
        fontWeight: element.fontWeight,
        fontStyle: element.fontStyle
      };
      // The metric engine measures the compact size as its own element so
      // its nudges come from the real font, not from scaling the desktop ones.
      return element.compact
        ? [measured, { ...measured, identifier: compactIdentifier(element.identifier), ...element.compact }]
        : [measured];
    })
  };
}

function createRuntimeFontFiles(config: ThemeConfig, sourceConfigPath: string, outputDir: string): ThemeConfig["fontFiles"] {
  const sourceConfigDir = path.dirname(sourceConfigPath);

  return config.fontFiles.map(fontFile => {
    const absoluteFontPath = path.resolve(sourceConfigDir, fontFile.path);
    const relativeFontPath = path.relative(outputDir, absoluteFontPath).replace(/\\/g, "/");

    return {
      ...fontFile,
      path: relativeFontPath
    };
  });
}

async function generateBaselineTokens(baselineConfigPath: string, outputDir: string): Promise<BaselineGeneratorTokens> {
  const moduleNamespace = await import("@lyubomir-popov/baseline-nudge-generator") as Record<string, unknown>;
  const generateFromConfig = (moduleNamespace.generateFromConfig ?? (moduleNamespace.default as Record<string, unknown> | undefined)?.generateFromConfig) as
    | ((configPath: string, outputDir?: string) => Promise<unknown>)
    | undefined;

  if (!generateFromConfig) {
    throw new Error("Unable to load generateFromConfig from @lyubomir-popov/baseline-nudge-generator.");
  }

  await generateFromConfig(baselineConfigPath, outputDir);
  const tokensPath = path.join(outputDir, "tokens.json");
  const raw = await fs.readFile(tokensPath, "utf8");
  return JSON.parse(raw) as BaselineGeneratorTokens;
}

function closingMarginBottom(token: BaselineGeneratorElementToken, config: ThemeConfig): string {
  const lineHeight = parseRem(token.lineHeight);
  const nudge = parseRem(token.nudgeTop);
  const occupiedWithMinimumCompensation = lineHeight + (2 * nudge);
  const closedBlockSize = Math.ceil((occupiedWithMinimumCompensation / config.baselineUnit) - 1e-10) * config.baselineUnit;
  return toRem(closedBlockSize - lineHeight - nudge);
}

function toTypographyToken(
  identifier: string,
  token: BaselineGeneratorElementToken,
  config: ThemeConfig,
  compactToken?: BaselineGeneratorElementToken
): TypographyToken {
  const elementConfig = config.elements.find(element => element.identifier === identifier);
  const fontFamily = token.fontFamily ?? config.fontFiles[0]?.family ?? "sans";
  const fontStack = config.fontStacks[fontFamily] ?? fontFamily;

  return {
    ...token,
    identifier,
    fontFamily,
    fontStack,
    marginBottom: closingMarginBottom(token, config),
    fontVariantCaps: elementConfig?.fontVariantCaps,
    letterSpacing: elementConfig?.letterSpacing,
    textTransform: elementConfig?.textTransform,
    ...(compactToken ? {
      compact: {
        fontSize: compactToken.fontSize,
        lineHeight: compactToken.lineHeight,
        nudgeTop: compactToken.nudgeTop,
        marginBottom: closingMarginBottom(compactToken, config)
      }
    } : {})
  };
}

function spacingRem(spacing: ResolvedDtcgSpacing, id: DtcgSpacingTokenId): string {
  return dtcgSpacingValue(spacing[id]);
}

function buildComponentTokens(config: ThemeConfig, spacing: ResolvedDtcgSpacing): ComponentTokens {
  const bodyIdentifier = config.roles.body;
  const body = config.elements.find(element => element.identifier === bodyIdentifier);
  if (!body) {
    throw new Error(`Cannot derive continuation inset: body role ${JSON.stringify(bodyIdentifier)} has no matching element.`);
  }
  const controlBlockInset = spacingRem(spacing, "spacing.inset.control.block");
  // Root-size text adds this inset to both metric edges; only a whole number
  // of baseline units keeps that seat closed on the grid.
  const controlInsetUnits = parseRem(controlBlockInset) / config.baselineUnit;
  if (Math.abs(controlInsetUnits - Math.round(controlInsetUnits)) > 1e-6) {
    throw new Error(`spacing.inset.control.block (${controlBlockInset}) must be a whole number of ${config.baselineUnit}rem baseline units.`);
  }
  return {
    borderWidth: toRem(config.components.borderWidthRem),
    // Vanilla's shared $bar-thickness is represented as 0.1875rem so emphasis
    // bars and thin borders both scale with root text sizing.
    barThickness: toRem(3 / 16),
    radius: toRem(config.components.radiusRem),
    inlineInsetField: spacingRem(spacing, "spacing.inset.input.inline"),
    inlineInsetAction: spacingRem(spacing, "spacing.inset.action.inline"),
    inlineInsetContinuation: toRem(
      parseRem(spacingRem(spacing, "spacing.inset.input.inline")) +
      body.fontSize +
      parseRem(spacingRem(spacing, "spacing.gap.mark.inline"))
    ),
    controlBlockInset,
    controlVisualSize: toRem(config.components.controlVisualSizeRem),
    fieldGap: spacingRem(spacing, "spacing.gap.item.block"),
    panelPaddingInline: spacingRem(spacing, "spacing.inset.surface.standard.inline"),
    panelPaddingBlock: spacingRem(spacing, "spacing.inset.surface.standard.block")
  };
}

function buildThemeTokens(
  config: ThemeConfig,
  baselineTokens: BaselineGeneratorTokens,
  spacing: ResolvedDtcgSpacing,
  spacingDensity: ResolvedDtcgSpacingDensity,
  canonicalSpacing?: ResolvedDtcgSpacing,
  canonicalSpacingDensity?: ResolvedDtcgSpacingDensity
): ThemeTokens {
  const compactIdentifiers = new Set(config.elements.filter(element => element.compact).map(element => compactIdentifier(element.identifier)));
  const elements = Object.fromEntries(
    Object.entries(baselineTokens.elements)
      .filter(([identifier]) => !compactIdentifiers.has(identifier))
      .map(([identifier, token]) => [identifier, toTypographyToken(identifier, token, config, baselineTokens.elements[compactIdentifier(identifier)])])
  );

  const roles = Object.fromEntries(
    Object.entries(config.roles).map(([roleName, identifier]) => {
      const roleToken = elements[identifier];
      if (!roleToken) {
        throw new Error(`Missing generated token for role "${roleName}" / identifier "${identifier}".`);
      }
      return [roleName, roleToken];
    })
  );

  const body = roles.body;
  if (!body) {
    throw new Error('Theme tokens require a generated "body" role.');
  }

  const nestedLineHeight = parseRem(body.lineHeight) - parseRem(baselineTokens.baselineUnit);
  if (nestedLineHeight < parseRem(body.fontSize)) {
    throw new Error(
      `Nested line ${toRem(nestedLineHeight)} cannot contain the body font ${body.fontSize}.`
    );
  }
  if (nestedLineHeight < config.components.controlVisualSizeRem) {
    throw new Error(
      `Nested line ${toRem(nestedLineHeight)} cannot contain the control visual ${toRem(config.components.controlVisualSizeRem)}.`
    );
  }
  return {
    baselineUnit: spacingRem(spacing, "spacing.baseline"),
    inlineUnit: toRem(config.inlineUnitRem),
    canonicalSpacing,
    canonicalSpacingDensity,
    spacing,
    spacingDensity,
    fontFiles: config.fontFiles,
    fontStacks: config.fontStacks,
    roles,
    elements,
    layout: {
      contentMaxWidth: toRem(config.layout.contentMaxWidthRem),
      contentPaddingInline: toRem(config.layout.contentPaddingInlineRem),
      measure: toRem(config.layout.measureRem),
      sectionSpace: spacingRem(spacing, "spacing.gap.section.block"),
      sectionSpaceShallow: spacingRem(spacing, "spacing.gap.group.block"),
      sectionSpaceDeep: toRem(config.layout.sectionSpaceDeepBaselineUnits * config.baselineUnit),
      stripSpace: toRem(config.layout.stripSpaceBaselineUnits * config.baselineUnit),
      gridGapInline: toRem(config.layout.gridGapInlineBaselineUnits * config.baselineUnit),
      gridGapBlock: toRem(config.layout.gridGapBlockBaselineUnits * config.baselineUnit),
      pageMargin: toRem(config.layout.pageMarginBaselineUnits * config.baselineUnit)
    },
    components: buildComponentTokens(config, spacing)
  };
}

function inferBuiltInPresetName(resolvedConfigPath: string): BuiltInThemeName | undefined {
  for (const tierName of tierNames) {
    if (resolvedConfigPath === resolveTierPath(tierName)) {
      return tierName;
    }
  }

  for (const presetName of presetNames) {
    if (resolvedConfigPath === resolveBuiltInThemePath(presetName)) {
      return presetName;
    }
  }

  return undefined;
}

function inferSurfaceName(resolvedConfigPath: string): string {
  const builtInName = inferBuiltInPresetName(resolvedConfigPath);
  if (builtInName) {
    return normalizeBuiltInThemeName(builtInName);
  }

  return path.parse(resolvedConfigPath).name;
}

function surfaceClassName(surfaceName: string): string | undefined {
  return tierNames.includes(surfaceName as TierName) ? `bf-tier-${surfaceName}` : undefined;
}

function runtimeMetricsTokens(
  baselineTokens: BaselineGeneratorTokens,
  runtimeFontFiles: ThemeConfig["fontFiles"]
): BaselineGeneratorTokens {
  const metricFamilies = new Set(
    Object.values(baselineTokens.elements)
      .map(token => token.fontFamily)
      .filter((family): family is string => typeof family === "string")
  );

  return {
    ...baselineTokens,
    fontFiles: runtimeFontFiles
      .filter(fontFile => !fontFile.runtimeOnly)
      .filter(fontFile => metricFamilies.size === 0 || metricFamilies.has(fontFile.family))
      .map(fontFile => ({ ...fontFile }))
  };
}

function buildSurfaceManifest(defaultSurface: string, surfaces: ThemeSurface[]): ThemeSurfaceManifest {
  return {
    defaultSurface,
    surfaces: Object.fromEntries(
      surfaces.map(surface => [surface.name, {
        label: surface.label,
        className: surface.className,
        engine: surface.engine,
        tokens: surface.tokens,
        metrics: surface.metrics
      }])
    )
  };
}

async function buildThemeSurface(
  name: string,
  resolvedConfigPath: string,
  baselineDir: string,
  outputDir: string,
  options: {
    className?: string;
    label?: string;
    engine?: string;
    spacingArtifactPath?: string;
    skipSpacingGeometryAssertion?: boolean;
  } = {}
): Promise<ThemeSurface> {
  const config = await readThemeConfig(resolvedConfigPath);
  const builtInName = inferBuiltInPresetName(resolvedConfigPath);
  const legacyProduct = legacyThemeConfigSpacing(config);
  const canonicalProduct = builtInName
    ? await readCanonicalSpacingProduct(canonicalProductForBuiltInTheme(builtInName), {
      artifactPath: options.spacingArtifactPath
    })
    : undefined;
  const spacing = structuredClone(canonicalProduct?.spacing ?? legacyProduct.spacing);
  const spacingDensity = structuredClone(canonicalProduct?.density ?? legacyProduct.density);

  if (builtInName && !options.skipSpacingGeometryAssertion) {
    assertSpacingSetsEqual(
      spacing,
      legacyProduct.spacing,
      `Built-in ${builtInName} spacing authoring assertion (update the generated Spec 024 provider and matching tier counts together)`
    );
  }

  const resolvedBaselineDir = path.resolve(baselineDir);
  const resolvedOutputDir = path.resolve(outputDir);

  await ensureDirectory(resolvedBaselineDir);

  const baselineConfigFileName = `${path.parse(resolvedConfigPath).name}.baseline.json`;
  const baselineConfigPath = path.join(resolvedBaselineDir, baselineConfigFileName);

  await writeJsonFileAtomic(baselineConfigPath, createBaselineConfig(config, resolvedConfigPath, baselineConfigPath));

  const baselineTokens = await generateBaselineTokens(baselineConfigPath, resolvedBaselineDir);
  const runtimeConfig: ThemeConfig = {
    ...config,
    fontFiles: createRuntimeFontFiles(config, resolvedConfigPath, resolvedOutputDir)
  };

  const surface: ThemeSurface = {
    name,
    label: options.label,
    className: options.className,
    engine: options.engine ?? "metrics-compensated",
    configPath: resolvedConfigPath,
    baselineConfigPath,
    baselineTokensPath: path.join(resolvedBaselineDir, "tokens.json"),
    tokens: buildThemeTokens(
      runtimeConfig,
      baselineTokens,
      spacing,
      spacingDensity,
      canonicalProduct?.spacing,
      canonicalProduct?.density
    ),
    metrics: runtimeMetricsTokens(baselineTokens, runtimeConfig.fontFiles)
  };

  if (builtInName) {
    indicatorTypographyBySurface.set(
      surface,
      privateIndicatorTypography(surface.tokens, canonicalProductForBuiltInTheme(builtInName))
    );
  }

  return surface;
}

async function buildRelatedTierSurfaces(
  resolvedConfigPath: string,
  currentSurfaceName: string,
  baselineDir: string,
  outputDir: string,
  spacingArtifactPath?: string,
  skipSpacingGeometryAssertion?: boolean
): Promise<ThemeSurface[]> {
  if (!inferBuiltInPresetName(resolvedConfigPath)) {
    return [];
  }

  const surfaces: ThemeSurface[] = [];

  for (const tierName of tierNames) {
    if (tierName === currentSurfaceName) {
      continue;
    }

    surfaces.push(await buildThemeSurface(
      tierName,
      resolveTierPath(tierName),
      path.join(baselineDir, "surfaces", tierName),
      outputDir,
      {
        className: `bf-tier-${tierName}`,
        spacingArtifactPath,
        skipSpacingGeometryAssertion
      }
    ));
  }

  return surfaces;
}

async function buildAdditionalThemeSurfaces(
  surfaceConfigs: AdditionalThemeSurfaceBuildConfig[],
  baselineDir: string,
  outputDir: string,
  spacingArtifactPath?: string,
  skipSpacingGeometryAssertion?: boolean
): Promise<ThemeSurface[]> {
  const surfaces: ThemeSurface[] = [];

  for (const surfaceConfig of surfaceConfigs) {
    surfaces.push(await buildThemeSurface(
      surfaceConfig.name,
      path.resolve(surfaceConfig.configPath),
      path.join(baselineDir, "surfaces", surfaceConfig.name),
      outputDir,
      {
        className: surfaceConfig.className,
        label: surfaceConfig.label,
        spacingArtifactPath,
        skipSpacingGeometryAssertion
      }
    ));
  }

  return surfaces;
}

function assertUniqueSurfaceNames(surfaces: ThemeSurface[]): void {
  const names = new Set<string>();

  for (const surface of surfaces) {
    if (names.has(surface.name)) {
      throw new Error(`Duplicate surface name "${surface.name}" in build output.`);
    }

    names.add(surface.name);
  }
}

async function buildTheme(
  resolvedConfigPath: string,
  distDir: string,
  baselineDir: string,
  options: {
    surfaceLabel?: string;
    additionalSurfaces?: AdditionalThemeSurfaceBuildConfig[];
    spacingArtifactPath?: string;
    skipSpacingGeometryAssertion?: boolean;
  } = {}
): Promise<BuildThemeResult> {
  const resolvedDistDir = path.resolve(distDir);
  const resolvedBaselineDir = path.resolve(baselineDir);

  await ensureDirectory(resolvedDistDir);
  await emptyDirectory(resolvedBaselineDir);

  const builtInName = inferBuiltInPresetName(resolvedConfigPath);
  const defaultSurfaceName = inferSurfaceName(resolvedConfigPath);
  const defaultSurface = await buildThemeSurface(
    defaultSurfaceName,
    resolvedConfigPath,
    resolvedBaselineDir,
    resolvedDistDir,
    {
      label: options.surfaceLabel,
      className: surfaceClassName(defaultSurfaceName),
      spacingArtifactPath: options.spacingArtifactPath,
      skipSpacingGeometryAssertion: options.skipSpacingGeometryAssertion
    }
  );
  const relatedSurfaces = await buildRelatedTierSurfaces(
    resolvedConfigPath,
    defaultSurfaceName,
    resolvedBaselineDir,
    resolvedDistDir,
    options.spacingArtifactPath,
    options.skipSpacingGeometryAssertion
  );
  const additionalSurfaces = await buildAdditionalThemeSurfaces(
    options.additionalSurfaces ?? [],
    resolvedBaselineDir,
    resolvedDistDir,
    options.spacingArtifactPath,
    options.skipSpacingGeometryAssertion
  );
  const surfaces = [defaultSurface, ...relatedSurfaces, ...additionalSurfaces];
  assertUniqueSurfaceNames(surfaces);
  const surfaceManifest = buildSurfaceManifest(defaultSurfaceName, surfaces);
  const indicatorSurfaceTypography = Object.fromEntries(
    surfaces.flatMap(surface => {
      const typography = indicatorTypographyBySurface.get(surface);
      return surface.className && typography ? [[surface.className, typography]] : [];
    })
  );
  const css = generateFoundryCss(defaultSurface.tokens, {
    indicatorTypography: indicatorTypographyBySurface.get(defaultSurface),
    indicatorSurfaceTypography,
    presetName: builtInName,
    themeSurfaces: surfaces.filter(surface => surface.className)
  });

  const tokensPath = path.join(resolvedDistDir, "tokens.json");
  const cssPath = path.join(resolvedDistDir, "styles.css");
  const surfaceManifestPath = path.join(resolvedDistDir, "surfaces.json");
  await fs.writeFile(tokensPath, `${JSON.stringify(defaultSurface.tokens, null, 2)}\n`, "utf8");
  await fs.writeFile(cssPath, css, "utf8");
  await fs.writeFile(surfaceManifestPath, `${JSON.stringify(surfaceManifest, null, 2)}\n`, "utf8");

  return {
    configPath: resolvedConfigPath,
    baselineConfigPath: defaultSurface.baselineConfigPath,
    baselineTokensPath: defaultSurface.baselineTokensPath,
    tokensPath,
    cssPath,
    surfaceManifestPath,
    tokens: defaultSurface.tokens,
    css,
    surfaces: surfaceManifest
  };
}

export async function buildThemeFromConfig(
  configPath = path.resolve("config/tiers/editorial.json"),
  options: BuildThemeFromConfigOptions = {}
): Promise<BuildThemeResult> {
  const spacingProviderProbe = readSpacingProviderProbeOption(options);
  const resolvedConfigPath = path.resolve(configPath);
  const distDir = options.distDir ?? "dist";
  const baselineDir = options.baselineDir ?? "generated/baseline";
  return buildTheme(resolvedConfigPath, distDir, baselineDir, {
    surfaceLabel: options.surfaceLabel,
    additionalSurfaces: options.additionalSurfaces,
    spacingArtifactPath: spacingProviderProbe?.spacingArtifactPath,
    skipSpacingGeometryAssertion: Boolean(spacingProviderProbe)
  });
}

export async function buildThemeFromTier(tier: TierName): Promise<BuildThemeResult> {
  return buildThemeFromConfig(resolveTierPath(tier), {
    distDir: path.join("dist", "tiers", tier),
    baselineDir: path.join("generated", "baseline", "tiers", tier)
  });
}

export async function buildThemeFromPreset(preset: PresetName): Promise<BuildThemeResult> {
  return buildThemeFromConfig(resolvePresetPath(preset), {
    distDir: path.join("dist", "presets", preset),
    baselineDir: path.join("generated", "baseline", preset)
  });
}

export async function deriveBaselineTokensFromConfig(
  configPath = path.resolve("config/tiers/editorial.json"),
  options: { baselineDir?: string; } = {}
): Promise<DeriveBaselineTokensResult> {
  const resolvedConfigPath = path.resolve(configPath);
  const baselineDir = options.baselineDir ?? "generated/baseline";
  const resolvedBaselineDir = path.resolve(baselineDir);

  await emptyDirectory(resolvedBaselineDir);

  const config = await readThemeConfig(resolvedConfigPath);
  const baselineConfigFileName = `${path.parse(resolvedConfigPath).name}.baseline.json`;
  const baselineConfigPath = path.join(resolvedBaselineDir, baselineConfigFileName);

  await writeJsonFileAtomic(baselineConfigPath, createBaselineConfig(config, resolvedConfigPath, baselineConfigPath));

  const tokens = await generateBaselineTokens(baselineConfigPath, resolvedBaselineDir);

  return {
    configPath: resolvedConfigPath,
    baselineConfigPath,
    baselineTokensPath: path.join(resolvedBaselineDir, "tokens.json"),
    tokens
  };
}
