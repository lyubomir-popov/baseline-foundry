/*
 * SP-17 focus coverage proof. Every keyboard stop on every component page
 * shows one 2px inward ring whose whole band is visible: no later paint may
 * cover any device pixel of any straight edge, in any built-in tier, in light,
 * dark and forced colors, at 100% and 150%.
 *
 *   npm run qa:focus                      full matrix
 *   npm run qa:focus -- --self-test       the proof must reject known covers
 *   npm run qa:focus -- --pages=a,b --tiers=os --modes=forced --zooms=1.5
 *
 * Every occurrence is measured: a repeated component can sit in different
 * surroundings. Unmeasured, known-open or accepted states must match an exact specimen
 * below, with its configurations, verified condition and count.
 */
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { closeServer, componentPages, createStaticServer, waitForFonts } from "./component-demo-shared.ts";
import { tierNames } from "../src/presets.ts";

const require = createRequire(import.meta.url);
const { PNG } = require(path.resolve("node_modules/playwright-core/lib/utilsBundle.js")) as { PNG: { sync: { read(buffer: Buffer): Image } } };

interface Image { width: number; height: number; data: Buffer; }
type Rgb = [number, number, number];
interface Box { left: number; top: number; right: number; bottom: number; }
interface RingOwner { tag: string; className: string; part: string; color: string; rect: Box; radius: number; }
interface Setup {
  focusVisible: boolean;
  owners: Array<{ tag: string; className: string; parts: string[]; rect: Box; ring: RingOwner | null; fragmented: boolean }>;
  hiddenChanges: string[];
  covered: boolean;
  cover: string;
  coverIsOpenDrawer: boolean;
  range: { rect: Box; expected: string } | null;
  rangeHostRing: boolean;
}
interface EdgeResult { positions: number; sampled: number; masked: number; broken: number; curved: boolean; shadeExplained: number; firstBroken?: { at: number; pixels: Rgb[] }; }
interface TargetResult {
  page: string;
  tier: string;
  signature: string;
  occurrence?: number;
  conditions?: string[];
  status: string;
  reason?: string;
  owners?: string[];
  hiddenChanges?: string[];
  outside?: number;
  clipped?: number;
  persistent?: number;
  thumbRing?: { focused: number; blurred: number };
  ring?: { owner: string; part: string; expected: Rgb; edges: Record<string, EdgeResult> };
}
interface ConfigResult { zoom: number; mode: string; errors: string[]; results: TargetResult[]; noStops: string[]; }

const args = new Map(process.argv.slice(2).map(argument => {
  const [key, value = "true"] = argument.replace(/^--/, "").split("=");
  return [key, value] as const;
}));
const list = (key: string, fallback: string[]) => args.get(key)?.split(",").filter(Boolean) ?? fallback;
const outDir = path.resolve(args.get("out") ?? "tmp/qa/focus-coverage");

/* engine-smoke is the locked engine surface, not a component page. */
const excludedPages = new Map([["engine-smoke", "locked engine surface; not a component"]]);
const proofPages = componentPages.filter(page => page.verification !== "screenshot-only" && !excludedPages.has(page.name));

/* The only states that may go unmeasured (skip) or stay unresolved
 * (known-open, accepted). Each entry is one verified specimen: an exact page
 * and signature, the configurations it occurs in, the condition the proof
 * verifies on every occurrence, and which occurrences of that signature
 * (1-based, in document order) it covers in each matching configuration and
 * tier. Any other skip, a different occurrence, a failed condition or a
 * different failure fails the proof. */
interface Specimen {
  kind: "skip" | "known-open" | "accepted";
  page: string;
  status: string;
  signature: string;
  reason?: string;
  tiers?: string[];
  modes?: string[];
  zooms?: number[];
  occurrences: number[];
  condition: string;
  note: string;
}
const specimens: Specimen[] = [
  { kind: "skip", page: "basic-section", status: "fragmented", signature: "a|||bf-basic-section-title-link|bf-basic-section-header|,,,", tiers: ["editorial"], zooms: [1], occurrences: [1], condition: "multiple-line-fragments", note: "the link wraps, so its outline paints per line fragment with no single rectangular edge to sample (verified: more than one client rect)" },
  { kind: "skip", page: "basic-section", status: "fragmented", signature: "a|||bf-basic-section-title-link|bf-basic-section-header|,,,", tiers: ["editorial","documentation"], zooms: [1.5], occurrences: [1], condition: "multiple-line-fragments", note: "the link wraps, so its outline paints per line fragment with no single rectangular edge to sample (verified: more than one client rect)" },
  { kind: "skip", page: "rich-list-vertical", status: "fragmented", signature: "a||||bf-rich-list-copy|,,,", tiers: ["editorial","documentation"], occurrences: [1], condition: "multiple-line-fragments", note: "the link wraps, so its outline paints per line fragment with no single rectangular edge to sample (verified: more than one client rect)" },
  { kind: "skip", page: "media-object", status: "fragmented", signature: "a||||bf-media-object-title|,,,", tiers: ["editorial","documentation"], occurrences: [1], condition: "multiple-line-fragments", note: "the link wraps, so its outline paints per line fragment with no single rectangular edge to sample (verified: more than one client rect)" },
  { kind: "skip", page: "application-layout", status: "fragmented", signature: "a||||bf-table|,,,", tiers: ["editorial"], zooms: [1.5], occurrences: [1, 3], condition: "multiple-line-fragments", note: "the link wraps, so its outline paints per line fragment with no single rectangular edge to sample (verified: more than one client rect)" },
  { kind: "skip", page: "side-navigation", status: "covered", signature: "button|button||bf-side-navigation-toggle|bf-side-navigation|,,,true", zooms: [1.5], occurrences: [1], condition: "open-drawer-covers-it", note: "at 960px the demo's Side Navigation drawer is open and covers the page beneath it, including this stop (verified: the drawer's toggle is expanded and the drawer is on top)" },
  { kind: "skip", page: "side-navigation", status: "covered", signature: "div||separator|bf-application-aside-resize-handle|bf-aside|,,,", zooms: [1.5], occurrences: [1], condition: "open-drawer-covers-it", note: "at 960px the demo's Side Navigation drawer is open and covers the page beneath it, including this stop (verified: the drawer's toggle is expanded and the drawer is on top)" },
  { kind: "skip", page: "side-navigation", status: "covered", signature: "a|||bf-top-navigation-link|bf-top-navigation-logo|,,,", zooms: [1.5], occurrences: [2], condition: "open-drawer-covers-it", note: "at 960px the demo's Side Navigation drawer is open and covers the page beneath it, including this stop (verified: the drawer's toggle is expanded and the drawer is on top)" },
  { kind: "skip", page: "side-navigation", status: "covered", signature: "a|||bf-side-navigation-link|bf-side-navigation-item|,,,", zooms: [1.5], occurrences: [10, 11, 12, 13, 14, 15], condition: "open-drawer-covers-it", note: "at 960px the demo's Side Navigation drawer is open and covers the page beneath it, including this stop (verified: the drawer's toggle is expanded and the drawer is on top)" },
  { kind: "skip", page: "side-navigation", status: "covered", signature: "button|button||bf-side-navigation-accordion-button|bf-side-navigation-item|,,,true", zooms: [1.5], occurrences: [2], condition: "open-drawer-covers-it", note: "at 960px the demo's Side Navigation drawer is open and covers the page beneath it, including this stop (verified: the drawer's toggle is expanded and the drawer is on top)" },
  { kind: "skip", page: "side-navigation", status: "covered", signature: "a|||bf-side-navigation-link|bf-side-navigation-item|,,page,", zooms: [1.5], occurrences: [2], condition: "open-drawer-covers-it", note: "at 960px the demo's Side Navigation drawer is open and covers the page beneath it, including this stop (verified: the drawer's toggle is expanded and the drawer is on top)" },
];
/* Keyboard stops each page must have in every tier and mode, at 100% and,
 * where its 960px layout differs, at 150%. Fewer stops fail: a stop that is
 * no longer focusable or visible is a stop the proof no longer measures. */
const expectedStops: Record<string, number | [number, number]> = {"typography":0,"prose":1,"layout":0,"grid":0,"docs-layout":[3,1],"page-shell":[3,1],"application-shell":2,"application-layout":17,"stage-shell":0,"drawer-panel":7,"form-atlas":40,"button":16,"actions":11,"text-input":1,"color-input":2,"select":1,"checkbox":1,"radio":1,"range":4,"file-input":1,"validation":3,"credential-validation":6,"switch":1,"chip":11,"badge":1,"status-label":0,"icon":0,"list":0,"inline-list":6,"tiered-list":1,"cta-block":5,"basic-section":2,"cta-section":3,"text-spotlight":1,"hero":4,"quote-wrapper":2,"rich-list-horizontal":3,"rich-list-vertical":4,"tab-section":11,"sticky-footer":6,"equal-height-row":0,"equal-heights":13,"empty-state":7,"figure":0,"aspect":0,"table":2,"table-sortable":6,"table-expanding":3,"table-mobile-card":0,"logo-section":7,"linked-logo-section":13,"media-object":1,"data-spotlight":4,"divided-section":0,"table-of-contents":11,"search-box":3,"search-and-filter":15,"code-snippet":3,"list-tree":4,"tabs":8,"panel-tabs":3,"accordion":2,"side-navigation":[23,25],"top-navigation":[7,3],"in-page-navigation":10,"navigation-reduced":[5,3],"modal":6,"choice-row":3,"inline-options":3,"segmented-control":3,"breadcrumbs":2,"pagination":5,"article-pagination":8,"skip-link":1,"contextual-menu":1,"tooltip":2,"cards":5,"content-card":[18,16],"option-card":2,"notice":0,"notification":4,"panel-pressure":0,"editorial-pressure":0,"narrow-panel":7};
const specimenApplies = (entry: Specimen, zoom: number, mode: string, tier: string) =>
  (!entry.tiers || entry.tiers.includes(tier)) && (!entry.modes || entry.modes.includes(mode)) && (!entry.zooms || entry.zooms.includes(zoom));

/* A revealed tooltip's elevation shadow tints a ring by up to 9 levels; the
 * near-colour cover the proof must reject is 20 levels away. */
const ringTolerance = 10;
/* An antialiased band pixel must sit near the line between ring and
 * background; Skia's coverage blending strays up to about 7 levels from it. */
const blendResidual = 12;
const changeThreshold = 24;
const decode = (buffer: Buffer) => PNG.sync.read(buffer);
const pixel = (image: Image, x: number, y: number): Rgb => {
  const index = (image.width * y + x) << 2;
  return [image.data[index], image.data[index + 1], image.data[index + 2]];
};
const distance = (a: Rgb, b: Rgb) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

async function runConfig(browser: Browser, origin: string, zoom: number, mode: string, pages: typeof proofPages, tiers: string[], injectCss: string, injectJs = ""): Promise<ConfigResult> {
  const context = await browser.newContext({
    viewport: { width: Math.round(1440 / zoom), height: Math.round(900 / zoom) },
    deviceScaleFactor: zoom,
    reducedMotion: "reduce",
    forcedColors: mode === "forced" ? "active" : "none",
    colorScheme: mode === "dark" ? "dark" : "light"
  });
  await context.addInitScript("globalThis.__name = value => value;");
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));
  const results: TargetResult[] = [];
  const noStops = new Set<string>();
  for (const { name, route } of pages) {
    try {
      await page.goto(origin + route, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }" });
      if (injectCss) await page.addStyleTag({ content: injectCss });
      if (injectJs) await page.addScriptTag({ content: injectJs });
      const tierSelect = page.locator("[data-page-chrome-tier-select]");
      if (!(await tierSelect.count())) throw new Error("no tier selector");
      for (const tier of tiers) {
        await tierSelect.evaluate((select, value) => {
          (select as HTMLSelectElement).value = value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }, tier);
        await page.waitForFunction(value => document.body.dataset.bfTier === value, tier);
        await page.evaluate(dark => {
          document.body.classList.toggle("is-dark", dark);
          document.body.classList.toggle("is-light", !dark);
          // The demo's baseline-grid overlay is page chrome painted over
          // every component, not component paint.
          const toggle = document.querySelector<HTMLInputElement>("[data-page-chrome-baseline-toggle]");
          if (toggle?.checked) toggle.click();
          document.querySelectorAll(".u-baseline-grid").forEach(node => node.classList.remove("u-baseline-grid"));
          // Scroll room past the last component, so every stop can be centred
          // clear of the demo's sticky footer. Real covers still fail.
          document.documentElement.style.paddingBlockEnd = "100vh";
        }, mode === "dark");
        await waitForFonts(page);
        // One real key press makes later programmatic focus keyboard-visible.
        await page.keyboard.press("Tab");
        const targets = await page.evaluate(collectTargets);
        if (!targets.length) noStops.add(name);
        const occurrences = new Map<string, number>();
        for (const target of targets) {
          const occurrence = (occurrences.get(target.signature) ?? 0) + 1;
          occurrences.set(target.signature, occurrence);
          const result = await measure(page, target.index, zoom, `${name}|${mode}|${tier}|${target.signature}#${occurrence}`);
          results.push(classify({ page: name, tier, signature: target.signature, occurrence, ...result }));
        }
      }
    } catch (error) {
      errors.push(`${name}: ${String((error as Error).message).split("\n")[0]}`);
    }
  }
  await context.close();
  return { zoom, mode, errors, results, noStops: [...noStops] };
}

function collectTargets() {
  const root = document.querySelector(".pc-content") ?? document.body;
  const tabbable = "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex='-1'])";
  const nodes = [...root.querySelectorAll<HTMLElement>(tabbable)].filter(node => node.checkVisibility({ visibilityProperty: true }) && node.getClientRects().length);
  return nodes.map((node, index) => {
    node.dataset.focusProof = String(index);
    const classes = [...node.classList].filter(name => /^(bf-|is-)/.test(name)).sort().join(".");
    const owner = node.parentElement?.closest("[class*='bf-']");
    const ownerClass = owner ? [...owner.classList].find(name => name.startsWith("bf-")) ?? "" : "";
    const state = ["aria-pressed", "aria-selected", "aria-current", "aria-expanded"].map(attribute => node.getAttribute(attribute) ?? "").join(",") + ((node as HTMLInputElement).checked ? ",checked" : "");
    return { index, signature: [node.localName, node.getAttribute("type") ?? "", node.getAttribute("role") ?? "", classes, ownerClass, state].join("|") };
  });
}

function inspectFocus({ index, scrollOwner }: { index: number; scrollOwner: boolean }): Setup {
  const element = document.querySelector<HTMLElement>(`[data-focus-proof="${index}"]`)!;
  const previousOwners = (window as unknown as { __focusProofOwners?: HTMLElement[] }).__focusProofOwners;
  // A focused part of a larger owner (a card's title link) is framed by the
  // owner's ring, so the owner is what must be in view.
  if (scrollOwner && previousOwners?.length) previousOwners[0].scrollIntoView({ block: "center", inline: "center" });
  else element.scrollIntoView({ block: "center", inline: "center" });
  const candidates = [element, element.nextElementSibling as HTMLElement | null];
  for (let node = element.parentElement, depth = 0; node && depth < 8 && !node.matches(".pc-content, body"); node = node.parentElement, depth++) candidates.push(node);
  const live = candidates.filter((node): node is HTMLElement => Boolean(node));
  const parts = [null, "::before", "::after"] as const;
  const pick = (style: CSSStyleDeclaration) => [style.outlineStyle, style.outlineWidth, style.outlineOffset, style.outlineColor, style.boxShadow, style.borderTopWidth, style.borderBottomWidth, style.borderLeftWidth, style.borderRightWidth, style.borderTopColor, style.borderBottomColor, style.visibility].join("|");
  const snap = (node: HTMLElement) => parts.map(part => pick(getComputedStyle(node, part)));
  // A ring is a 2px solid outline offset by -2px, or a 2px inset spread.
  const ringOf = (node: HTMLElement, part: string | null) => {
    const style = getComputedStyle(node, part);
    if (style.outlineStyle === "solid" && style.outlineWidth === "2px" && style.outlineOffset === "-2px") return style.outlineColor;
    return style.boxShadow.match(/(rgba?\([^)]*\)) 0px 0px 0px 2px inset/)?.[1] ?? null;
  };
  // A node that cannot be seen (opacity 0, visibility hidden, a 1px clip)
  // cannot carry the indicator, whatever its computed style says.
  const shown = (node: HTMLElement) => {
    if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const rect = node.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) return false;
    const style = getComputedStyle(node);
    return style.clip === "auto" && !/inset\(50%/.test(style.clipPath);
  };
  element.focus();
  const focusVisible = element.matches(":focus-visible");
  // A range's thumb carries its ring; the host must not draw a second one.
  const rangeHostRing = element.matches("input[type='range']") && Boolean(ringOf(element, null));
  const centre = element.getBoundingClientRect();
  const top = document.elementFromPoint((centre.left + centre.right) / 2, (centre.top + centre.bottom) / 2);
  const coveredBy = (node: Element) => Boolean(top) && !node.contains(top) && !top!.contains(node);
  const labels = (element as HTMLInputElement).labels;
  const elementCovered = coveredBy(element) && !(labels && [...labels].some(label => top && label.contains(top)));
  const content = document.querySelector(".pc-content");
  const cover = top ? `${content && !content.contains(top) ? "chrome " : ""}${top.closest("[class*='drawer']") ? "drawer " : ""}${top.localName}.${typeof top.className === "string" ? top.className.split(" ").slice(0, 2).join(".") : ""}` : "";
  // An open Side Navigation drawer: its component's toggle is expanded, the
  // drawer is what is on top, and the covered stop lies outside it.
  const drawer = top?.closest(".bf-side-navigation-drawer") ?? null;
  const drawerOpen = Boolean(drawer?.closest(".bf-side-navigation")?.querySelector(".bf-side-navigation-toggle[aria-expanded='true']"));
  const coverIsOpenDrawer = Boolean(drawer && drawerOpen && drawer.checkVisibility() && !drawer.contains(element));
  // A range's ring paints on its native thumb. The expected colour is the
  // focus outline colour resolved in the range's own context.
  let range: Setup["range"] = null;
  if (element.matches("input[type='range']")) {
    const probe = document.createElement("span");
    probe.style.cssText = "position: absolute; outline: 0.125rem solid var(--bf-color-focus);";
    element.parentElement!.append(probe);
    const expected = getComputedStyle(probe).outlineColor;
    probe.remove();
    const r = element.getBoundingClientRect();
    range = { rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, expected };
  }
  const focused = live.map(snap);
  const focusedRings = live.map(node => parts.map(part => ringOf(node, part)));
  element.blur();
  const blurred = live.map(snap);
  const blurredRings = live.map(node => parts.map(part => ringOf(node, part)));
  element.focus();
  const hiddenChanges: string[] = [];
  const ownerPositions: number[] = [];
  const owners = live.flatMap((node, position) => {
    const changed = ["self", "before", "after"].filter((_, part) => focused[position][part] !== blurred[position][part]);
    if (!changed.length) return [];
    const label = `${node.localName}.${typeof node.className === "string" ? node.className.split(" ")[0] : ""}`;
    if (!shown(node)) {
      hiddenChanges.push(label);
      return [];
    }
    const rect = node.getBoundingClientRect();
    const gained = (slot: number) => focusedRings[position][slot] && focusedRings[position][slot] !== blurredRings[position][slot];
    const pseudoBox = (slot: number): Box | null => {
      if (slot === 0) return rect;
      const style = getComputedStyle(node, parts[slot]);
      if (style.position !== "absolute" || style.display === "none" || style.visibility === "hidden") return null;
      if (![style.width, style.height, style.left, style.top].every(value => value.endsWith("px"))) return null;
      const own = getComputedStyle(node);
      const left = rect.left + Number.parseFloat(own.borderLeftWidth) + Number.parseFloat(style.left);
      const boxTop = rect.top + Number.parseFloat(own.borderTopWidth) + Number.parseFloat(style.top);
      return { left, top: boxTop, right: left + Number.parseFloat(style.width), bottom: boxTop + Number.parseFloat(style.height) };
    };
    const slot = [0, 2, 1].find(candidate => gained(candidate) && pseudoBox(candidate));
    let ring: RingOwner | null = null;
    const fragmented = slot !== undefined && node.getClientRects().length > 1;
    if (slot !== undefined && !fragmented) {
      const box = pseudoBox(slot)!;
      const style = getComputedStyle(node, parts[slot]);
      ring = {
        tag: node.localName,
        className: label,
        part: ["self", "before", "after"][slot],
        color: focusedRings[position][slot]!,
        rect: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
        radius: Math.max(...(["borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius"] as const).map(key => Number.parseFloat(style[key]) || 0))
      };
    }
    ownerPositions.push(position);
    return [{ tag: node.localName, className: label, parts: changed, rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }, ring, fragmented }];
  });
  const ownerNodes = ownerPositions.map(position => live[position]);
  // Clip only outermost owners: clipping a nested owner would lift it above
  // the outer ring, which no real parent does.
  (window as unknown as { __focusProofOwners: HTMLElement[] }).__focusProofOwners = ownerNodes.filter(node => !ownerNodes.some(other => other !== node && other.contains(node)));
  // Covered means no owner is on top either, e.g. an open drawer over its opener.
  const covered = owners.length > 0 && elementCovered && ownerNodes.every(coveredBy);
  return { focusVisible, owners, hiddenChanges, covered, cover, coverIsOpenDrawer, range, rangeHostRing };
}

async function measure(page: Page, index: number, zoom: number, signature = ""): Promise<Omit<TargetResult, "page" | "tier" | "signature">> {
  const viewport = page.viewportSize()!;
  let setup = await page.evaluate(inspectFocus, { index, scrollOwner: false });
  // An owner taller than the viewport is measured in a viewport that fits it,
  // below the demo's sticky header and above its footer.
  const tallest = Math.max(0, ...setup.owners.map(owner => owner.rect.bottom - owner.rect.top));
  if (tallest + 160 > viewport.height) await page.setViewportSize({ width: viewport.width, height: Math.ceil(tallest + 240) });
  const height = page.viewportSize()!.height;
  if (tallest + 160 > viewport.height || setup.owners.some(owner => owner.rect.top < 64 || owner.rect.bottom > height - 64)) {
    setup = await page.evaluate(inspectFocus, { index, scrollOwner: true });
  }
  try {
    return await measureFocused(page, index, zoom, signature, setup);
  } finally {
    if (tallest + 160 > viewport.height) await page.setViewportSize(viewport);
  }
}

async function measureFocused(page: Page, index: number, zoom: number, signature: string, setup: Setup): Promise<Omit<TargetResult, "page" | "tier" | "signature">> {
  const owners = setup.owners.map(owner => `${owner.className}:${owner.parts.join("+")}`);
  const base = { owners, hiddenChanges: setup.hiddenChanges };
  if (!setup.focusVisible) return { ...base, status: "not-focus-visible" };
  if (setup.rangeHostRing) return { ...base, status: "double-ring", reason: "range host and thumb" };
  if (setup.range) return measureRangeThumb(page, index, zoom, setup.range, base);
  if (!setup.owners.length) return { ...base, status: "no-indicator" };
  if (setup.covered) return { ...base, status: "covered", reason: setup.cover, conditions: setup.coverIsOpenDrawer ? ["open-drawer-covers-it"] : [] };
  const ringOwners = setup.owners.filter(owner => owner.ring);
  if (!ringOwners.length && setup.owners.some(owner => owner.fragmented)) return { ...base, status: "fragmented", conditions: ["multiple-line-fragments"] };
  if (ringOwners.length > 1) return { ...base, status: "double-ring", reason: ringOwners.map(owner => `${owner.ring!.className}${owner.ring!.part === "self" ? "" : `::${owner.ring!.part}`}`).join(" + ") };

  const union = setup.owners.reduce((box, { rect }) => ({
    left: Math.min(box.left, rect.left), top: Math.min(box.top, rect.top),
    right: Math.max(box.right, rect.right), bottom: Math.max(box.bottom, rect.bottom)
  }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const viewport = page.viewportSize()!;
  const margin = 8;
  const ownerRects = setup.owners.map(owner => owner.rect);
  // Whole device pixels at 150%: crop origins sit on even CSS pixels.
  const step = Number.isInteger(zoom) ? 1 : 2;
  const down = (value: number) => Math.floor(value / step) * step;
  const up = (value: number) => Math.ceil(value / step) * step;
  const clip = { x: Math.max(0, down(union.left - margin)), y: Math.max(0, down(union.top - margin)), width: 0, height: 0 };
  clip.width = Math.min(down(viewport.width), up(union.right + margin)) - clip.x;
  clip.height = Math.min(down(viewport.height), up(union.bottom + margin)) - clip.y;
  if (clip.width <= 0 || clip.height <= 0) return { ...base, status: "offscreen" };
  // Tooltip messages are revealed content; the demo chrome's sticky bars
  // blur whatever scrolls beneath them.
  // A mask only counts where the chrome is actually on top of the owner.
  const masks = await page.evaluate(owners => {
    const content = document.querySelector(".pc-content");
    const chrome = [...document.querySelectorAll("body *")].filter(node => !content?.contains(node) && ["fixed", "sticky"].includes(getComputedStyle(node).position));
    // A revealed tooltip message is content the focus reveals, not focus paint.
    const revealed = [...document.querySelectorAll(".bf-tooltip-message")].filter(node => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    return [...revealed, ...chrome
      .filter(node => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .filter(node => owners.some(owner => {
        const rect = node.getBoundingClientRect();
        const left = Math.max(rect.left, owner.left), right = Math.min(rect.right, owner.right);
        const top = Math.max(rect.top, owner.top), bottom = Math.min(rect.bottom, owner.bottom);
        if (left >= right || top >= bottom) return false;
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
        return Boolean(hit && (node === hit || node.contains(hit)));
      }))]
      .map(node => node.getBoundingClientRect().toJSON() as Box);
  }, ownerRects);
  const shot = async () => decode(await page.screenshot({ clip, animations: "disabled", caret: "hide" }));
  const focusedImage = await shot();
  const debug = args.get("debug");
  if (debug && signature.includes(debug)) {
    const file = path.join(outDir, `debug-${zoom}-${signature.replace(/[^a-z0-9.-]+/gi, "_").slice(0, 120)}`);
    await page.screenshot({ clip, path: `${file}.png` });
    await fs.writeFile(`${file}.json`, JSON.stringify({ clip, zoom, setup, masks }, null, 2));
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const blurredImage = await shot();
  await page.evaluate(target => document.querySelector<HTMLElement>(`[data-focus-proof="${target}"]`)!.focus(), index);
  // clip-path: inset(0) on the owner clips like an overflow: hidden parent
  // hugging its border box, without moving layout.
  await page.evaluate(() => (window as unknown as { __focusProofOwners: HTMLElement[] }).__focusProofOwners.forEach(node => { node.dataset.focusProofClip = node.style.clipPath; node.style.clipPath = "inset(0)"; }));
  const clippedImage = await shot();
  await page.evaluate(() => (window as unknown as { __focusProofOwners: HTMLElement[] }).__focusProofOwners.forEach(node => { node.style.clipPath = node.dataset.focusProofClip ?? ""; delete node.dataset.focusProofClip; }));

  const toDevice = (rect: Box): Box => ({
    left: Math.floor((rect.left - clip.x) * zoom), top: Math.floor((rect.top - clip.y) * zoom),
    right: Math.ceil((rect.right - clip.x) * zoom), bottom: Math.ceil((rect.bottom - clip.y) * zoom)
  });
  const slack = Number.isInteger(zoom) ? 0 : 1;
  const ownerBoxes = setup.owners.map(owner => toDevice(owner.rect)).map(box => ({ left: box.left - slack, top: box.top - slack, right: box.right + slack, bottom: box.bottom + slack }));
  const maskBoxes = masks.map(toDevice);
  const inside = (boxes: Box[], x: number, y: number) => boxes.some(box => x >= box.left && x < box.right && y >= box.top && y < box.bottom);

  // Focus paint stays inside the focused component and survives its clip.
  const counts = new Map<string, number>();
  const outsidePixels: Array<[number, number, Rgb]> = [];
  for (let y = 0; y < focusedImage.height; y++) for (let x = 0; x < focusedImage.width; x++) {
    const focusedPixel = pixel(focusedImage, x, y);
    if (distance(focusedPixel, pixel(blurredImage, x, y)) <= changeThreshold || inside(maskBoxes, x, y)) continue;
    if (inside(ownerBoxes, x, y)) counts.set(focusedPixel.join(","), (counts.get(focusedPixel.join(",")) ?? 0) + 1);
    else outsidePixels.push([x, y, focusedPixel]);
  }
  // Focus paint is ring-coloured; without a ring owner, the dominant new
  // colour inside the component stands in for it.
  const ringColor = ringOwners[0]?.ring ? (ringOwners[0].ring.color.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number) as Rgb : undefined;
  const dominant = ringColor ?? [...counts].sort((a, b) => b[1] - a[1])[0]?.[0].split(",").map(Number) as Rgb | undefined;
  const focusOutside = outsidePixels.filter(([, , color]) => !dominant || distance(color, dominant) <= 48);
  const clipped = focusOutside.filter(([x, y, color]) => distance(color, pixel(clippedImage, x, y)) > changeThreshold).length;
  const outside = focusOutside.length;
  if (debug && signature.includes(debug) && focusOutside.length) await fs.writeFile(path.join(outDir, `debug-outside-${zoom}-${signature.replace(/[^a-z0-9.-]+/gi, "_").slice(0, 100)}.json`), JSON.stringify({ ownerBoxes, outside: focusOutside.slice(0, 60).map(([x, y, c]) => [x, y, c.join(","), pixel(blurredImage, x, y).join(",")]) }));

  const owner = ringOwners[0]?.ring;
  if (!owner) return { ...base, status: "no-ring", outside, clipped };
  const expected = (owner.color.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number) as Rgb;
  const alpha = owner.color.startsWith("rgba") ? Number(owner.color.match(/[\d.]+\)$/)?.[0].slice(0, -1)) : 1;
  if (alpha !== 1) return { ...base, status: "translucent-ring", outside, clipped };

  const edges = sampleRingEdges(focusedImage, clip, zoom, owner.rect, owner.radius, expected, maskBoxes);
  return { ...base, status: "measured", outside, clipped, ring: { owner: owner.className, part: owner.part, expected, edges } };
}


/* The native Range thumb has no inspectable box. The proof paints it a unique
 * colour for one locating capture, then samples the real focused thumb's band
 * against the resolved focus colour: a missing thumb ring fails. Blurred and
 * clipped captures of the same thumb fail a ring that is there without focus,
 * focus paint outside the thumb, and focus paint a clip would cut. */
async function measureRangeThumb(page: Page, index: number, zoom: number, range: NonNullable<Setup["range"]>, base: { owners: string[]; hiddenChanges: string[] }): Promise<Omit<TargetResult, "page" | "tier" | "signature">> {
  const viewport = page.viewportSize()!;
  const step = Number.isInteger(zoom) ? 1 : 2;
  const down = (value: number) => Math.floor(value / step) * step;
  const up = (value: number) => Math.ceil(value / step) * step;
  const clip = { x: Math.max(0, down(range.rect.left - 8)), y: Math.max(0, down(range.rect.top - 8)), width: 0, height: 0 };
  clip.width = Math.min(down(viewport.width), up(range.rect.right + 8)) - clip.x;
  clip.height = Math.min(down(viewport.height), up(range.rect.bottom + 8)) - clip.y;
  if (clip.width <= 0 || clip.height <= 0) return { ...base, status: "offscreen" };
  const focusedImage = decode(await page.screenshot({ clip, animations: "disabled", caret: "hide" }));
  const marker = await page.addStyleTag({ content: `[data-focus-proof="${index}"] { forced-color-adjust: none !important; } [data-focus-proof="${index}"]::-webkit-slider-thumb { background: rgb(255, 0, 255) !important; box-shadow: none !important; outline: none !important; forced-color-adjust: none !important; }` });
  const located = decode(await page.screenshot({ clip, animations: "disabled", caret: "hide" }));
  await marker.evaluate(node => (node as Element).remove());
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let y = 0; y < located.height; y++) for (let x = 0; x < located.width; x++) {
    if (distance(pixel(located, x, y), [255, 0, 255]) > 60) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (!Number.isFinite(minX)) return { ...base, status: "no-thumb" };
  const rect = { left: clip.x + minX / zoom, top: clip.y + minY / zoom, right: clip.x + (maxX + 1) / zoom, bottom: clip.y + (maxY + 1) / zoom };
  const expected = (range.expected.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number) as Rgb;
  // The same thumb blurred, and focused under a clip hugging the range's box.
  await page.evaluate(target => document.querySelector<HTMLElement>(`[data-focus-proof="${target}"]`)!.blur(), index);
  const blurredImage = decode(await page.screenshot({ clip, animations: "disabled", caret: "hide" }));
  await page.evaluate(target => {
    const node = document.querySelector<HTMLElement>(`[data-focus-proof="${target}"]`)!;
    node.focus();
    node.dataset.focusProofClip = node.style.clipPath;
    node.style.clipPath = "inset(0)";
  }, index);
  const clippedImage = decode(await page.screenshot({ clip, animations: "disabled", caret: "hide" }));
  await page.evaluate(target => {
    const node = document.querySelector<HTMLElement>(`[data-focus-proof="${target}"]`)!;
    node.style.clipPath = node.dataset.focusProofClip ?? "";
    delete node.dataset.focusProofClip;
  }, index);
  // Focus paint is whatever focus changes. Outside the thumb (one device
  // pixel of antialiasing aside) it must not exist, and under the clip it
  // must survive. Focus must also add the ring: in forced colors the 1px
  // resting stroke can share the ring's colour and fill up to about a third
  // of the focused ring's pixels (0.35 measured); a ring already there while
  // blurred fills all of them.
  const slack = 1;
  const onThumb = (x: number, y: number) => x >= minX - slack && x <= maxX + slack && y >= minY - slack && y <= maxY + slack;
  let outside = 0, clipped = 0, focusedRing = 0, blurredRing = 0;
  for (let y = 0; y < focusedImage.height; y++) for (let x = 0; x < focusedImage.width; x++) {
    const focusedPixel = pixel(focusedImage, x, y), blurredPixel = pixel(blurredImage, x, y);
    const changed = distance(focusedPixel, blurredPixel) > changeThreshold;
    if (changed && !onThumb(x, y)) outside++;
    if (changed && distance(focusedPixel, pixel(clippedImage, x, y)) > changeThreshold) clipped++;
    if (onThumb(x, y) && distance(focusedPixel, expected) <= ringTolerance) focusedRing++;
    if (onThumb(x, y) && distance(blurredPixel, expected) <= ringTolerance) blurredRing++;
  }
  const persistent = blurredRing > focusedRing * 0.75 ? blurredRing : 0;
  const edges = sampleRingEdges(focusedImage, clip, zoom, rect, (rect.right - rect.left) / 2, expected, []);
  return { ...base, status: "measured", outside, clipped, persistent, thumbRing: { focused: focusedRing, blurred: blurredRing }, ring: { owner: "input::-webkit-slider-thumb", part: "thumb", expected, edges } };
}

/* Samples the 2px inward band of a ring owner's box on every edge. */
function sampleRingEdges(focusedImage: Image, clip: { x: number; y: number }, zoom: number, rect: Box, radius: number, expected: Rgb, maskBoxes: Box[]): Record<string, EdgeResult> {
  const inside = (boxes: Box[], x: number, y: number) => boxes.some(box => x >= box.left && x < box.right && y >= box.top && y < box.bottom);
  // At whole zoom, across each edge the band must show an unbroken run of
  // ring-coloured device pixels as thick as the ring, starting at the snapped
  // edge, at every device pixel along the straight part of the edge.
  // At 150% the 3-device-pixel band lands on fractional pixels and
  // antialiases into four or five. Across the band there must be a run of
  // exactly ring-coloured pixels; up to two antialiased neighbours on each
  // side add the share of ring they carry over the local background, until
  // the first pixel that is not such a blend. A 1px cover leaves at most 1.5
  // of the 3 pixels at any alignment, so the ring must carry 2 (1.5 on a
  // curved apex, where the curve itself antialiases).
  const band = Math.round(2 * zoom);
  const fullBand = band;
  const fractional = !Number.isInteger(zoom);
  const blendShare = (value: Rgb | null, background: Rgb | null) => {
    if (!value || !background) return 0;
    const axis = expected.map((channel, i) => channel - background[i]);
    const length = axis.reduce((sum, a) => sum + a * a, 0);
    if (length < 400) return 0;
    const share = Math.min(1, Math.max(0, axis.reduce((sum, a, i) => sum + a * (value[i] - background[i]), 0) / length));
    const residual = Math.max(...value.map((channel, i) => Math.abs(channel - (background[i] + share * axis[i]))));
    return residual <= blendResidual ? share : 0;
  };
  // A ring shade is the ring colour scaled toward black: at 150% Chromium
  // composites a ring row that a container clips by a sub-pixel toward black
  // instead of the background (k 0.89-0.95 measured). Opaque or near-black
  // paint is not a shade. It only explains a bounded owner-accepted
  // specimen; it never passes an edge on its own.
  const isShade = (value: Rgb) => {
    const k = (value[0] + value[1] + value[2]) / (expected[0] + expected[1] + expected[2]);
    return k >= 0.75 && k < 1 && value.every((channel, i) => Math.abs(channel - expected[i] * k) <= 6);
  };
  // Each antialiased neighbour blends ring with the pixel beyond it.
  const ringMass = (pixels: Array<Rgb | null>, shade = false) => {
    const exact = pixels.map(value => Boolean(value) && (distance(value!, expected) <= ringTolerance || (shade && isShade(value!))));
    let best = 0;
    for (let start = 0; start < pixels.length; start++) {
      if (!exact[start] || (start > 0 && exact[start - 1])) continue;
      let end = start;
      while (end + 1 < pixels.length && exact[end + 1]) end++;
      let mass = end - start + 1;
      for (const [direction, from] of [[-1, start], [1, end]] as const) {
        for (let step = 1; step <= 2; step++) {
          const share = blendShare(pixels[from + direction * step] ?? null, pixels[from + direction * (step + 1)] ?? pixels[from + direction * step + direction * 2] ?? null);
          if (!share) break;
          mass += share;
        }
      }
      best = Math.max(best, mass);
    }
    return best;
  };
  const L = (rect.left - clip.x) * zoom, R = (rect.right - clip.x) * zoom;
  const T = (rect.top - clip.y) * zoom, B = (rect.bottom - clip.y) * zoom;
  // Corner radii larger than half the box resolve to half of it, as CSS
  // scales them, so a pill keeps its straight top and bottom runs.
  const corner = Math.min(radius, (rect.right - rect.left) / 2, (rect.bottom - rect.top) / 2) * zoom + band;
  const isRing = (x: number, y: number, shade = false) => x >= 0 && y >= 0 && x < focusedImage.width && y < focusedImage.height && (distance(pixel(focusedImage, x, y), expected) <= ringTolerance || (shade && isShade(pixel(focusedImage, x, y))));
  const edgeDefs = {
    top: { from: L, to: R, outer: Math.round(T), dir: 1, horizontal: true },
    bottom: { from: L, to: R, outer: Math.round(B) - 1, dir: -1, horizontal: true },
    left: { from: T, to: B, outer: Math.round(L), dir: 1, horizontal: false },
    right: { from: T, to: B, outer: Math.round(R) - 1, dir: -1, horizontal: false }
  };
  const edges: Record<string, EdgeResult> = {};
  for (const [name, edge] of Object.entries(edgeDefs)) {
    const start = Math.ceil(edge.from + corner), end = Math.floor(edge.to - corner);
    const curved = start >= end;
    // A fully rounded edge has no straight part: its apex is checked with one
    // pixel of curve antialiasing allowed.
    const positions = curved ? [Math.floor((edge.from + edge.to) / 2)] : Array.from({ length: end - start }, (_, i) => start + i);
    const need = curved ? Math.max(1, fullBand - 1) : fullBand;
    const lastStart = curved ? 2 : 1;
    const result: EdgeResult = { positions: positions.length, sampled: 0, masked: 0, broken: 0, curved, shadeExplained: 0 };
    for (const along of positions) {
      const at = (k: number) => {
        const across = edge.outer + edge.dir * k;
        return edge.horizontal ? [along, across] as const : [across, along] as const;
      };
      // Only the band itself can be hidden by page chrome; the pixel beside it may sit under a sticky bar.
      if (Array.from({ length: need }, (_, i) => at(i)).some(([x, y]) => inside(maskBoxes, x, y))) {
        result.masked++;
        continue;
      }
      if (Array.from({ length: need }, (_, i) => at(i)).some(([x, y]) => x < 0 || y < 0 || x >= focusedImage.width || y >= focusedImage.height)) {
        result.masked++;
        continue;
      }
      result.sampled++;
      const read = (k: number): Rgb | null => {
        const [x, y] = at(k);
        return x >= 0 && y >= 0 && x < focusedImage.width && y < focusedImage.height ? pixel(focusedImage, x, y) : null;
      };
      if (fractional) {
        const window = Array.from({ length: band + 7 }, (_, i) => read(i - 3));
        const threshold = curved ? band - 1.5 : band - 1;
        if (ringMass(window) < threshold) {
          result.broken++;
          if (ringMass(window, true) >= threshold) result.shadeExplained++;
          result.firstBroken ??= { at: along, pixels: Array.from({ length: band + 5 }, (_, i) => read(i - 2) ?? [-1, -1, -1] as Rgb) };
        }
        continue;
      }
      const runs = (shade: boolean) => {
        for (let first = -1; first <= lastStart; first++) {
          let length = 0;
          while (length < need && isRing(...at(first + length), shade)) length++;
          if (length >= need) return true;
        }
        return false;
      };
      if (!runs(false)) {
        result.broken++;
        if (runs(true)) result.shadeExplained++;
        result.firstBroken ??= { at: along, pixels: Array.from({ length: band + 3 }, (_, i) => at(i - 1)).map(([x, y]) => x >= 0 && y >= 0 && x < focusedImage.width && y < focusedImage.height ? pixel(focusedImage, x, y) : [-1, -1, -1] as Rgb) };
      }
    }
    edges[name] = result;
  }
  return edges;
}

/* Converts a measurement into pass, allowed skip, or failure with a reason. */
function classify(result: TargetResult): TargetResult & { raw: string; detail: string; specimen?: number } {
  if (result.status !== "measured") {
    return { ...result, raw: result.status, detail: result.reason ?? "", status: "failed", reason: result.reason ? `${result.status}: ${result.reason}` : result.status };
  }
  const reasons: string[] = [];
  if (result.outside) reasons.push(`${result.outside} focus pixels outside the component`);
  if (result.clipped) reasons.push(`${result.clipped} focus pixels a clipping parent would cut`);
  if (result.persistent) reasons.push(`${result.persistent} ring-coloured thumb pixels already painted while blurred`);
  for (const [name, edge] of Object.entries(result.ring!.edges)) {
    if (edge.broken) reasons.push(`${name} edge covered at ${edge.broken}/${edge.sampled} positions`);
    // Chrome or a revealed tooltip over the band hides the ring as surely as
    // component paint; the page must be measurable without it.
    if (edge.masked) reasons.push(`${name} edge masked at ${edge.masked}/${edge.positions} positions`);
    if (!edge.sampled) reasons.push(`${name} edge never sampled (${edge.masked} masked)`);
  }
  if (!reasons.length) return { ...result, raw: "measured", detail: "", status: "passed" };
  const reason = reasons.join("; ");
  return { ...result, raw: "measured", detail: reason, status: "failed", reason };
}

const conditionHolds: Record<string, (result: Classified) => boolean> = {
  "open-drawer-covers-it": result => Boolean(result.conditions?.includes("open-drawer-covers-it")),
  "multiple-line-fragments": result => Boolean(result.conditions?.includes("multiple-line-fragments")),
  // Only the bottom band breaks, every one of its sampled positions breaks
  // and each is fully explained by ring shades: nothing but the ring itself
  // paints there. A cover beside the sampled run or of opaque black fails.
  "ring-shade-band": result => Boolean(result.ring) && Object.entries(result.ring!.edges).every(([name, edge]) => edge.sampled > 0 && (name === "bottom" ? edge.broken === edge.sampled && edge.broken === edge.shadeExplained : !edge.broken)) && !result.outside && !result.clipped
};
type Classified = ReturnType<typeof classify>;

/* Applies the specimen list to a finished run. A failure becomes a skip,
 * known-open or accepted only if it matches a specimen and one of its
 * occurrences exactly and its condition holds; each specimen must then cover
 * exactly its occurrences in each configuration and tier that ran, and each
 * page must keep its expected keyboard stops. */
function applySpecimens(configs: ConfigResult[], pages: string[], tiers: string[]): string[] {
  const problems: string[] = [];
  for (const config of configs) {
    for (const result of config.results as Classified[]) {
      if (result.status !== "failed") continue;
      const entry = specimens.find(candidate => candidate.page === result.page && candidate.signature === result.signature && candidate.occurrences.includes(result.occurrence!) && candidate.status === result.raw && (candidate.reason === undefined || candidate.reason === result.detail) && specimenApplies(candidate, config.zoom, config.mode, result.tier));
      if (!entry) continue;
      if (!conditionHolds[entry.condition](result)) {
        result.reason = `${result.reason}; specimen condition ${entry.condition} does not hold`;
        continue;
      }
      result.status = entry.kind === "skip" ? "skipped" : entry.kind;
      result.specimen = specimens.indexOf(entry);
      result.reason = `${result.reason} (${entry.note})`;
    }
    for (const [index, entry] of specimens.entries()) {
      if (!pages.includes(entry.page)) continue;
      for (const tier of tiers) {
        const expected = specimenApplies(entry, config.zoom, config.mode, tier) ? entry.occurrences.join(",") : "";
        const observed = (config.results as Classified[]).filter(result => result.tier === tier && result.specimen === index).map(result => result.occurrence).sort((a, b) => a! - b!).join(",");
        if (observed !== expected) problems.push(`${config.zoom}x ${config.mode} ${tier} ${entry.page} ${entry.signature}: ${entry.kind} specimen expected occurrences [${expected}], observed [${observed}]`);
      }
    }
    for (const page of pages) {
      const table = expectedStops[page];
      if (table === undefined) {
        problems.push(`${page}: no expected keyboard stop count`);
        continue;
      }
      const expected = Array.isArray(table) ? table[config.zoom === 1 ? 0 : 1] : table;
      for (const tier of tiers) {
        const observed = config.results.filter(result => result.page === page && result.tier === tier).length;
        if (observed < expected) problems.push(`${config.zoom}x ${config.mode} ${tier} ${page}: expected ${expected} keyboard stops, found ${observed}`);
      }
    }
  }
  return problems;
}

async function runMatrix(browser: Browser, origin: string, options: { pages: typeof proofPages; tiers: string[]; modes: string[]; zooms: number[]; injectCss?: string; injectJs?: string }) {
  return Promise.all(options.zooms.flatMap(zoom => options.modes.map(mode => runConfig(browser, origin, zoom, mode, options.pages, options.tiers, options.injectCss ?? "", options.injectJs ?? ""))));
}

function summarise(configs: ConfigResult[]) {
  return configs.map(({ zoom, mode, errors, results }) => ({
    zoom, mode,
    stops: results.length,
    passed: results.filter(result => result.status === "passed").length,
    skipped: results.filter(result => result.status === "skipped").length,
    failed: results.filter(result => result.status === "failed").length,
    knownOpen: results.filter(result => result.status === "known-open").length,
    accepted: results.filter(result => result.status === "accepted").length,
    errors: errors.length
  }));
}

/* Regression set. Each mutation must fail the full verdict on its subset,
 * and the same subset without it must pass. The first four are covers of
 * the tagged logo link's ring (Codex review, 2026-11-27); the rest are gate
 * escapes found by the Codex re-checks of rounds 2 and 4 (2026-11-28). */
const negativeCover = (left: string, right: string, height: string, background: string) => `.bf-top-navigation-logo .bf-top-navigation-link:focus-visible::before { content: "" !important; position: absolute !important; display: block !important; inset: auto ${right} 0 ${left} !important; width: auto !important; height: ${height} !important; background: ${background} !important; z-index: 1 !important; pointer-events: none !important; visibility: visible !important; }`;
interface SelfTest { name: string; css: string; js?: string; pages: string[]; tiers: string[]; modes: string[]; zooms: number[]; }
const logoSubset = { pages: ["top-navigation"], tiers: ["editorial"], modes: ["light"] };
const negatives: SelfTest[] = [
  { name: "negative-full-2px", css: negativeCover("0", "0", "2px", "rgb(255, 0, 0)"), ...logoSubset, zooms: [1] },
  { name: "negative-local-2px", css: negativeCover("6%", "86%", "2px", "rgb(255, 0, 0)"), ...logoSubset, zooms: [1] },
  { name: "negative-near-color-2px", css: negativeCover("0", "0", "2px", "rgb(66, 150, 255)"), ...logoSubset, zooms: [1] },
  { name: "negative-outer-1px", css: negativeCover("0", "0", "1px", "rgb(255, 0, 0)"), ...logoSubset, zooms: [1.5] },
  { name: "sticky-cover", css: ".pc-footer { position: fixed !important; inset: 0 !important; z-index: 999999 !important; background: red !important; pointer-events: auto !important; }", ...logoSubset, zooms: [1] },
  { name: "deduplicated-card", css: ".bf-linked-logo-section-card:nth-of-type(2):focus-visible { outline: none !important; box-shadow: none !important; }", pages: ["linked-logo-section"], tiers: ["os"], modes: ["light"], zooms: [1] },
  { name: "no-range-thumb", css: ".bf-theme input[type=range]:focus-visible::-webkit-slider-thumb { outline: none !important; box-shadow: none !important; }", pages: ["range"], tiers: ["editorial", "os"], modes: ["light"], zooms: [1] },
  { name: "known-open-cover", css: ".bf-checkbox-input:checked:focus-visible + .bf-checkbox-label::after { content: \"\" !important; position: absolute !important; display: block !important; inset: 0 !important; height: 1em !important; width: 1em !important; background: red !important; transform: none !important; z-index: 5 !important; opacity: 1 !important; forced-color-adjust: none !important; }", pages: ["drawer-panel"], tiers: ["editorial", "os"], modes: ["forced"], zooms: [1] },
  // Final round (Codex re-check of round 4, 2026-11-28).
  { name: "range-permanent-blur", css: ".bf-theme input[type=range]:not(:focus-visible)::-webkit-slider-thumb { outline: 2px solid var(--bf-color-focus) !important; outline-offset: -2px !important; }", pages: ["range"], tiers: ["editorial", "os"], modes: ["light"], zooms: [1] },
  { name: "range-outward-red", css: ".bf-theme input[type=range]:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px red !important; }", pages: ["range"], tiers: ["editorial", "os"], modes: ["light"], zooms: [1] },
  { name: "edge-chrome-late", css: "", js: "let cover; const edge = () => { const target = document.querySelector('.pc-content button.bf-button:not([disabled])'); if (document.activeElement !== target || !document.body.classList.contains('is-dark')) { if (cover) cover.style.display = 'none'; return; } if (!cover) { cover = Object.assign(document.createElement('div'), { id: 'review-chrome-late' }); document.body.append(cover); cover.style.cssText = 'position:fixed;z-index:999999;background:red;pointer-events:auto;'; } const r = target.getBoundingClientRect(); Object.assign(cover.style, { display: 'block', left: (r.left + r.width * 0.25) + 'px', top: (r.bottom - 2) + 'px', width: r.width * 0.5 + 'px', height: '2px' }); }; document.addEventListener('focusin', edge); document.addEventListener('focusout', () => { if (cover) cover.style.display = 'none'; }); window.addEventListener('scroll', edge, true);", pages: ["button"], tiers: ["editorial"], modes: ["dark"], zooms: [1] },
  { name: "empty-top-navigation", css: ".pc-content :is(a[href], button, input, select, textarea, summary, [tabindex]) { visibility: hidden !important; }", pages: ["top-navigation"], tiers: ["editorial"], modes: ["light"], zooms: [1] },
  { name: "fragment-swap", css: "", js: "const links = document.querySelectorAll('.bf-table tbody td > a'); links[0].style.whiteSpace = 'nowrap'; links[1].innerHTML = 'maas-<br>db-03';", pages: ["application-layout"], tiers: ["editorial"], modes: ["light"], zooms: [1.5] },
  { name: "fragment-new", css: "", js: "const links = document.querySelectorAll('.bf-table tbody td > a'); links[1].innerHTML = 'maas-<br>db-03';", pages: ["application-layout"], tiers: ["editorial"], modes: ["light"], zooms: [1.5] },
  // Covers over the owner-accepted OS chip apex (Codex final check, 2026-11-28).
  { name: "chip-black-apex-cover", css: ".bf-filter-panel-section-chips > .bf-chip.is-inline:not(.is-positive):first-child:focus-visible::before { content: '' !important; position: absolute !important; display: block !important; inset: auto 30% 0 !important; width: auto !important; height: 2px !important; z-index: 99 !important; background: black !important; forced-color-adjust: none !important; pointer-events: none !important; }", pages: ["search-and-filter"], tiers: ["os"], modes: ["light"], zooms: [1.5] },
  { name: "chip-beside-apex-cover", css: ".bf-filter-panel-section-chips > .bf-chip.is-inline:not(.is-positive):first-child:focus-visible::before { content: '' !important; position: absolute !important; display: block !important; inset: auto 58% 0 20% !important; width: auto !important; height: 2px !important; z-index: 99 !important; background: red !important; forced-color-adjust: none !important; pointer-events: none !important; }", pages: ["search-and-filter"], tiers: ["os"], modes: ["light"], zooms: [1.5] }
];

async function gate(browser: Browser, origin: string, test: Omit<SelfTest, "name">) {
  const pages = proofPages.filter(page => test.pages.includes(page.name));
  const configs = await runMatrix(browser, origin, { pages, tiers: test.tiers, modes: test.modes, zooms: test.zooms, injectCss: test.css, injectJs: test.js });
  const problems = applySpecimens(configs, test.pages, test.tiers);
  const failures = configs.flatMap(config => config.results.filter(result => result.status === "failed").map(result => `${config.zoom}x ${config.mode} ${result.tier} ${result.page} ${result.signature}#${result.occurrence}: ${result.reason}`));
  const errors = configs.flatMap(config => config.errors);
  return { passed: !failures.length && !problems.length && !errors.length, failures, problems, errors, stops: configs.reduce((total, config) => total + config.results.length, 0) };
}

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  const { server, origin } = await createStaticServer(process.cwd());
  const browser = await chromium.launch();
  let exitCode = 0;
  try {
    if (args.has("self-test")) {
      const report = [];
      const controls = new Map<string, Awaited<ReturnType<typeof gate>>>();
      for (const test of negatives) {
        const subset = JSON.stringify({ pages: test.pages, tiers: test.tiers, modes: test.modes, zooms: test.zooms });
        if (!controls.has(subset)) {
          const control = await gate(browser, origin, { ...test, css: "", js: "" });
          controls.set(subset, control);
          const ok = control.passed && control.stops > 0;
          report.push({ test: `control ${subset}`, expected: "pass", ok, ...control });
          console.log(`${ok ? "ok  " : "FAIL"} control ${test.pages.join(",")} ${test.tiers.join(",")} ${test.modes.join(",")} ${test.zooms.join(",")}x: ${control.stops} stops, ${control.failures.length + control.problems.length + control.errors.length} problems`);
          if (!ok) exitCode = 1;
        }
        const result = await gate(browser, origin, test);
        const ok = !result.passed;
        report.push({ test: test.name, expected: "fail", ok, ...result });
        console.log(`${ok ? "ok  " : "FAIL"} ${test.name}: ${[...result.failures, ...result.problems, ...result.errors][0] ?? "passed"}`);
        if (!ok) exitCode = 1;
      }
      await fs.writeFile(path.join(outDir, "self-test.json"), `${JSON.stringify(report, null, 2)}\n`);
    } else {
      const only = args.get("pages")?.split(",");
      const pages = only ? proofPages.filter(page => only.includes(page.name)) : proofPages;
      const configs = await runMatrix(browser, origin, {
        pages,
        tiers: list("tiers", [...tierNames]),
        modes: list("modes", ["light", "dark", "forced"]),
        zooms: list("zooms", ["1", "1.5"]).map(Number)
      });
      const specimenProblems = applySpecimens(configs, pages.map(page => page.name), list("tiers", [...tierNames]));
      const summary = summarise(configs);
      const failures = configs.flatMap(({ zoom, mode, results }) => results.filter(result => result.status === "failed").map(result => ({ zoom, mode, ...result })));
      const skips = configs.flatMap(({ zoom, mode, results }) => results.filter(result => result.status === "skipped").map(result => ({ zoom, mode, page: result.page, tier: result.tier, signature: result.signature, reason: result.reason })));
      const errors = configs.flatMap(({ zoom, mode, errors: list }) => list.map(message => ({ zoom, mode, message })));
      const noStops = [...new Set(configs.flatMap(config => config.noStops))].sort();
      const accepted = configs.flatMap(({ results }) => results.filter(result => result.status === "accepted"));
      const open = configs.flatMap(({ zoom, mode, results }) => results.filter(result => result.status === "known-open").map(result => ({ zoom, mode, page: result.page, tier: result.tier, signature: result.signature, reason: result.reason })));
      await fs.writeFile(path.join(outDir, "report.json"), `${JSON.stringify({ pages: pages.map(page => page.name), excluded: Object.fromEntries(excludedPages), summary, configs }, null, 2)}\n`);
      await fs.writeFile(path.join(outDir, "failures.json"), `${JSON.stringify({ failures, errors, specimenProblems, skips, knownOpen: open, noStops }, null, 2)}\n`);
      console.table(summary);
      const stops = summary.reduce((total, config) => total + config.stops, 0);
      console.log(`Focus coverage: ${pages.length} pages, ${stops} keyboard stops, ${failures.length} failures, ${skips.length} allowed skips, ${accepted.length} owner-accepted, ${open.length} known-open, ${errors.length} page errors.`);
      for (const entry of open) console.log(`  known-open ${entry.zoom}x ${entry.mode} ${entry.tier} ${entry.page}: ${entry.reason}`);
      console.log(`Pages without keyboard stops: ${noStops.join(", ") || "none"}.`);
      for (const failure of failures.slice(0, 40)) console.log(`  ${failure.zoom}x ${failure.mode} ${failure.tier} ${failure.page} ${failure.signature}: ${failure.reason}`);
      for (const error of errors.slice(0, 10)) console.log(`  error ${error.zoom}x ${error.mode}: ${error.message}`);
      for (const problem of specimenProblems) console.log(`  specimen ${problem}`);
      if (args.has("record")) {
        const groups = new Map<string, number[]>();
        for (const { zoom, mode, results } of configs) for (const result of results as Classified[]) if (result.status !== "passed") { const key = JSON.stringify({ page: result.page, status: result.raw, signature: result.signature, reason: result.raw === "measured" ? result.detail : undefined, conditions: Object.keys(conditionHolds).filter(name => conditionHolds[name](result)), cfg: `${zoom}|${mode}|${result.tier}` }); groups.set(key, [...(groups.get(key) ?? []), result.occurrence!]); }
        await fs.writeFile(path.join(outDir, "record.json"), `${JSON.stringify([...groups].map(([key, occurrences]) => ({ ...JSON.parse(key), occurrences })), null, 2)}\n`);
      }
      if (failures.length || errors.length || specimenProblems.length) exitCode = 1;
    }
  } finally {
    await browser.close();
    await closeServer(server);
  }
  process.exitCode = exitCode;
}

await main();
