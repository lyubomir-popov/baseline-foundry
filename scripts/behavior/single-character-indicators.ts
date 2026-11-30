import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Page } from "playwright";
import { closeServer, createStaticServer, waitForFonts } from "../component-demo-shared.ts";
import { assert, openBrowser } from "./browser-helpers.ts";

type Tier = "editorial" | "documentation" | "app" | "os";
type Sample = { item: string; kind: string; variant: string; tier: Tier; caption: string; measure: Record<string, number | string | boolean> };

const tiers: Tier[] = ["editorial", "documentation", "app", "os"];
const pagePath = "/demo/spec/buckets/24-single-character-indicators.html";
// Brief 24 as corrected by the coordinator (November 30): a Badge paints the
// approved 1em band, so one character is a 1em circle (0.75rem type, 0.625rem
// on OS). Px at a 16px root.
const badgeCircle: Record<Tier, number> = { editorial: 12, documentation: 12, app: 12, os: 10 };
// A one-character Chip is marked is-single and drops both Action insets: its
// inline padding is its own block inset around one 1lh column, so it is a
// circle at its seat height. A construction exception to the Action keyline.
// Badge digits are circles; a wide glyph (W) grows past the band by the
// brief's construction and is not a specimen here.

function checkSamples(samples: Sample[], scale: number): { checks: number; failures: string[] } {
  const failures: string[] = [];
  let checks = 0;
  const truth = (label: string, condition: boolean, detail: string) => {
    checks++;
    if (!condition) failures.push(`${label}: ${detail}`);
  };
  const near = (label: string, actual: number, expected: number, tolerance = 0.01) =>
    truth(label, Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, `expected ${expected}, received ${actual}`);
  const find = (tier: Tier, item: string, variant: string) => samples.find(sample => sample.tier === tier && sample.item === item && sample.variant === variant)!;
  for (const sample of samples.filter(item => item.variant === "proposed")) {
    const m = sample.measure as Record<string, number> & { text: string; official: boolean };
    const current = find(sample.tier, sample.item, "current").measure as Record<string, number>;
    const label = `${scale}x ${sample.tier} ${sample.caption}`;
    if (sample.kind === "badge") {
      near(`${label} paints the 1em band`, m.paintHeight, badgeCircle[sample.tier]);
      if (m.text.length === 1) near(`${label} is a circle`, m.paintWidth, m.paintHeight);
      else truth(`${label} grows into a pill`, m.paintWidth > m.paintHeight + 1, `${m.paintWidth} × ${m.paintHeight}`);
      truth(`${label} paints half-height round caps`, m.caps === 2 && Math.abs(m.capSize - m.paintHeight) <= 0.01, `${m.caps} radial caps of ${m.capSize}px for a ${m.paintHeight}px band`);
      near(`${label} shares the host baseline`, m.baselineOffset, 0, 0.02);
      near(`${label} keeps the host line box`, m.hostHeight, current.hostHeight);
      near(`${label} keeps its plain twin's line box`, m.hostHeight, m.plainHostHeight);
      if (m.clearance !== undefined) truth(`${label} clears its host's painted stroke`, m.clearance > 0, `clearance ${m.clearance}`);
    } else if (sample.kind === "status") {
      near(`${label} shares the host baseline`, m.baselineOffset, 0, 0.02);
      near(`${label} keeps the host line box`, m.hostHeight, current.hostHeight);
      near(`${label} keeps its plain twin's line box`, m.hostHeight, m.plainHostHeight);
    } else if (sample.kind === "chip") {
      if (m.text.length === 1) {
        near(`${label} is a circle`, m.width, m.height);
        truth(`${label} drops the Action insets`, Math.abs(m.paddingInlineStart - m.paddingBlockStart) <= 0.01 && Math.abs(m.paddingInlineEnd - m.paddingBlockStart) <= 0.01 && (m.actionInset === m.paddingBlockStart || Math.abs(m.paddingInlineStart - m.actionInset) > 0.01), `inline ${m.paddingInlineStart}/${m.paddingInlineEnd}, block ${m.paddingBlockStart}, Action ${m.actionInset}`);
        if (sample.item === "chip-nav-5") {
          // The 5rem row's keyline and gutter still cut the circle on wide
          // tiers; the shape only reduces the cut. The 10rem row fixes it.
          truth(`${label} is cut less than Current`, m.cut < current.cut || current.cut === 0, `cut ${current.cut} → ${m.cut}`);
        } else {
          truth(`${label} is whole`, m.overflow <= 0 && m.cut <= 0.01 && m.clipped <= 0.01, `overflow ${m.overflow}, cut ${m.cut}, clipped ${m.clipped}`);
        }
      } else {
        truth(`${label} is a pill`, Math.min(m.radius, m.height / 2) === m.height / 2, `radius ${m.radius}, height ${m.height}`);
      }
      if (sample.item === "chip-1") near(`${label} sits at the standalone seat`, m.height, (find(sample.tier, "chip-n", "proposed").measure as Record<string, number>).height, 0.001);
      if (m.baselineOffset !== undefined) near(`${label} shares the label baseline`, m.baselineOffset, 0, 0.02);
    } else if (sample.kind === "button") {
      near(`${label} stays the SP-9 square`, m.width, m.height, 0.02);
      near(`${label} is unchanged`, m.width, current.width);
    } else if (sample.kind === "radio" || sample.kind === "choice") {
      truth(`${label} uses the official radio`, m.official === true, "no .bf-radio > .bf-radio-input + .bf-radio-label");
      truth(`${label} has no separate dot box`, m.afterWidth === 0, `::after is ${m.afterWidth}px wide`);
      const whole = (value: number) => Math.abs(value - Math.round(value)) <= 0.01;
      truth(`${label} keeps whole device pixels with matching parity`, whole(m.outerDevice) && whole(m.dotDevice) && Math.round(m.outerDevice) % 2 === Math.round(m.dotDevice) % 2, `outer ${m.outerDevice}, dot ${m.dotDevice} device px`);
      near(`${label} draws the dot as the circle's own centre`, m.geometricOffset, 0, 0.01);
      truth(`${label} paints no other dot on the mark`, (m as unknown as { markImage: string }).markImage === "none", `background-image ${(m as unknown as { markImage: string }).markImage}`);
      if (sample.kind === "choice") {
        near(`${label} matches the official radio mark`, m.outer, (find(sample.tier, "radio", "proposed").measure as Record<string, number>).outer);
        near(`${label} starts its text on the official radio keyline`, m.textStart, m.keyline);
        near(`${label} keeps the row height`, m.rowHeight, current.rowHeight);
      }
    } else if (sample.kind === "choice-legacy") {
      for (const key of ["rowHeight", "textStart", "textTop", "metaTop"]) near(`${label} keeps its original ${key}`, m[key], current[key]);
    }
  }
  return { checks, failures };
}

// Offset of the dot's centre from the circle's, read from the raster in
// device pixels. The mark is shot as rendered and again filled with the link
// colour; the dot is the filled render minus the real one, so both centres
// carry identical anti-aliasing at any sub-pixel position. Old construction:
// about 0.6 (1x) and 0.9 (1.5x) device px on Sites.
async function radioOffset(page: Page, tier: Tier, item: string, variant: string): Promise<number> {
  const selector = `.b24-sample[data-tier="${tier}"][data-item="${item}"][data-variant="${variant}"]`;
  const box = await page.evaluate(selector => {
    const label = document.querySelector(selector)!.querySelector(".b24-host")!.shadowRoot!.querySelector<HTMLElement>("[data-radio], [data-choice] .bf-radio-label")!;
    label.scrollIntoView({ block: "center" });
    const rect = label.getBoundingClientRect();
    const style = getComputedStyle(label, "::before");
    return { x: rect.left + parseFloat(style.left), y: rect.top + parseFloat(style.top), size: parseFloat(style.width) };
  }, selector);
  const pad = 2;
  const clip = { x: box.x - pad, y: box.y - pad, width: box.size + (pad * 2), height: box.size + (pad * 2) };
  const shoot = async (css: string | null) => {
    if (css) {
      await page.evaluate(({ selector, css }) => {
        const style = document.createElement("style");
        style.dataset.b24Disc = "";
        style.textContent = css;
        document.querySelector(selector)!.querySelector(".b24-host")!.shadowRoot!.append(style);
      }, { selector, css });
    }
    const shot = await page.screenshot({ clip });
    if (css) await page.evaluate(selector => document.querySelector(selector)!.querySelector(".b24-host")!.shadowRoot!.querySelector("style[data-b24-disc]")!.remove(), selector);
    return shot;
  };
  const real = await shoot(null);
  // Repeated classes outrank any mutation on the checked selector.
  const mark = ".bf-radio-label.bf-radio-label.bf-radio-label.bf-radio-label";
  const disc = await shoot(`${mark}::before { background: var(--bf-color-link-default) !important; box-shadow: none !important; } ${mark}::after { opacity: 0 !important; }`);
  // The host's own paint (a Choice Row's active fill) cancels out.
  const none = await shoot(`${mark}::before, ${mark}::after { opacity: 0 !important; }`);
  return page.evaluate(async ([realSource, discSource, noneSource]) => {
    const pixels = async (source: string) => {
      const image = new Image();
      image.src = `data:image/png;base64,${source}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
    };
    const a = await pixels(realSource);
    const b = await pixels(discSource);
    const c = await pixels(noneSource);
    // Coverage of the link colour: distance from white along the red channel.
    const cover = (data: Uint8ClampedArray, index: number) => Math.max(0, Math.min(1, (255 - data[index]) / 255));
    let ds = 0, dx = 0, dy = 0, cs = 0, cx = 0, cy = 0;
    for (let y = 0; y < a.height; y++) {
      for (let x = 0; x < a.width; x++) {
        const index = ((y * a.width) + x) * 4;
        const full = Math.max(0, cover(b.data, index) - cover(c.data, index));
        const dot = Math.max(0, cover(b.data, index) - cover(a.data, index));
        ds += full; dx += full * (x + 0.5); dy += full * (y + 0.5);
        cs += dot; cx += dot * (x + 0.5); cy += dot * (y + 0.5);
      }
    }
    if (cs === 0 || ds === 0) return Infinity;
    return Math.max(Math.abs((cx / cs) - (dx / ds)), Math.abs((cy / cs) - (dy / ds)));
  }, [real.toString("base64"), disc.toString("base64"), none.toString("base64")]);
}

type SearchState = { filled: boolean; hover: boolean; focus: boolean };
const searchStates: SearchState[] = [false, true].flatMap(filled => [false, true].flatMap(hover => [false, true].map(focus => ({ filled, hover, focus }))));
const describe = (state: SearchState) => `${state.filled ? "filled" : "empty"}, ${state.hover ? "hovered" : "at rest"}, ${state.focus ? "focused" : "blurred"}`;

// Puts a search field in one state, then compares it with the same render in
// which a test-only rule hides the native search controls.
async function nativeSearchPaints(page: Page, tier: Tier, item: string, variant: string, state: SearchState): Promise<boolean> {
  const sample = page.locator(`.b24-sample[data-tier="${tier}"][data-item="${item}"][data-variant="${variant}"]`);
  const input = sample.locator("input[type='search']");
  await input.scrollIntoViewIfNeeded();
  await input.evaluate((element, filled) => { (element as HTMLInputElement).value = filled ? "Atlas" : ""; }, state.filled);
  if (state.focus) await input.focus();
  else await input.evaluate(element => (element as HTMLInputElement).blur());
  if (state.hover) await input.hover();
  else await page.mouse.move(1, 1);
  const box = sample.locator("[data-search]");
  const shot = async () => box.screenshot({ animations: "disabled" });
  const before = await shot();
  await sample.evaluate(article => {
    const style = document.createElement("style");
    style.dataset.b24Probe = "";
    style.textContent = "input[type='search']::-webkit-search-cancel-button, input[type='search']::-webkit-search-decoration { appearance: none !important; display: none !important; }";
    article.querySelector(".b24-host")!.shadowRoot!.append(style);
  });
  const after = await shot();
  await sample.evaluate(article => article.querySelector(".b24-host")!.shadowRoot!.querySelector("style[data-b24-probe]")!.remove());
  await input.evaluate(element => { (element as HTMLInputElement).value = "Atlas"; (element as HTMLInputElement).blur(); });
  return !before.equals(after);
}

// In which of the eight states the native clear paints.
async function searchMatrix(page: Page, tier: Tier, item: string, variant: string): Promise<boolean[]> {
  const painted: boolean[] = [];
  for (const state of searchStates) painted.push(await nativeSearchPaints(page, tier, item, variant, state));
  return painted;
}

// Largest raster difference, outside the round outline (plus 0.75px for
// antialiasing), between a digit Badge and the same Badge with no paint. The
// no-paint twin keeps the glyph, guides and host, so only paint that strays
// past half-height round caps (such as square caps) differs.
async function badgeOutsidePaint(page: Page, tier: Tier, variant: string): Promise<number> {
  const locate = (paint: boolean) => page.evaluate(({ tier, variant, paint }) => {
    const badge = document.querySelector(`.b24-sample[data-tier="${tier}"][data-item="badge-p-1"][data-variant="${variant}"] .b24-host`)!.shadowRoot!.querySelector<HTMLElement>("[data-indicator]")!;
    if (paint) badge.style.removeProperty("background-image");
    else badge.style.setProperty("background-image", "none", "important");
    badge.scrollIntoView({ block: "center" });
    const rect = badge.getBoundingClientRect();
    const size = parseFloat(getComputedStyle(badge).backgroundSize.split(",")[0].trim().split(" ")[1]);
    return { x: rect.left, y: rect.top + ((rect.height - size) / 2), width: rect.width, height: size };
  }, { tier, variant, paint });
  const pad = 2;
  const box = await locate(true);
  const clip = { x: box.x - pad, y: box.y - pad, width: box.width + (pad * 2), height: box.height + (pad * 2) };
  const painted = await page.screenshot({ clip });
  await locate(false);
  const bare = await page.screenshot({ clip });
  await locate(true);
  return page.evaluate(async ({ sources, pad, width, height }) => {
    const read = async (source: string) => {
      const image = new Image();
      image.src = `data:image/png;base64,${source}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return { data: context.getImageData(0, 0, image.width, image.height).data, columns: image.width, rows: image.height };
    };
    const [a, b] = [await read(sources[0]), await read(sources[1])];
    const scale = a.columns / (width + (pad * 2));
    const radius = height / 2;
    const left = pad + radius;
    const right = pad + width - radius;
    const middle = pad + radius;
    let largest = 0;
    for (let row = 0; row < a.rows; row++) {
      for (let column = 0; column < a.columns; column++) {
        const x = (column + 0.5) / scale;
        const y = (row + 0.5) / scale;
        if (x < pad || x > pad + width || y < pad || y > pad + height) continue;
        const cx = x < left ? left : x > right ? right : x;
        if (Math.hypot(x - cx, y - middle) <= radius + 0.75) continue;
        const index = ((row * a.columns) + column) * 4;
        const difference = (Math.abs(a.data[index] - b.data[index]) + Math.abs(a.data[index + 1] - b.data[index + 1]) + Math.abs(a.data[index + 2] - b.data[index + 2])) / 765;
        largest = Math.max(largest, difference);
      }
    }
    return largest;
  }, { sources: [painted.toString("base64"), bare.toString("base64")], pad, width: box.width, height: box.height });
}

const mutations = [
  { name: "Badge restored to content-box", css: ".bf-badge { box-sizing: content-box !important; }", expect: "Badge 3 in a paragraph is a circle" },
  { name: "Badge min-inline-size removed", css: ".bf-badge { min-inline-size: 0 !important; }", expect: "Badge 3 in a Chip is a circle" },
  { name: "Badge minimum width 1em + 1px (Codex)", css: ".bf-badge { min-inline-size: calc(1em + 1px) !important; }", expect: "Badge 3 in a paragraph is a circle" },
  { name: "Badge paint and text shifted down 1px (Codex)", css: ".bf-badge { position: relative !important; top: 1px !important; }", expect: "Badge 3 in a paragraph shares the host baseline" },
  { name: "Badge radial caps replaced by rectangles (Codex)", css: ".bf-badge { background-image: linear-gradient(var(--bf-ui-badge-background), var(--bf-ui-badge-background)), linear-gradient(var(--bf-ui-badge-background), var(--bf-ui-badge-background)), linear-gradient(var(--bf-ui-badge-background), var(--bf-ui-badge-background)) !important; }", expect: "Badge 3 in a paragraph paints half-height round caps", corners: true },
  { name: "Action insets restored on is-single (Codex)", css: ".bf-chip.is-single { --bf-ui-chip-padding-inline: var(--bf-component-inline-inset-action) !important; }", expect: "Chip, one character (is-single) drops the Action insets" },
  { name: "is-single column collapsed to its glyph", css: ".bf-chip.is-single { grid-template-columns: auto !important; }", expect: "Chip, one character (is-single) is a circle" },
  { name: "odd-parity radio dot", css: ".bf-radio-label { --bf-radio-ring-size: 0.28125rem !important; }", expect: "Official radio, checked keeps whole device pixels with matching parity" },
  { name: "radio dot moved 0.5px by a gradient on the same box (Codex)", css: ".bf-radio-input:checked + .bf-radio-label::before { box-shadow: none !important; background: radial-gradient(circle at calc(50% + 0.5px) 50%, var(--bf-color-background-default) 0 calc(var(--bf-radio-dot-size) / 2), var(--bf-color-link-default) 0) !important; }", expect: "Official radio, checked paints no other dot on the mark", radio: true },
  { name: "Badge off the host baseline", css: ".bf-badge { vertical-align: 0.125rem !important; }", expect: "Badge 3 in a paragraph shares the host baseline" },
  { name: "StatusLabel text row not baseline-aligned", css: ".bf-side-navigation-text { align-items: center !important; }", expect: "StatusLabel 3 in a side-navigation text row shares the host baseline" },
  { name: "original Choice Row anatomy given the new grid", css: ".bf-choice-row:not(:has(> .bf-radio)) { grid-template-columns: minmax(0, 1fr) auto !important; padding-block: 0 !important; }", expect: "Choice Row, original markup (native radio) keeps its original rowHeight" }
];
const nativeCancel = "input[type='search']::-webkit-search-cancel-button { appearance: auto !important; display: block !important; }";
const hideNative = "input[type='search']::-webkit-search-cancel-button { appearance: none !important; display: none !important; }";

const proposedStyle = (page: Page, css: string | null) => page.evaluate(css => {
  for (const article of document.querySelectorAll(".b24-sample[data-variant='proposed']")) {
    const root = article.querySelector(".b24-host")!.shadowRoot!;
    root.querySelector("style[data-b24-mutation]")?.remove();
    if (css) {
      const style = document.createElement("style");
      style.dataset.b24Mutation = "";
      style.textContent = css;
      root.append(style);
    }
  }
}, css);
const measureAll = (page: Page) => page.evaluate(() => (window as unknown as { b24Measure: () => Sample[] }).b24Measure());

export async function verifySingleCharacterIndicators(origin: string): Promise<void> {
  const provenance = JSON.parse(await fs.readFile(path.resolve("demo/spec/buckets/24-current/provenance.json"), "utf8")) as { sha256: string };
  const pinned = crypto.createHash("sha256").update(await fs.readFile(path.resolve("demo/spec/buckets/24-current/styles.css"))).digest("hex");
  assert(pinned === provenance.sha256, `Bucket 24's pinned Current bundle differs from its provenance (${pinned}).`);

  const browser = await openBrowser();
  let checks = 0;
  let mutated = 0;
  const evidence: string[] = [];
  try {
    for (const scale of [1, 1.5]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: scale });
      await context.addInitScript("globalThis.__name = value => value;");
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
      await page.goto(`${origin}${pagePath}`, { waitUntil: "networkidle" });
      await page.waitForSelector('html[data-b24-ready="true"]');
      await waitForFonts(page);
      // Carets blink; keep them out of the raster comparisons.
      await page.evaluate(() => document.querySelectorAll(".b24-host").forEach(host => {
        const style = document.createElement("style");
        style.textContent = "* { caret-color: transparent !important; }";
        host.shadowRoot!.append(style);
      }));

      const clean = checkSamples(await measureAll(page), scale);
      assert(clean.failures.length === 0, `Bucket 24 specimens differ from the brief:\n${clean.failures.join("\n")}`);
      checks += clean.checks;

      for (const tier of tiers) {
        for (const item of ["radio", "choice-row"]) {
          const offset = await radioOffset(page, tier, item, "proposed");
          checks++;
          assert(offset <= 0.05, `${scale}x ${tier} ${item}: the dot's raster centre is ${offset.toFixed(3)} device px from the ring's.`);
        }
        const before = await radioOffset(page, tier, "radio", "current");
        evidence.push(`${scale}x ${tier} current radio ${before.toFixed(2)}`);
        const corners = await badgeOutsidePaint(page, tier, "proposed");
        checks++;
        assert(corners <= 0.1, `${scale}x ${tier}: the digit Badge paints outside its round outline (difference ${corners.toFixed(3)}).`);
        // Search with BF's clear action: never the native clear, in any state.
        const compound = await searchMatrix(page, tier, "search", "proposed");
        checks += searchStates.length;
        assert(compound.every(painted => !painted), `${scale}x ${tier}: a native search clear button paints beside BF's own when ${searchStates.filter((_, index) => compound[index]).map(describe).join("; ")}.`);
        const compoundCurrent = await searchMatrix(page, tier, "search", "current");
        checks++;
        assert(compoundCurrent.some(Boolean), `${scale}x ${tier}: the search check did not see the native clear button in the Current build, so it cannot detect one.`);
        // A bare search field keeps the native clear in the same states.
        const bare = await searchMatrix(page, tier, "search-bare", "proposed");
        const bareCurrent = await searchMatrix(page, tier, "search-bare", "current");
        checks += searchStates.length;
        assert(bare.some(Boolean) && bare.every((painted, index) => painted === bareCurrent[index]), `${scale}x ${tier}: the bare search field's native clear differs from Current (${searchStates.map((state, index) => `${describe(state)} ${bareCurrent[index]} → ${bare[index]}`).join("; ")}).`);
      }

      if (scale === 1) {
        for (const mutation of mutations) {
          await proposedStyle(page, mutation.css);
          const result = checkSamples(await measureAll(page), scale);
          // Raster contracts must see the same mutation in every tier.
          for (const tier of tiers) {
            if ("corners" in mutation) assert(await badgeOutsidePaint(page, tier, "proposed") > 0.1, `Mutation "${mutation.name}" left no paint outside the ${tier} digit Badge's round outline.`);
            if ("radio" in mutation) assert(await radioOffset(page, tier, "radio", "proposed") > 0.05, `Mutation "${mutation.name}" was not seen in the ${tier} radio raster.`);
          }
          await proposedStyle(page, null);
          const missing = tiers.filter(tier => !result.failures.some(failure => failure.startsWith(`1x ${tier} Proposed · ${mutation.expect}`)));
          assert(missing.length === 0, `Mutation "${mutation.name}" did not fail "${mutation.expect}" in ${missing.join(", ")}: ${result.failures.slice(0, 4).join(" | ") || "no failures"}.`);
          const restored = checkSamples(await measureAll(page), scale);
          assert(restored.failures.length === 0, `Restoring "${mutation.name}" did not return to green: ${restored.failures.join(" | ")}.`);
          mutated++;
        }
        await proposedStyle(page, nativeCancel);
        // One hover and focus at a time.
        const caught: boolean[] = [];
        for (const tier of tiers) caught.push(await nativeSearchPaints(page, tier, "search", "proposed", { filled: true, hover: true, focus: true }));
        await proposedStyle(page, null);
        assert(caught.every(Boolean), `Restoring the native search cancel button was not detected in ${tiers.filter((_, index) => !caught[index]).join(", ")}.`);
        mutated++;
        // Codex: suppressing the native clear on a bare field must fail.
        await proposedStyle(page, hideNative);
        const lost: boolean[] = [];
        for (const tier of tiers) {
          const bare = await searchMatrix(page, tier, "search-bare", "proposed");
          const bareCurrent = await searchMatrix(page, tier, "search-bare", "current");
          lost.push(bare.some((painted, index) => painted !== bareCurrent[index]));
        }
        await proposedStyle(page, null);
        assert(lost.every(Boolean), `Hiding the bare search field's native clear was not detected in ${tiers.filter((_, index) => !lost[index]).join(", ")}.`);
        mutated++;
      }
      assert(errors.length === 0, `Expected no browser errors on bucket 24: ${errors.join(" | ")}.`);
      await context.close();
    }

    // Narrow screens: rows scroll inside the frame and each Current/Proposed
    // pair stays side by side; the document itself never scrolls sideways.
    const narrow = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const phone = await narrow.newPage();
    await phone.goto(`${origin}${pagePath}`, { waitUntil: "networkidle" });
    await phone.waitForSelector('html[data-b24-ready="true"]');
    const layout = () => phone.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      split: [...document.querySelectorAll(".b24-group")].filter(group => {
        const [current, proposed] = [...group.querySelectorAll(".b24-sample")].map(sample => sample.getBoundingClientRect());
        return Math.abs(current.top - proposed.top) > 0.5 || proposed.left < current.right;
      }).length,
      scrolling: [...document.querySelectorAll(".b24-track")].filter(track => track.scrollWidth > track.clientWidth).length,
    }));
    const narrowLayout = await layout();
    checks += 3;
    assert(narrowLayout.overflow <= 0, `At 390px the bucket 24 document scrolls sideways by ${narrowLayout.overflow}px.`);
    assert(narrowLayout.split === 0, `At 390px ${narrowLayout.split} Current/Proposed pairs are no longer side by side.`);
    assert(narrowLayout.scrolling > 0, "At 390px no tier row scrolls locally, so the narrow check proves nothing.");
    for (const [name, css, failed] of [
      ["rows overflow the document", ".b24-track { overflow-x: visible !important; }", (value: typeof narrowLayout) => value.overflow > 0],
      ["pairs wrap apart", ".b24-group { flex-wrap: wrap !important; }", (value: typeof narrowLayout) => value.split > 0],
    ] as const) {
      await phone.addStyleTag({ content: css });
      assert(failed(await layout()), `Narrow mutation "${name}" was not detected.`);
      await phone.evaluate(() => document.head.lastElementChild!.remove());
      mutated++;
    }
    await narrow.close();
  } finally {
    await browser.close();
  }
  console.log(`Single-character indicators passed: ${checks} checks across four tiers at 1x and 1.5x (Badge digits are 1em circles with round caps and no paint outside them, longer values pills, on the host baseline with their plain twin's line box and positive clearance net of the host stroke; is-single Chips drop both Action insets, a construction exception, to be circles at their seat's exact height; the radio dot is the circle's own centre (geometric 0.01px, raster 0.05 device px) with whole-pixel parity, the Choice Row uses it on the official keyline and the original Choice Row markup is unchanged; no native search clear paints beside BF's own in any of eight states, and a bare search field keeps it; at 390px rows scroll locally with pairs side by side), ${mutated} mutations each failed in every tier and restored green. Current radio raster offsets: ${evidence.join("; ")}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server, origin } = await createStaticServer(path.resolve("."));
  try {
    await verifySingleCharacterIndicators(origin);
  } finally {
    await closeServer(server);
  }
}
