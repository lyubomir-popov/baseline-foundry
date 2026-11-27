/*
 * SP-17 focus coverage proof. Every keyboard stop on every component page
 * shows one 2px inward ring whose whole band is visible: no later paint may
 * cover any device pixel of any straight edge, in any built-in tier, in light,
 * dark and forced colors, at 100% and 150%.
 *
 *   npm run qa:focus                      full matrix
 *   npm run qa:focus -- --self-test       the proof must reject known covers
 *   npm run qa:focus -- --pages=a,b --tiers=os --modes=forced --zooms=1.5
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
  rangeHostRing: boolean;
}
interface EdgeResult { positions: number; sampled: number; masked: number; broken: number; curved: boolean; firstBroken?: { at: number; pixels: Rgb[] }; }
interface TargetResult {
  page: string;
  tier: string;
  signature: string;
  status: string;
  reason?: string;
  owners?: string[];
  hiddenChanges?: string[];
  outside?: number;
  clipped?: number;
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

/* The only states that may go unmeasured, each with its reason. Anything else
 * that is covered, offscreen or has no visible ring fails the proof. */
const allowedSkips: Array<{ page?: string; status: string; signature: RegExp; cover?: RegExp; reason: string }> = [
  { page: "drawer-panel", status: "covered", signature: /,true$/, cover: /^drawer /, reason: "the open drawer covers its own opener" },
  { page: "side-navigation", status: "covered", signature: /^button\|button\|\|bf-side-navigation-toggle\|.*,true$/, cover: /^drawer /, reason: "the open drawer covers its own opener" },
  { status: "covered", signature: /./, cover: /^chrome /, reason: "at the page's scroll limit the demo's sticky chrome covers it" },
  { status: "no-ring", signature: /^input\|range\|/, reason: "the ring paints on the native thumb part, which has no inspectable box; the proof fails a range host that draws a second ring" },
  { status: "fragmented", signature: /^a\|/, reason: "the link wraps, so its outline paints per line fragment with no single edge to sample" }
];

/* Covers the owner has deliberately left open. They are reported on every run
 * and do not pass; they stop failing the run only while the decision is open. */
const knownOpen: Array<{ page?: string; signature: RegExp; reason: RegExp; note: string }> = [
  { signature: /^input\|checkbox\|\|bf-checkbox-input\|[^|]*\|.*,checked$/, reason: /^(top|bottom|left|right) edge covered at \d+\/\d+ positions(; (top|bottom|left|right) edge covered at \d+\/\d+ positions)*$/, note: "check glyph meets the ring on small squares; owner decision pending" },
  { page: "search-and-filter", signature: /^button\|button\|\|bf-chip[^|]*\.is-inline[^|]*\|bf-filter-panel-section-chips\|/, reason: /^bottom edge covered at 1\/1 positions$/, note: "the collapsed chip row's overflow clip meets the pill apex by a sub-pixel at 150%; changing the clip is a spacing decision" }
];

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

async function runConfig(browser: Browser, origin: string, zoom: number, mode: string, pages: typeof proofPages, tiers: string[], injectCss: string): Promise<ConfigResult> {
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
  const seen = new Set<string>();
  const results: TargetResult[] = [];
  const noStops = new Set<string>();
  for (const { name, route } of pages) {
    try {
      await page.goto(origin + route, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }" });
      if (injectCss) await page.addStyleTag({ content: injectCss });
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
        }, mode === "dark");
        await waitForFonts(page);
        // One real key press makes later programmatic focus keyboard-visible.
        await page.keyboard.press("Tab");
        const targets = await page.evaluate(collectTargets);
        if (!targets.length) noStops.add(name);
        for (const target of targets) {
          const key = `${tier}#${target.signature}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const result = await measure(page, target.index, zoom, `${name}|${mode}|${tier}|${target.signature}`);
          results.push(classify({ page: name, tier, signature: target.signature, ...result }));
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
  return { focusVisible, owners, hiddenChanges, covered, cover, rangeHostRing };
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
  if (!setup.owners.length) return { ...base, status: "no-indicator" };
  if (setup.covered) return { ...base, status: "covered", reason: setup.cover };
  const ringOwners = setup.owners.filter(owner => owner.ring);
  if (!ringOwners.length && setup.owners.some(owner => owner.fragmented)) return { ...base, status: "fragmented" };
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
    return [...document.querySelectorAll(".bf-tooltip-message"), ...chrome]
      .filter(node => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .filter(node => owners.some(owner => {
        const rect = node.getBoundingClientRect();
        const left = Math.max(rect.left, owner.left), right = Math.min(rect.right, owner.right);
        const top = Math.max(rect.top, owner.top), bottom = Math.min(rect.bottom, owner.bottom);
        if (left >= right || top >= bottom) return false;
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
        return Boolean(hit && (node === hit || node.contains(hit)));
      }))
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
  const dominant = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0].split(",").map(Number) as Rgb | undefined;
  const focusOutside = outsidePixels.filter(([, , color]) => !dominant || distance(color, dominant) <= 48);
  const clipped = focusOutside.filter(([x, y, color]) => distance(color, pixel(clippedImage, x, y)) > changeThreshold).length;
  const outside = focusOutside.length;

  const owner = ringOwners[0]?.ring;
  if (!owner) return { ...base, status: "no-ring", outside, clipped };
  const expected = (owner.color.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number) as Rgb;
  const alpha = owner.color.startsWith("rgba") ? Number(owner.color.match(/[\d.]+\)$/)?.[0].slice(0, -1)) : 1;
  if (alpha !== 1) return { ...base, status: "translucent-ring", outside, clipped };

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
  // Each antialiased neighbour blends ring with the pixel beyond it.
  const ringMass = (pixels: Array<Rgb | null>) => {
    const exact = pixels.map(value => Boolean(value) && distance(value!, expected) <= ringTolerance);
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
  const L = (owner.rect.left - clip.x) * zoom, R = (owner.rect.right - clip.x) * zoom;
  const T = (owner.rect.top - clip.y) * zoom, B = (owner.rect.bottom - clip.y) * zoom;
  const corner = owner.radius * zoom + band;
  const isRing = (x: number, y: number) => x >= 0 && y >= 0 && x < focusedImage.width && y < focusedImage.height && distance(pixel(focusedImage, x, y), expected) <= ringTolerance;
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
    const result: EdgeResult = { positions: positions.length, sampled: 0, masked: 0, broken: 0, curved };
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
        const mass = ringMass(Array.from({ length: band + 7 }, (_, i) => read(i - 3)));
        if (mass < (curved ? band - 1.5 : band - 1)) {
          result.broken++;
          result.firstBroken ??= { at: along, pixels: Array.from({ length: band + 5 }, (_, i) => read(i - 2) ?? [-1, -1, -1] as Rgb) };
        }
        continue;
      }
      let ok = false;
      for (let first = -1; first <= lastStart && !ok; first++) {
        let length = 0;
        while (length < need && isRing(...at(first + length))) length++;
        ok = length >= need;
      }
      if (!ok) {
        result.broken++;
        result.firstBroken ??= { at: along, pixels: Array.from({ length: band + 3 }, (_, i) => at(i - 1)).map(([x, y]) => x >= 0 && y >= 0 && x < focusedImage.width && y < focusedImage.height ? pixel(focusedImage, x, y) : [-1, -1, -1] as Rgb) };
      }
    }
    edges[name] = result;
  }
  return { ...base, status: "measured", outside, clipped, ring: { owner: owner.className, part: owner.part, expected, edges } };
}

/* Converts a measurement into pass, allowed skip, or failure with a reason. */
function classify(result: TargetResult): TargetResult {
  if (result.status !== "measured") {
    const allowed = allowedSkips.find(skip => skip.status === result.status && (!skip.page || skip.page === result.page) && skip.signature.test(result.signature) && (!skip.cover || skip.cover.test(result.reason ?? "")));
    return allowed ? { ...result, status: "skipped", reason: `${result.status}${result.reason ? ` by ${result.reason}` : ""}: ${allowed.reason}` } : { ...result, status: "failed", reason: result.reason ? `${result.status}: ${result.reason}` : result.status };
  }
  const reasons: string[] = [];
  if (result.outside) reasons.push(`${result.outside} focus pixels outside the component`);
  if (result.clipped) reasons.push(`${result.clipped} focus pixels a clipping parent would cut`);
  for (const [name, edge] of Object.entries(result.ring!.edges)) {
    if (edge.broken) reasons.push(`${name} edge covered at ${edge.broken}/${edge.sampled} positions`);
    if (!edge.sampled) reasons.push(`${name} edge never sampled (${edge.masked} masked)`);
  }
  if (!reasons.length) return { ...result, status: "passed" };
  const reason = reasons.join("; ");
  const open = knownOpen.find(entry => (!entry.page || entry.page === result.page) && entry.signature.test(result.signature) && entry.reason.test(reason));
  return open ? { ...result, status: "known-open", reason: `${reason} (${open.note})` } : { ...result, status: "failed", reason };
}

async function runMatrix(browser: Browser, origin: string, options: { pages: typeof proofPages; tiers: string[]; modes: string[]; zooms: number[]; injectCss?: string }) {
  return Promise.all(options.zooms.flatMap(zoom => options.modes.map(mode => runConfig(browser, origin, zoom, mode, options.pages, options.tiers, options.injectCss ?? ""))));
}

function summarise(configs: ConfigResult[]) {
  return configs.map(({ zoom, mode, errors, results }) => ({
    zoom, mode,
    stops: results.length,
    passed: results.filter(result => result.status === "passed").length,
    skipped: results.filter(result => result.status === "skipped").length,
    failed: results.filter(result => result.status === "failed").length,
    knownOpen: results.filter(result => result.status === "known-open").length,
    errors: errors.length
  }));
}

/* Known covers of the tagged logo link's ring (Codex review, 2026-11-27).
 * Each must fail the proof; the clean control must pass. */
const negativeCover = (left: string, right: string, height: string, background: string) => `.bf-top-navigation-logo .bf-top-navigation-link:focus-visible::before { content: "" !important; position: absolute !important; display: block !important; inset: auto ${right} 0 ${left} !important; width: auto !important; height: ${height} !important; background: ${background} !important; z-index: 1 !important; pointer-events: none !important; visibility: visible !important; }`;
const negatives = [
  { name: "negative-full-2px", css: negativeCover("0", "0", "2px", "rgb(255, 0, 0)"), zooms: [1] },
  { name: "negative-local-2px", css: negativeCover("6%", "86%", "2px", "rgb(255, 0, 0)"), zooms: [1] },
  { name: "negative-near-color-2px", css: negativeCover("0", "0", "2px", "rgb(66, 150, 255)"), zooms: [1] },
  { name: "negative-outer-1px", css: negativeCover("0", "0", "1px", "rgb(255, 0, 0)"), zooms: [1.5] }
];

async function main() {
  await fs.mkdir(outDir, { recursive: true });
  const { server, origin } = await createStaticServer(process.cwd());
  const browser = await chromium.launch();
  let exitCode = 0;
  try {
    if (args.has("self-test")) {
      const pages = proofPages.filter(page => page.name === "top-navigation");
      const logo = (result: TargetResult) => result.signature.includes("bf-top-navigation-logo");
      const report = [];
      for (const test of [{ name: "control", css: "", zooms: [1, 1.5] }, ...negatives]) {
        const configs = await runMatrix(browser, origin, { pages, tiers: ["editorial"], modes: ["light"], zooms: test.zooms, injectCss: test.css });
        const results = configs.flatMap(config => config.results);
        const logoResults = results.filter(logo);
        const logoFailed = logoResults.some(result => result.status === "failed");
        const errors = configs.flatMap(config => config.errors);
        const expected = test.name === "control" ? !logoFailed && logoResults.length > 0 && !errors.length : logoFailed;
        report.push({ test: test.name, expected: test.name === "control" ? "pass" : "fail", logo: logoResults.map(result => ({ status: result.status, reason: result.reason })), errors, ok: expected });
        console.log(`${expected ? "ok  " : "FAIL"} ${test.name}: logo ${logoResults.map(result => result.reason ?? result.status).join(" | ") || "not found"}`);
        if (!expected) exitCode = 1;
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
      const summary = summarise(configs);
      const failures = configs.flatMap(({ zoom, mode, results }) => results.filter(result => result.status === "failed").map(result => ({ zoom, mode, ...result })));
      const skips = configs.flatMap(({ zoom, mode, results }) => results.filter(result => result.status === "skipped").map(result => ({ zoom, mode, page: result.page, tier: result.tier, signature: result.signature, reason: result.reason })));
      const errors = configs.flatMap(({ zoom, mode, errors: list }) => list.map(message => ({ zoom, mode, message })));
      const noStops = [...new Set(configs.flatMap(config => config.noStops))].sort();
      const open = configs.flatMap(({ zoom, mode, results }) => results.filter(result => result.status === "known-open").map(result => ({ zoom, mode, page: result.page, tier: result.tier, signature: result.signature, reason: result.reason })));
      await fs.writeFile(path.join(outDir, "report.json"), `${JSON.stringify({ pages: pages.map(page => page.name), excluded: Object.fromEntries(excludedPages), summary, configs }, null, 2)}\n`);
      await fs.writeFile(path.join(outDir, "failures.json"), `${JSON.stringify({ failures, errors, skips, knownOpen: open, noStops }, null, 2)}\n`);
      console.table(summary);
      const stops = summary.reduce((total, config) => total + config.stops, 0);
      console.log(`Focus coverage: ${pages.length} pages, ${stops} keyboard stops, ${failures.length} failures, ${skips.length} allowed skips, ${open.length} known-open, ${errors.length} page errors.`);
      for (const entry of open) console.log(`  known-open ${entry.zoom}x ${entry.mode} ${entry.tier} ${entry.page}: ${entry.reason}`);
      console.log(`Pages without keyboard stops: ${noStops.join(", ") || "none"}.`);
      for (const failure of failures.slice(0, 40)) console.log(`  ${failure.zoom}x ${failure.mode} ${failure.tier} ${failure.page} ${failure.signature}: ${failure.reason}`);
      for (const error of errors.slice(0, 10)) console.log(`  error ${error.zoom}x ${error.mode}: ${error.message}`);
      if (failures.length || errors.length) exitCode = 1;
    }
  } finally {
    await browser.close();
    await closeServer(server);
  }
  process.exitCode = exitCode;
}

await main();
