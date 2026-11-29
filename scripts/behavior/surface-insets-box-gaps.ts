import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { closeServer, createStaticServer, waitForFonts } from "../component-demo-shared.ts";
import { assert, openBrowser } from "./browser-helpers.ts";

type Tier = "editorial" | "documentation" | "app" | "os";
type Viewport = "large" | "small";
type PerTier = Record<Tier, number>;
type Expectations = {
  pageViewport: Viewport;
  group: PerTier;
  section: PerTier;
  item: PerTier;
  gutter: Record<Viewport, PerTier>;
  overlay: PerTier;
  current: { optionGap: PerTier; gutter: Record<Viewport, PerTier> };
};

const tiers: Tier[] = ["editorial", "documentation", "app", "os"];
const pagePath = "/demo/spec/buckets/23-surface-insets-box-gaps.html";

// Brief 23 after the November 29 owner decisions (px at a 16px root). The
// page is checked at a 1280px window: a Large viewport, and the width at which
// no tier row may scroll sideways.
export const surfaceInsetExpectations: Expectations = {
  pageViewport: "large",
  group: { editorial: 24, documentation: 20, app: 20, os: 24 },
  // SP-6 section gap; OS is BF's tier value, three OS body lines.
  section: { editorial: 72, documentation: 40, app: 40, os: 48 },
  item: { editorial: 8, documentation: 4, app: 4, os: 4 },
  gutter: {
    large: { editorial: 32, documentation: 32, app: 24, os: 16 },
    small: { editorial: 24, documentation: 24, app: 24, os: 24 }
  },
  overlay: { editorial: 24, documentation: 16, app: 16, os: 8 },
  // Shipped main values the current specimens must keep.
  current: {
    optionGap: { editorial: 16, documentation: 12, app: 12, os: 8 },
    gutter: {
      large: { editorial: 32, documentation: 32, app: 24, os: 32 },
      small: { editorial: 24, documentation: 24, app: 24, os: 24 }
    }
  }
};

// Runs in the page. Measures every specimen from the DOM and returns all
// mismatches with the number of checked relationships.
function checkPage(expect: Expectations): { checks: number; failures: string[] } {
  const failures: string[] = [];
  let checks = 0;
  const near = (label: string, actual: number, expected: number) => {
    checks++;
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > 0.05) failures.push(`${label}: expected ${expected}, received ${Math.round(actual * 1000) / 1000}`);
  };
  const truth = (label: string, condition: boolean, detail: string) => {
    checks++;
    if (!condition) failures.push(`${label}: ${detail}`);
  };
  const blockGap = (a: Element, b: Element) => {
    const view = a.ownerDocument.defaultView!;
    return b.getBoundingClientRect().top - a.getBoundingClientRect().bottom
      - parseFloat(view.getComputedStyle(a).marginBlockEnd) - parseFloat(view.getComputedStyle(b).marginBlockStart);
  };
  const inlineGap = (a: Element, b: Element) => b.getBoundingClientRect().left - a.getBoundingClientRect().right;
  const resolve = (owner: Element, property: string) => {
    const probe = owner.ownerDocument.createElement("span");
    probe.style.cssText = `position: absolute; visibility: hidden; inline-size: var(${property});`;
    owner.append(probe);
    const value = probe.getBoundingClientRect().width;
    probe.remove();
    return value;
  };
  for (const row of document.querySelectorAll<HTMLElement>(".b23-tier")) {
    const tier = row.dataset.tier as Tier;
    const section = row.closest<HTMLElement>("[data-section]")!.dataset.section!;
    const track = row.querySelector<HTMLElement>(".b23-track")!;
    truth(`${section}/${tier} row fits without sideways scrolling`, track.scrollWidth <= track.clientWidth + 1, `scroll width ${track.scrollWidth} > ${track.clientWidth}`);
    for (const sample of row.querySelectorAll<HTMLElement>(".b23-sample:not([data-kind='reference'])")) {
      const proposed = sample.dataset.variant === "proposed";
      const label = `${section}/${tier}/${sample.dataset.caption}`;
      const probe = sample.querySelector(".b23-probe")!;
      const nov28 = sample.dataset.construction === "nov28";
      truth(label, probe.classList.contains("b23-proposed") === proposed && probe.classList.contains("b23-nov28") === nov28, "scope does not match the variant");
      const kind = sample.dataset.kind;
      if (kind === "card-title") {
        const title = sample.querySelector("[data-title-part]")!;
        const content = sample.querySelector("[data-content-part]")!;
        const header = title.matches(".bf-card-header");
        near(`${label} title → content`, blockGap(title, content), proposed || header ? expect.group[tier] : expect.item[tier]);
        if (!header) continue;
        const headerRule = getComputedStyle(title).getPropertyValue("--bf-overlay-stroke-layer");
        const after = getComputedStyle(content, "::after");
        const offset = /0px ([\d.]+)px 0px 0px inset/.exec(after.boxShadow);
        const contentRule = after.content !== "none" && after.position === "absolute" && offset !== null && parseFloat(offset[1]) > 0;
        if (proposed) {
          truth(`${label} header rule removed`, headerRule.includes("transparent"), `header still paints ${headerRule.trim()}`);
          truth(`${label} rule on content block start`, contentRule, `content ::after is ${after.content} / ${after.boxShadow}`);
          near(`${label} content tight to its rule`, parseFloat(getComputedStyle(content).paddingBlockStart) + parseFloat(getComputedStyle(content.firstElementChild!).marginBlockStart), 0);
        } else {
          truth(`${label} current header rule`, !headerRule.includes("transparent") && headerRule.trim() !== "", "header rule missing");
          truth(`${label} current content has no rule`, after.content === "none", `content ::after is ${after.content}`);
        }
      } else if (kind === "choice-stack" || kind === "option-stack" || kind === "card-stack") {
        const owner = sample.querySelector<HTMLElement>("[data-gap-owner]")!;
        const [a, b] = owner.children;
        let expected: number;
        if (kind === "choice-stack") expected = expect.item[tier];
        else if (!proposed) expected = kind === "card-stack" ? expect.group[tier] : expect.current.optionGap[tier];
        else if (kind === "option-stack") expected = expect.item[tier];
        else {
          expected = expect.gutter[expect.pageViewport][tier];
          near(`${label} box → box equals the live grid gutter`, blockGap(a, b), resolve(probe, "--bf-grid-gap-block"));
        }
        near(`${label} box → box`, blockGap(a, b), expected);
      } else if (kind === "large-pair") {
        const [first, second] = sample.querySelector("[data-gap-owner]")!.children;
        truth(`${label} two Tiered Lists`, first.matches(".bf-tiered-list") && second.matches(".bf-tiered-list"), "the pair is not two Tiered Lists");
        near(`${label} block → block`, blockGap(first, second), proposed ? expect.section[tier] : expect.group[tier]);
      } else if (kind === "large-block") {
        const [header, items, cta] = sample.querySelector("[data-gap-owner]")!.children;
        near(`${label} header → items`, blockGap(header, items), expect.group[tier]);
        near(`${label} items → footer`, blockGap(items, cta), expect.group[tier]);
      } else if (kind === "grid") {
        const viewport = sample.dataset.viewport as Viewport;
        const doc = sample.querySelector("iframe")!.contentDocument!;
        const view = doc.defaultView!;
        truth(`${label} frame viewport`, view.innerWidth === (viewport === "large" ? 1100 : 720), `frame viewport ${view.innerWidth}`);
        const grid = doc.querySelector('[data-gap-owner="card-grid"]')!;
        const cards = grid.children;
        const style = view.getComputedStyle(grid);
        const column = inlineGap(cards[0], cards[1]);
        const rowGap = blockGap(cards[0], cards[2]);
        truth(`${label} two rows of two`, Math.abs(cards[0].getBoundingClientRect().top - cards[1].getBoundingClientRect().top) < 0.5 && cards[2].getBoundingClientRect().top > cards[0].getBoundingClientRect().bottom - 0.5, "cards do not form a 2×2 grid");
        if (proposed) {
          const gutter = expect.gutter[viewport][tier];
          near(`${label} column gutter`, column, gutter);
          near(`${label} row gutter`, rowGap, gutter);
          near(`${label} column equals live grid column gap`, column, parseFloat(style.columnGap));
          near(`${label} row equals live grid row gap`, rowGap, parseFloat(style.rowGap));
        } else {
          near(`${label} column gutter`, column, expect.current.gutter[viewport][tier]);
          near(`${label} row gap`, rowGap, 0);
        }
      } else if (kind === "overlay") {
        const owner = sample.querySelector("[data-overlay]")!;
        const style = getComputedStyle(owner);
        const parts = [...owner.children];
        const inset = expect.overlay[tier];
        near(`${label} frame block start`, parseFloat(style.paddingBlockStart), 0);
        near(`${label} frame block end`, parseFloat(style.paddingBlockEnd), 0);
        // Shipped dividers: Modal header (block end), Modal and SidePanel
        // footers (block start). The SidePanel header has none.
        const dividerEnd = (part: Element) => part.matches(".bf-modal-header");
        const dividerStart = (part: Element) => part.matches(".bf-modal-footer, .bf-panel-footer");
        parts.forEach((part, index) => {
          const partStyle = getComputedStyle(part);
          const previous = parts[index - 1];
          near(`${label} ${part.className} block end`, parseFloat(partStyle.paddingBlockEnd), inset);
          if (proposed) {
            // The previous section's block-end inset is the gap; only the
            // first section keeps a block-start inset at the frame edge.
            near(`${label} ${part.className} block start`, parseFloat(partStyle.paddingBlockStart), index === 0 ? inset : 0);
          } else {
            // November 28: a seam without a divider gets one inset.
            const undividedSeam = Boolean(previous) && !dividerEnd(previous) && !dividerStart(part);
            near(`${label} ${part.className} block start`, parseFloat(partStyle.paddingBlockStart), undividedSeam ? 0 : inset);
          }
          if (index > 0) near(`${label} ${previous.className} → ${part.className}`, blockGap(previous, part), 0);
        });
        if (owner.matches(".bf-modal-dialog")) {
          const [header, body] = parts;
          const headerRule = getComputedStyle(header).getPropertyValue("--bf-overlay-stroke-layer");
          const after = getComputedStyle(body, "::after");
          const offset = /0px ([\d.]+)px 0px 0px inset/.exec(after.boxShadow);
          if (proposed) {
            truth(`${label} header divider removed`, headerRule.includes("transparent"), `header still paints ${headerRule.trim()}`);
            truth(`${label} divider on body block start`, after.content !== "none" && after.position === "absolute" && offset !== null && parseFloat(offset[1]) > 0, `body ::after is ${after.content} / ${after.boxShadow}`);
            near(`${label} body text tight to its divider`, parseFloat(getComputedStyle(body).paddingBlockStart) + parseFloat(getComputedStyle(body.firstElementChild!).marginBlockStart), 0);
          } else {
            truth(`${label} November 28 header divider`, !headerRule.includes("transparent") && headerRule.trim() !== "", "header divider missing");
            truth(`${label} November 28 body has no divider`, after.content === "none", `body ::after is ${after.content}`);
          }
        }
      }
    }
  }
  return { checks, failures };
}

type Mutation =
  | { name: string; selector: string; frameInner?: string; property: string; value: string; expect: string[] }
  | { name: string; css: string; expect: string[] };

// Every proposed expectation has at least one mutation that must fail it.
function mutations(): Mutation[] {
  const row = (section: string, tier: Tier) => `[data-section="${section}"] .b23-tier[data-tier="${tier}"]`;
  const proposedProbes = (section: string, tier: Tier) => `${row(section, tier)} .b23-sample[data-variant="proposed"] .b23-proposed`;
  const list: Mutation[] = [];
  for (const tier of tiers) {
    list.push(
      { name: `card title group gap ${tier}`, selector: row("card-title", tier), property: "--bf-section-space-shallow", value: "0.375rem", expect: [`card-title/${tier}/Proposed.*title → content`] },
      { name: `large block group gap ${tier}`, selector: row("large-block", tier), property: "--bf-section-space-shallow", value: "0.375rem", expect: [`large-block/${tier}/Proposed.*header → items`, `large-block/${tier}/Proposed.*items → footer`] },
      { name: `small-box item gap ${tier}`, selector: row("box-gaps", tier), property: "--bf-field-gap", value: "0.375rem", expect: [`box-gaps/${tier}/Proposed · boxed Choice Rows.*box → box`, `box-gaps/${tier}/Proposed · Option Cards · small-box.*box → box`] },
      { name: `card stack gutter ${tier}`, selector: proposedProbes("box-gaps", tier), property: "--bf-grid-gap-block", value: "0.375rem", expect: [`box-gaps/${tier}/Proposed · Card stack.*box → box:`] },
      { name: `section gap between large blocks ${tier}`, selector: row("large-pair", tier), property: "--bf-section-space", value: "0.375rem", expect: [`large-pair/${tier}/Proposed.*block → block`] },
      { name: `overlay inset ${tier}`, selector: proposedProbes("overlays", tier), property: "--b23-overlay-block-inset", value: "0.375rem", expect: [`overlays/${tier}/Proposed · Modal.*bf-modal-header block start`, `overlays/${tier}/Proposed · SidePanel.*block end`] },
      { name: `section start inset after the gap ${tier}`, selector: `${row("overlays", tier)} .b23-sample[data-variant="proposed"] :is(.bf-modal-footer, .bf-panel-content)`, property: "padding-block-start", value: "0.375rem", expect: [`overlays/${tier}/Proposed · Modal.*bf-modal-footer block start`, `overlays/${tier}/Proposed · SidePanel.*bf-panel-content block start`] },
      { name: `row scrolls sideways ${tier}`, selector: `${row("card-title", tier)} .b23-sample[data-variant="proposed"]`, property: "min-inline-size", value: "100rem", expect: [`card-title/${tier} row fits without sideways scrolling`] }
    );
    for (const viewport of ["large", "small"] as const) {
      const frame = `${row(`grid-${viewport}`, tier)} .b23-sample[data-variant="proposed"] iframe`;
      list.push(
        { name: `grid column ${viewport} ${tier}`, selector: frame, frameInner: ".b23-proposed", property: "--bf-grid-gap-inline", value: "0.375rem", expect: [`grid-${viewport}/${tier}/Proposed.*column gutter`] },
        { name: `grid row ${viewport} ${tier}`, selector: frame, frameInner: ".b23-proposed", property: "--bf-grid-gap-block", value: "0.375rem", expect: [`grid-${viewport}/${tier}/Proposed.*row gutter`] }
      );
    }
  }
  const allTiers = (pattern: string) => tiers.map(tier => pattern.replace("TIER", tier));
  list.push(
    { name: "rule left on the header", css: ".b23-proposed .bf-card-header { --bf-overlay-stroke-layer: inset 0 -1px 0 red !important; }", expect: allTiers("card-title/TIER/Proposed.*header rule removed") },
    { name: "no rule on the content", css: ".b23-proposed .bf-card-header + .bf-card-content::after { content: none !important; }", expect: allTiers("card-title/TIER/Proposed.*rule on content block start") },
    { name: "content not tight to its rule", css: ".b23-proposed .bf-card-header + .bf-card-content { padding-block-start: 0.25rem !important; }", expect: allTiers("card-title/TIER/Proposed.*content tight to its rule") },
    { name: "divider left on the Modal header", css: ".b23-proposed .bf-modal-header { --bf-overlay-stroke-layer: inset 0 -1px 0 red !important; }", expect: allTiers("overlays/TIER/Proposed · Modal.*header divider removed") },
    { name: "no divider on the Modal body", css: ".b23-proposed .bf-modal-header + .bf-modal-body::after { content: none !important; }", expect: allTiers("overlays/TIER/Proposed · Modal.*divider on body block start") },
    { name: "Modal body not tight to its divider", css: ".b23-proposed .bf-modal-header + .bf-modal-body { padding-block-start: 0.25rem !important; }", expect: allTiers("overlays/TIER/Proposed · Modal.*body text tight to its divider") }
  );
  return list;
}

type BandSnapshot = { checked: boolean; hidden: boolean; bands: number; visibleBands: number; guides: number; boxes: string[] };

// Runs in the page. Every box except the band and guide layer, including the
// boxes inside the card-grid frames, rounded to 0.01px.
function snapshotBands(): BandSnapshot {
  const input = document.querySelector<HTMLInputElement>("[data-bucket-band-switch]");
  const round = (value: number) => Math.round(value * 100) / 100;
  const boxes: string[] = [];
  const collect = (root: Document, prefix: string) => {
    root.querySelectorAll("body *").forEach((element, index) => {
      if (element.closest(".bucket-guide-layer")) return;
      const box = element.getBoundingClientRect();
      boxes.push(`${prefix}${index} ${element.tagName.toLowerCase()}.${[...element.classList].join(".")}: ${round(box.left)},${round(box.top)} ${round(box.width)}×${round(box.height)}`);
    });
  };
  collect(document, "");
  document.querySelectorAll<HTMLIFrameElement>(".b23-frame").forEach((frame, index) => collect(frame.contentDocument!, `frame ${index} › `));
  const visible = (selector: string) => [...document.querySelectorAll(selector)].filter(element => element.getClientRects().length > 0).length;
  return {
    checked: Boolean(input?.checked && input.closest(".bf-switch")?.querySelector(".bf-switch-slider")),
    hidden: document.documentElement.classList.contains("bucket-bands-hidden"),
    bands: document.querySelectorAll(".b23-band").length,
    visibleBands: visible(".b23-band"),
    guides: visible(".bucket-guide-mark"),
    boxes
  };
}

async function checkBandSwitch(page: import("playwright").Page): Promise<{ checks: number; failures: string[] }> {
  const failures: string[] = [];
  let checks = 0;
  const truth = (label: string, condition: boolean, detail: string) => {
    checks++;
    if (!condition) failures.push(`${label}: ${detail}`);
  };
  const sameBoxes = (label: string, a: BandSnapshot, b: BandSnapshot) => {
    truth(`${label} box count`, a.boxes.length === b.boxes.length, `${a.boxes.length} → ${b.boxes.length}`);
    const moved = a.boxes.flatMap((box, index) => box === b.boxes[index] ? [] : [`${box} → ${b.boxes[index] ?? "missing"}`]);
    checks += a.boxes.length;
    if (moved.length) failures.push(`${label} box changed: ${moved.length} boxes, first ${moved.slice(0, 3).join(" | ")}`);
  };
  // A person clicks the Switch label; its slider covers the native input.
  const toggle = page.locator(".bf-switch:has([data-bucket-band-switch])");
  const on = await page.evaluate(snapshotBands);
  truth("band switch is a checked native BF Switch on load", on.checked && !on.hidden, `checked ${on.checked}, hidden ${on.hidden}`);
  truth("bands paint with the switch on", on.bands > 0 && on.visibleBands === on.bands, `${on.visibleBands} of ${on.bands} visible`);
  await toggle.click();
  const off = await page.evaluate(snapshotBands);
  truth("bands hidden with the switch off", !off.checked && off.hidden && off.bands === on.bands && off.visibleBands === 0, `${off.visibleBands} of ${off.bands} still visible`);
  truth("guides stay with the switch off", off.guides === on.guides && on.guides > 0, `${on.guides} → ${off.guides} visible guide marks`);
  sameBoxes("switch off", on, off);
  await toggle.click();
  const back = await page.evaluate(snapshotBands);
  truth("bands return with the switch on", back.checked && !back.hidden && back.visibleBands === on.bands, `${back.visibleBands} of ${on.bands} visible`);
  sameBoxes("switch back on", on, back);
  return { checks, failures };
}

// Each mutation must make the switch check fail on the named expectation.
const bandSwitchMutations = [
  { name: "geometry moves with the switch", css: ".bucket-bands-hidden .b23-sample { margin-block-start: 1px; }", expect: "switch off box changed" },
  { name: "the switch does not hide the bands", css: ".bucket-bands-hidden .b23-band { display: block !important; }", expect: "bands hidden with the switch off" }
];

export async function verifySurfaceInsetsBoxGaps(origin: string): Promise<void> {
  const css = await fs.readFile(path.resolve("demo/spec/buckets/23-surface-insets-box-gaps.css"), "utf8");
  const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)].map(match => match[1].trim()).filter(selector => !selector.startsWith("@"));
  assert(selectors.length > 0 && selectors.every(selector => selector.replace(/\([^()]*\)/g, "()").split(",").every(part => part.includes(".b23-proposed") || part.includes(".b23-nov28"))),
    `Every bucket 23 rule must be scoped to .b23-proposed or .b23-nov28: ${selectors.join(" | ")}.`);

  const browser = await openBrowser();
  let checks = 0;
  let mutated = 0;
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 1100 } });
    await context.addInitScript("globalThis.__name = value => value;");
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    await page.goto(`${origin}${pagePath}`);
    await page.waitForSelector('html[data-b23-ready="true"]');
    await waitForFonts(page);

    const run = () => page.evaluate(checkPage, surfaceInsetExpectations);
    const clean = await run();
    assert(clean.failures.length === 0, `Bucket 23 specimens differ from the brief or from main:\n${clean.failures.join("\n")}`);
    checks = clean.checks;

    for (const mutation of mutations()) {
      const apply = (on: boolean) => page.evaluate(({ mutation, on }) => {
        if ("css" in mutation) {
          if (on) document.head.insertAdjacentHTML("beforeend", `<style data-b23-mutation>${mutation.css}</style>`);
          else document.querySelector("style[data-b23-mutation]")?.remove();
          return 1;
        }
        const hosts = [...document.querySelectorAll<HTMLElement>(mutation.selector)];
        const targets = mutation.frameInner
          ? hosts.map(host => (host as HTMLIFrameElement).contentDocument!.querySelector<HTMLElement>(mutation.frameInner!)!)
          : hosts;
        for (const target of targets) {
          if (on) target.style.setProperty(mutation.property, mutation.value);
          else target.style.removeProperty(mutation.property);
        }
        return targets.length;
      }, { mutation, on });
      const count = await apply(true);
      assert(count > 0, `Mutation "${mutation.name}" found no target.`);
      const result = await run();
      await apply(false);
      const missing = mutation.expect.filter(pattern => !result.failures.some(failure => new RegExp(pattern).test(failure)));
      assert(missing.length === 0, `Mutation "${mutation.name}" did not fail ${missing.join(", ")}: ${result.failures.join(" | ") || "no failures"}.`);
      const restored = await run();
      assert(restored.failures.length === 0, `Restoring "${mutation.name}" did not return to green: ${restored.failures.join(" | ")}.`);
      mutated++;
    }
    const bands = await checkBandSwitch(page);
    assert(bands.failures.length === 0, `Bucket 23 band switch:\n${bands.failures.join("\n")}`);
    checks += bands.checks;
    for (const mutation of bandSwitchMutations) {
      await page.evaluate(css => document.head.insertAdjacentHTML("beforeend", `<style data-b23-mutation>${css}</style>`), mutation.css);
      const result = await checkBandSwitch(page);
      await page.evaluate(() => document.querySelector("style[data-b23-mutation]")?.remove());
      assert(result.failures.some(failure => failure.startsWith(mutation.expect)), `Mutation "${mutation.name}" did not fail "${mutation.expect}": ${result.failures.join(" | ") || "no failures"}.`);
      const restored = await checkBandSwitch(page);
      assert(restored.failures.length === 0, `Restoring "${mutation.name}" did not return to green: ${restored.failures.join(" | ")}.`);
      mutated++;
    }
    assert(errors.length === 0, `Expected no browser errors: ${errors.join(" | ")}.`);
    console.log(`Surface insets and box gaps passed: ${checks} specimen checks across four tiers (current equals main or the November 28 overlays, proposed equals the November 29 decisions, no row scrolls at 1280px, the band switch hides only the bands and moves no box), ${mutated} in-memory mutations each failed every matching check and restored green.`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server, origin } = await createStaticServer(path.resolve("."));
  try {
    await verifySurfaceInsetsBoxGaps(origin);
  } finally {
    await closeServer(server);
  }
}
