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
// A one-character Chip is marked is-single and drops both Action insets, so it
// is a circle at its seat height: a construction exception to the Action keyline.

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
      near(`${label} shares the host baseline`, m.baselineOffset, 0, 0.02);
      near(`${label} keeps the host line box`, m.hostHeight, current.hostHeight);
      if (m.clearance !== undefined) truth(`${label} clears its host paint`, m.clearance > 0, `clearance ${m.clearance}`);
    } else if (sample.kind === "status") {
      near(`${label} shares the host baseline`, m.baselineOffset, 0, 0.02);
      near(`${label} keeps the host line box`, m.hostHeight, current.hostHeight);
    } else if (sample.kind === "chip") {
      if (m.text.length === 1) {
        near(`${label} is a circle`, m.width, m.height);
        truth(`${label} is whole`, m.overflow <= 0 && m.clipped <= 0.01, `overflow ${m.overflow}, clipped ${m.clipped}`);
      } else {
        truth(`${label} is a pill`, m.radius >= m.height / 2, `radius ${m.radius}, height ${m.height}`);
      }
      if (sample.item === "chip-1") near(`${label} sits at the standalone seat`, m.height, (find(sample.tier, "chip-n", "proposed").measure as Record<string, number>).height, 0.02);
      if (m.baselineOffset !== undefined) near(`${label} shares the label baseline`, m.baselineOffset, 0, 0.02);
    } else if (sample.kind === "button") {
      near(`${label} stays the SP-9 square`, m.width, m.height, 0.02);
      near(`${label} is unchanged`, m.width, current.width);
    } else if (sample.kind === "radio" || sample.kind === "choice") {
      truth(`${label} uses the official radio`, m.official === true, "no .bf-radio > .bf-radio-input + .bf-radio-label");
      truth(`${label} has no separate dot box`, m.afterWidth === 0, `::after is ${m.afterWidth}px wide`);
      const whole = (value: number) => Math.abs(value - Math.round(value)) <= 0.01;
      truth(`${label} keeps whole device pixels with matching parity`, whole(m.outerDevice) && whole(m.dotDevice) && Math.round(m.outerDevice) % 2 === Math.round(m.dotDevice) % 2, `outer ${m.outerDevice}, dot ${m.dotDevice} device px`);
      if (sample.kind === "choice") near(`${label} matches the official radio mark`, m.outer, (find(sample.tier, "radio", "proposed").measure as Record<string, number>).outer);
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
  const disc = await shoot(".bf-radio-label::before { background: var(--bf-color-link-default) !important; box-shadow: none !important; } .bf-radio-label::after { opacity: 0 !important; }");
  // The host's own paint (a Choice Row's active fill) cancels out.
  const none = await shoot(".bf-radio-label::before, .bf-radio-label::after { opacity: 0 !important; }");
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
    return Math.max(Math.abs((cx / cs) - (dx / ds)), Math.abs((cy / cs) - (dy / ds)));
  }, [real.toString("base64"), disc.toString("base64"), none.toString("base64")]);
}

// Hovers and focuses the Search box with text, then compares it with the same
// render in which a test-only rule hides the native search controls.
async function nativeSearchPaints(page: Page, tier: Tier, variant: string): Promise<boolean> {
  const sample = page.locator(`.b24-sample[data-tier="${tier}"][data-item="search"][data-variant="${variant}"]`);
  const input = sample.locator("input[type='search']");
  await input.scrollIntoViewIfNeeded();
  await input.hover();
  await input.focus();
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
  await input.blur();
  return !before.equals(after);
}

const mutations = [
  { name: "Badge restored to content-box", css: ".bf-badge { box-sizing: content-box !important; }", expect: "Badge 3 in a paragraph is a circle" },
  { name: "Badge min-inline-size removed", css: ".bf-badge { min-inline-size: 0 !important; }", expect: "Badge 3 in a Chip is a circle" },
  { name: "single-character Chip min-inline-size removed", css: ".bf-chip.is-single { min-inline-size: 0 !important; inline-size: auto !important; }", expect: "Chip, one character (is-single) is a circle" },
  { name: "odd-parity radio dot", css: ".bf-radio-label { --bf-radio-ring-size: 0.28125rem !important; }", expect: "Official radio, checked keeps whole device pixels with matching parity" },
  { name: "Badge off the host baseline", css: ".bf-badge { vertical-align: 0.125rem !important; }", expect: "Badge 3 in a paragraph shares the host baseline" },
  { name: "StatusLabel text row not baseline-aligned", css: ".bf-side-navigation-text { align-items: center !important; }", expect: "StatusLabel 3 in a side-navigation text row shares the host baseline" }
];
const nativeCancel = "input[type='search']::-webkit-search-cancel-button { appearance: auto !important; display: block !important; }";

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
          assert(offset <= 0.1, `${scale}x ${tier} ${item}: the dot's raster centre is ${offset.toFixed(3)} device px from the ring's.`);
        }
        const before = await radioOffset(page, tier, "radio", "current");
        evidence.push(`${scale}x ${tier} current radio ${before.toFixed(2)}`);
        checks++;
        assert(!(await nativeSearchPaints(page, tier, "proposed")), `${scale}x ${tier}: a native search clear button paints in the Search box.`);
        checks++;
        assert(await nativeSearchPaints(page, tier, "current"), `${scale}x ${tier}: the search check did not see the native clear button in the Current build, so it cannot detect one.`);
      }

      if (scale === 1) {
        for (const mutation of mutations) {
          await proposedStyle(page, mutation.css);
          const result = checkSamples(await measureAll(page), scale);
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
        for (const tier of tiers) caught.push(await nativeSearchPaints(page, tier, "proposed"));
        await proposedStyle(page, null);
        assert(caught.every(Boolean), `Restoring the native search cancel button was not detected in ${tiers.filter((_, index) => !caught[index]).join(", ")}.`);
        mutated++;
      }
      assert(errors.length === 0, `Expected no browser errors on bucket 24: ${errors.join(" | ")}.`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
  console.log(`Single-character indicators passed: ${checks} checks across four tiers at 1x and 1.5x (Badges are 1em circles or pills on the host baseline with positive clearance; is-single Chips drop both Action insets, a construction exception, to be circles at their seat; the radio dot is centred with whole-pixel parity and the Choice Row uses it; no native search clear button paints), ${mutated} mutations each failed in every tier and restored green. Current radio raster offsets: ${evidence.join("; ")}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server, origin } = await createStaticServer(path.resolve("."));
  try {
    await verifySingleCharacterIndicators(origin);
  } finally {
    await closeServer(server);
  }
}
