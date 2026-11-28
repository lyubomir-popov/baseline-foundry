import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { closeServer, createStaticServer, waitForFonts } from "../component-demo-shared.ts";
import { assert, openBrowser } from "./browser-helpers.ts";

type Tier = "editorial" | "documentation" | "app" | "os";
type Viewport = "large" | "small";
type Expectations = {
  group: Record<Tier, number>;
  gutter: Record<Viewport, Record<Tier, number>>;
  overlay: Record<Tier, number>;
  current: {
    itemGap: Record<Tier, number>;
    optionGap: Record<Tier, number>;
    overlayFrame: Record<Tier, number>;
    gutter: Record<Viewport, Record<Tier, number>>;
  };
};

const tiers: Tier[] = ["editorial", "documentation", "app", "os"];
const pagePath = "/demo/spec/buckets/23-surface-insets-box-gaps.html";

// Brief 23 values (px at a 16px root). OS: the tier group gap, the live page
// grid gutter and, flagged on the page, the App overlay inset.
export const surfaceInsetExpectations: Expectations = {
  group: { editorial: 24, documentation: 20, app: 20, os: 24 },
  gutter: {
    large: { editorial: 32, documentation: 32, app: 24, os: 32 },
    small: { editorial: 24, documentation: 24, app: 24, os: 24 }
  },
  overlay: { editorial: 24, documentation: 16, app: 16, os: 16 },
  // Shipped main values the current specimens must keep.
  current: {
    itemGap: { editorial: 8, documentation: 4, app: 4, os: 4 },
    optionGap: { editorial: 16, documentation: 12, app: 12, os: 8 },
    overlayFrame: { editorial: 16, documentation: 12, app: 12, os: 8 },
    gutter: {
      large: { editorial: 32, documentation: 32, app: 24, os: 32 },
      small: { editorial: 24, documentation: 24, app: 24, os: 24 }
    }
  }
};

// Runs in the page. Measures every specimen from the DOM and returns the
// first mismatch, or the number of checked relationships.
function checkPage(expect: Expectations): { checks: number; failures: string[] } {
  const failures: string[] = [];
  let checks = 0;
  const near = (label: string, actual: number, expected: number) => {
    checks++;
    if (!Number.isFinite(actual) || Math.abs(actual - expected) > 0.05) failures.push(`${label}: expected ${expected}, received ${Math.round(actual * 1000) / 1000}`);
  };
  const blockGap = (a: Element, b: Element) => {
    const view = a.ownerDocument.defaultView!;
    return b.getBoundingClientRect().top - a.getBoundingClientRect().bottom
      - parseFloat(view.getComputedStyle(a).marginBlockEnd) - parseFloat(view.getComputedStyle(b).marginBlockStart);
  };
  const inlineGap = (a: Element, b: Element) => b.getBoundingClientRect().left - a.getBoundingClientRect().right;
  for (const row of document.querySelectorAll<HTMLElement>(".b23-tier")) {
    const tier = row.dataset.tier as Tier;
    const section = row.closest<HTMLElement>("[data-section]")!.dataset.section!;
    for (const sample of row.querySelectorAll<HTMLElement>(".b23-sample:not([data-kind='reference'])")) {
      const proposed = sample.dataset.variant === "proposed";
      const label = `${section}/${tier}/${sample.dataset.caption}`;
      const inProposal = sample.querySelector(".b23-proposed") !== null;
      checks++;
      if (inProposal !== proposed) failures.push(`${label}: proposal scope ${inProposal}`);
      const kind = sample.dataset.kind;
      if (kind === "card-title") {
        const title = sample.querySelector("[data-title-part]")!;
        const content = sample.querySelector("[data-content-part]")!;
        const inner = title.parentElement!.matches(".bf-card-inner");
        near(`${label} title → content`, blockGap(title, content), proposed || !inner ? expect.group[tier] : expect.current.itemGap[tier]);
      } else if (kind === "option-stack" || kind === "choice-stack" || kind === "card-stack") {
        const [a, b] = sample.querySelector("[data-gap-owner]")!.children;
        const current = kind === "card-stack" ? expect.group[tier] : kind === "choice-stack" ? expect.current.itemGap[tier] : expect.current.optionGap[tier];
        near(`${label} box → box`, blockGap(a, b), proposed ? expect.group[tier] : current);
      } else if (kind === "grid") {
        const viewport = sample.dataset.viewport as Viewport;
        const frame = sample.querySelector("iframe")!;
        const doc = frame.contentDocument!;
        const width = doc.defaultView!.innerWidth;
        checks++;
        if (width !== (viewport === "large" ? 1100 : 720)) failures.push(`${label}: frame viewport ${width}`);
        const grid = doc.querySelector('[data-gap-owner="card-grid"]')!;
        const options = doc.querySelector('[data-gap-owner="option-row"]')!;
        const live = parseFloat(doc.defaultView!.getComputedStyle(grid).columnGap);
        const gutter = proposed ? expect.gutter[viewport][tier] : expect.current.gutter[viewport][tier];
        near(`${label} live grid gutter`, live, gutter);
        near(`${label} card → card`, inlineGap(grid.children[0], grid.children[1]), gutter);
        const option = inlineGap(options.children[0], options.children[1]);
        if (proposed) near(`${label} option → option equals live grid gutter`, option, live);
        near(`${label} option → option`, option, proposed ? gutter : expect.current.optionGap[tier]);
      } else if (kind === "overlay") {
        const owner = sample.querySelector("[data-overlay]")!;
        const style = getComputedStyle(owner);
        const parts = [...owner.children];
        const frame = proposed ? 0 : expect.current.overlayFrame[tier];
        near(`${label} frame block start`, parseFloat(style.paddingBlockStart), frame);
        near(`${label} frame block end`, parseFloat(style.paddingBlockEnd), frame);
        // Shipped dividers: Modal header (block end), Modal and SidePanel
        // footers (block start). The SidePanel header has none.
        const dividerEnd = (part: Element) => part.matches(".bf-modal-header");
        const dividerStart = (part: Element) => part.matches(".bf-modal-footer, .bf-panel-footer");
        parts.forEach((part, index) => {
          const partStyle = getComputedStyle(part);
          const previous = parts[index - 1];
          // A seam without a divider gets one inset: the later part drops its start.
          const undividedSeam = previous && !dividerEnd(previous) && !dividerStart(part);
          const inset = proposed ? expect.overlay[tier] : 0;
          near(`${label} ${part.className} block start`, parseFloat(partStyle.paddingBlockStart), undividedSeam ? 0 : inset);
          near(`${label} ${part.className} block end`, parseFloat(partStyle.paddingBlockEnd), inset);
          if (proposed && undividedSeam) {
            near(`${label} undivided seam ${previous.className} → ${part.className} insets`, parseFloat(getComputedStyle(previous).paddingBlockEnd) + parseFloat(partStyle.paddingBlockStart), expect.overlay[tier]);
          }
        });
        for (let index = 1; index < parts.length; index++) {
          near(`${label} ${parts[index - 1].className} → ${parts[index].className}`, blockGap(parts[index - 1], parts[index]), proposed ? 0 : expect.group[tier]);
        }
      }
    }
  }
  return { checks, failures };
}

export async function verifySurfaceInsetsBoxGaps(origin: string): Promise<void> {
  const css = await fs.readFile(path.resolve("demo/spec/buckets/23-surface-insets-box-gaps.css"), "utf8");
  const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)].map(match => match[1].trim());
  assert(selectors.length > 0 && selectors.every(selector => selector.replace(/\([^()]*\)/g, "()").split(",").every(part => part.includes(".b23-proposed"))),
    `Every bucket 23 proposal rule must be scoped to .b23-proposed: ${selectors.join(" | ")}.`);

  const browser = await openBrowser();
  let checks = 0;
  let mutations = 0;
  try {
    const context = await browser.newContext({ viewport: { width: 1600, height: 1100 } });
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

    // Each in-memory change must break exactly the matching proposed checks.
    type Mutation = { name: string; selector: string; property: string; frame: boolean; expect: RegExp };
    const mutationsToRun: Mutation[] = [
      ...tiers.map(tier => ({ name: `group gap ${tier}`, selector: `[data-section="stacked-boxes"] .b23-tier[data-tier="${tier}"]`, property: "--bf-section-space-shallow", frame: false, expect: new RegExp(`stacked-boxes/${tier}/Proposed`) })),
      ...tiers.map(tier => ({ name: `card title group gap ${tier}`, selector: `[data-section="card-title"] .b23-tier[data-tier="${tier}"]`, property: "--bf-section-space-shallow", frame: false, expect: new RegExp(`card-title/${tier}/Proposed`) })),
      ...(["large", "small"] as const).flatMap(viewport => tiers.map(tier => ({ name: `gutter ${viewport} ${tier}`, selector: `[data-section="grid-${viewport}"] .b23-tier[data-tier="${tier}"] .b23-sample[data-variant="proposed"] iframe`, property: "--bf-grid-gap-inline", frame: true, expect: new RegExp(`grid-${viewport}/${tier}/Proposed.*option → option`) }))),
      ...tiers.map(tier => ({ name: `overlay inset ${tier}`, selector: `[data-section="overlays"] .b23-tier[data-tier="${tier}"] .b23-sample[data-variant="proposed"] .b23-proposed`, property: "--b23-overlay-block-inset", frame: false, expect: new RegExp(`overlays/${tier}/Proposed`) })),
      ...tiers.map(tier => ({ name: `undivided seam ${tier}`, selector: `[data-section="overlays"] .b23-tier[data-tier="${tier}"] .b23-sample[data-variant="proposed"] .bf-panel-content`, property: "padding-block-start", frame: false, expect: new RegExp(`overlays/${tier}/Proposed · SidePanel.*undivided seam`) }))
    ];
    for (const mutation of mutationsToRun) {
      await page.evaluate(({ selector, property, frame }) => {
        const host = document.querySelector<HTMLElement>(selector)!;
        const target = frame ? (host as HTMLIFrameElement).contentDocument!.body : host;
        target.style.setProperty(property, "0.375rem");
      }, mutation);
      const mutated = await run();
      await page.evaluate(({ selector, property, frame }) => {
        const host = document.querySelector<HTMLElement>(selector)!;
        const target = frame ? (host as HTMLIFrameElement).contentDocument!.body : host;
        target.style.removeProperty(property);
      }, mutation);
      assert(mutated.failures.length > 0 && mutated.failures.some(failure => mutation.expect.test(failure)),
        `Mutation "${mutation.name}" did not fail its matching check: ${mutated.failures.join(" | ") || "no failures"}.`);
      const restored = await run();
      assert(restored.failures.length === 0, `Restoring "${mutation.name}" did not return to green: ${restored.failures.join(" | ")}.`);
      mutations++;
    }
    assert(errors.length === 0, `Expected no browser errors: ${errors.join(" | ")}.`);
    console.log(`Surface insets and box gaps passed: ${checks} specimen checks across four tiers (current equals main, proposed equals brief 23), ${mutations} in-memory mutations failed their matching check and restored green.`);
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
