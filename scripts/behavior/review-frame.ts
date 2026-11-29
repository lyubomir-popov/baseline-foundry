import path from "node:path";
import { pathToFileURL } from "node:url";
import type { BrowserContext, Page } from "playwright";
import { closeServer, createStaticServer, waitForFonts } from "../component-demo-shared.ts";
import { assert, openBrowser } from "./browser-helpers.ts";

type Kind = "bands" | "guides";
type ReviewPage = { title: string; href: string; measurement: Kind[] };

// The temporary "Visual QA" side-navigation section, in order. Kept here
// independently of demo/page-catalog.js so catalog drift fails this check.
export const reviewSection = "Visual QA (temporary)";
export const reviewNote = "Review pages, removed before release.";
export const reviewPages: ReviewPage[] = [
  { title: "01 · Control block", href: "/demo/spec/buckets/01-control-block.html", measurement: ["guides"] },
  { title: "02 · Action inline", href: "/demo/spec/buckets/02-action-inline.html", measurement: ["guides"] },
  { title: "03 · Field inline", href: "/demo/spec/buckets/03-field-inline.html", measurement: ["guides"] },
  { title: "04 · Marks", href: "/demo/spec/buckets/04-marks.html", measurement: ["guides"] },
  { title: "05 · Gaps", href: "/demo/spec/buckets/05-gaps.html", measurement: ["guides"] },
  { title: "06 · Surfaces", href: "/demo/spec/buckets/06-surfaces.html", measurement: ["guides"] },
  { title: "07 · Keylines", href: "/demo/spec/buckets/07-keylines.html", measurement: ["guides"] },
  { title: "08 · Density", href: "/demo/spec/buckets/08-density.html", measurement: ["guides"] },
  { title: "17 · Surface part gaps", href: "/demo/spec/buckets/17-surface-part-gaps.html", measurement: [] },
  { title: "18 · Cell provider context", href: "/demo/spec/buckets/18-cell-provider-context.html", measurement: [] },
  { title: "23 · Surface insets and box gaps", href: "/demo/spec/buckets/23-surface-insets-box-gaps.html", measurement: ["bands", "guides"] },
  { title: "Container ownership of gaps", href: "/demo/spec/container-ownership.html", measurement: ["bands"] },
  { title: "Vertical spacing audit (Spec 028)", href: "/demo/spec/spacing-vertical.html", measurement: ["guides"] },
  { title: "Horizontal spacing audit", href: "/demo/spec/spacing-horizontal.html", measurement: ["guides"] },
  { title: "Round 5 · Selection marks, before and after", href: "/demo/review/round5-selection-marks.html", measurement: [] },
  { title: "Baseline engine · font smoke test", href: "/demo/components/engine-smoke.html", measurement: [] },
  { title: "Baseline engine · illustrated comparison", href: "/demo/components/engine-illustration.html", measurement: [] },
  { title: "Stress test · dense panel", href: "/demo/components/panel-pressure.html", measurement: [] },
  { title: "Stress test · narrow panel", href: "/demo/components/narrow-panel.html", measurement: [] },
  { title: "Stress test · editorial page", href: "/demo/components/editorial-pressure.html", measurement: [] },
  { title: "Stress test · control rows", href: "/demo/components/controls.html", measurement: [] },
  { title: "Stress test · surfaces and navigation", href: "/demo/components/surfaces-navigation.html", measurement: [] }
];

const labels: Record<Kind, string> = { bands: "Measurement bands", guides: "Measurement guides" };
const widths = [1280, 390];

type Snapshot = { boxes: string[]; document: string; bands: number; guides: number; checked: Record<Kind, boolean | null> };

// Runs in the page: every content box except measurement paint, in document
// coordinates and rounded to 0.01px, including boxes inside iframes.
function snapshot(): Snapshot {
  const round = (value: number) => Math.round(value * 100) / 100;
  const paint = ".pc-measurement-band, .pc-measurement-guide";
  const boxes: string[] = [];
  const collect = (root: Document, selector: string, prefix: string, dx: number, dy: number) => {
    let index = 0;
    for (const element of root.querySelectorAll(selector)) {
      if (element.closest(paint)) continue;
      const box = element.getBoundingClientRect();
      boxes.push(`${prefix}${index++} ${element.tagName.toLowerCase()}.${[...element.classList].join(".")}: ${round(box.left + dx)},${round(box.top + dy)} ${round(box.width)}×${round(box.height)}`);
    }
  };
  // The content wrapper itself, so a wrapper-only change shows.
  const wrapper = document.querySelector(".pc-content")!.getBoundingClientRect();
  boxes.push(`wrapper: ${round(wrapper.left + scrollX)},${round(wrapper.top + scrollY)} ${round(wrapper.width)}×${round(wrapper.height)}`);
  collect(document, ".pc-content *", "", scrollX, scrollY);
  document.querySelectorAll<HTMLIFrameElement>(".pc-content iframe").forEach((frame, index) => {
    if (frame.contentDocument) collect(frame.contentDocument, "body *", `frame ${index} › `, 0, 0);
  });
  const visible = (selector: string) => [...document.querySelectorAll(selector)].filter(element => element.getClientRects().length > 0).length;
  const pseudoGuides = [...document.querySelectorAll(".spacing-block-probe")].filter(probe => getComputedStyle(probe, "::before").display !== "none").length;
  const checked = (kind: string) => {
    const input = document.querySelector<HTMLInputElement>(`.pc-footer [data-page-chrome-${kind}-toggle]`);
    return input ? input.checked : null;
  };
  // Measurement paint can extend the scrollable document (bucket 06's guides
  // do at 390px), so this is compared only between states with equal paint.
  return { boxes, document: `${document.documentElement.scrollWidth}×${document.documentElement.scrollHeight}`, bands: visible(".pc-measurement-band"), guides: visible(".pc-measurement-guide") + pseudoGuides, checked: { bands: checked("bands"), guides: checked("guides") } };
}

const settle = (page: Page) => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function open(page: Page, origin: string, review: ReviewPage): Promise<void> {
  await page.goto(`${origin}${review.href}`, { waitUntil: "networkidle" });
  await page.waitForSelector("body > .pc-footer");
  await waitForFonts(page);
  for (const kind of review.measurement) {
    await page.waitForFunction(kind === "bands"
      ? "document.querySelectorAll('.pc-measurement-band').length > 0"
      : "document.querySelectorAll('.pc-measurement-guide, .spacing-block-probe').length > 0");
  }
  await settle(page);
  await page.waitForTimeout(150);
}

// Checks the frame on one page: chrome present, the temporary section lists
// every review page with this one current, and one native BF Switch per
// declared measurement kind, on by default.
async function checkFrame(page: Page, review: ReviewPage, width: number): Promise<string[]> {
  const label = `${review.title} @${width}`;
  const result = await page.evaluate(({ section }) => {
    const nav = document.querySelector(".pc-nav");
    const group = [...document.querySelectorAll(".pc-nav .bf-side-navigation-group")]
      .find(node => node.querySelector(".bf-side-navigation-heading")?.textContent?.trim() === section);
    const links = [...(group?.querySelectorAll<HTMLAnchorElement>(".bf-side-navigation-link") ?? [])].map(link => ({
      title: link.textContent!.trim(),
      href: new URL(link.href).pathname,
      current: link.getAttribute("aria-current") === "page"
    }));
    const switches = [...document.querySelectorAll(".pc-footer .bf-switch")].map(node => ({
      label: node.querySelector(".bf-switch-label")?.textContent?.trim() ?? "",
      native: node.matches("label") && Boolean(node.querySelector(":scope > input.bf-switch-input[type='checkbox'] + .bf-switch-slider + .bf-switch-label")),
      checked: node.querySelector<HTMLInputElement>("input")?.checked ?? false
    }));
    const main = document.querySelector("body > .pc-content > :not(script)");
    const groups = [...document.querySelectorAll<HTMLElement>(".pc-nav .bf-side-navigation-group")];
    const qaHrefs = new Set(links.map(item => item.href));
    return {
      frame: Boolean(nav && document.querySelector("body > .pc-header") && document.querySelector("body > .pc-footer") && main),
      links,
      first: groups[0] === group,
      note: group?.querySelector(":scope > .pc-nav-note")?.textContent?.trim() ?? "",
      tinted: Boolean(group) && getComputedStyle(group!).backgroundColor !== getComputedStyle(groups[1]).backgroundColor,
      leaked: groups.filter(other => other !== group).flatMap(other => [...other.querySelectorAll<HTMLAnchorElement>(".bf-side-navigation-link")])
        .map(link => new URL(link.href).pathname).filter(href => qaHrefs.has(href)),
      switches,
      sequence: [...document.querySelectorAll<HTMLAnchorElement>(".pc-sequence-link")].map(link => `${link.rel} ${new URL(link.href).pathname}`),
      // The frame must fit; specimen rows may overflow on their own (bucket
      // 06's tooltip row is deliberately overflow: visible).
      frameOverflow: Math.max(...[".pc-nav", ".pc-header", ".pc-footer"].map(selector => document.querySelector(selector)!.getBoundingClientRect().right)) - innerWidth
    };
  }, { section: reviewSection });
  const failures: string[] = [];
  if (!result.frame) failures.push(`${label}: page is not inside the frame`);
  const expected = reviewPages.map(item => `${item.title} → ${item.href}`);
  const actual = result.links.map(item => `${item.title} → ${item.href}`);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push(`${label}: side navigation lists ${actual.join(", ") || "nothing"}`);
  if (!result.first || result.note !== reviewNote || !result.tinted) failures.push(`${label}: the QA section is not first, noted and tinted (first ${result.first}, note "${result.note}", tinted ${result.tinted})`);
  if (result.leaked.length) failures.push(`${label}: end-result sections also list QA pages ${result.leaked.join(", ")}`);
  const current = result.links.filter(item => item.current).map(item => item.href);
  if (current.length !== 1 || current[0] !== review.href) failures.push(`${label}: current link is ${current.join(", ") || "missing"}`);
  if (result.sequence.length) failures.push(`${label}: a QA-only page has Previous/Next links (${result.sequence.join(", ")})`);
  if (result.frameOverflow > 1) failures.push(`${label}: the frame overflows the viewport by ${result.frameOverflow}px`);
  for (const kind of ["bands", "guides"] as Kind[]) {
    const found = result.switches.filter(item => item.label === labels[kind]);
    if (review.measurement.includes(kind)) {
      if (found.length !== 1 || !found[0].native) failures.push(`${label}: expected one native BF Switch "${labels[kind]}"`);
      else if (!found[0].checked) failures.push(`${label}: "${labels[kind]}" is not on by default`);
    } else if (found.length) {
      failures.push(`${label}: unexpected "${labels[kind]}" switch`);
    }
  }
  if (width < 600) {
    const toggle = page.locator(".pc-nav .bf-side-navigation-toggle:not(.is-in-drawer)");
    await toggle.click();
    const expanded = await toggle.getAttribute("aria-expanded");
    await settle(page);
    await page.waitForTimeout(100);
    // The current link must lie wholly inside the drawer's visible area.
    const revealed = await page.evaluate(() => {
      const drawer = document.querySelector(".pc-nav .bf-side-navigation-drawer")!.getBoundingClientRect();
      const link = document.querySelector(".pc-nav .bf-side-navigation-link[aria-current='page']")!.getBoundingClientRect();
      const top = Math.max(drawer.top, 0);
      const bottom = Math.min(drawer.bottom, innerHeight);
      return { inside: link.height > 0 && link.top >= top - 0.5 && link.bottom <= bottom + 0.5, link: [Math.round(link.top), Math.round(link.bottom)], drawer: [Math.round(top), Math.round(bottom)] };
    });
    if (expanded !== "true" || !revealed.inside) failures.push(`${label}: the Pages drawer does not reveal the current review page (expanded ${expanded}, link ${revealed.link.join("–")}, drawer ${revealed.drawer.join("–")})`);
    else await page.locator(".pc-nav .bf-side-navigation-toggle.is-in-drawer").click();
  }
  return failures;
}

// Switches one measurement kind off, after a reload (persisted) and on again.
// Only that kind's paint may disappear; no content box may move.
async function checkToggle(page: Page, origin: string, review: ReviewPage, kind: Kind): Promise<{ checks: number; failures: string[] }> {
  const label = `${review.title} ${labels[kind]}`;
  const other: Kind = kind === "bands" ? "guides" : "bands";
  const failures: string[] = [];
  let checks = 0;
  const truth = (name: string, condition: boolean, detail: string) => {
    checks++;
    if (!condition) failures.push(`${label} ${name}: ${detail}`);
  };
  const same = (name: string, a: Snapshot, b: Snapshot) => {
    checks += a.boxes.length + 1;
    if (a.boxes.length !== b.boxes.length) failures.push(`${label} ${name} box changed: ${a.boxes.length} → ${b.boxes.length} boxes`);
    const moved = a.boxes.flatMap((box, index) => box === b.boxes[index] ? [] : [`${box} → ${b.boxes[index] ?? "missing"}`]);
    if (moved.length) failures.push(`${label} ${name} box changed: ${moved.length} boxes, first ${moved.slice(0, 2).join(" | ")}`);
  };
  const flip = async () => {
    await page.locator(`.pc-footer label.bf-switch:has([data-page-chrome-${kind}-toggle])`).click();
    await settle(page);
  };
  const on = await page.evaluate(snapshot);
  truth("on by default", on.checked[kind] === true && on[kind] > 0, `checked ${on.checked[kind]}, ${on[kind]} visible`);
  await flip();
  const off = await page.evaluate(snapshot);
  truth("hidden when off", off.checked[kind] === false && off[kind] === 0, `checked ${off.checked[kind]}, ${off[kind]} still visible`);
  truth(`leaves ${other}`, off[other] === on[other], `${on[other]} → ${off[other]} visible`);
  same("off", on, off);
  await open(page, origin, review);
  const reloaded = await page.evaluate(snapshot);
  truth("persists off", reloaded.checked[kind] === false && reloaded[kind] === 0, `checked ${reloaded.checked[kind]}, ${reloaded[kind]} visible after reload`);
  truth(`persisted off leaves ${other}`, reloaded[other] === on[other], `${on[other]} → ${reloaded[other]} visible after reload`);
  same("persisted off", on, reloaded);
  truth("persisted off keeps the document size", reloaded.document === off.document, `${off.document} → ${reloaded.document} after reload`);
  await flip();
  const back = await page.evaluate(snapshot);
  truth("returns when on", back.checked[kind] === true && back[kind] === on[kind], `${back[kind]} of ${on[kind]} visible`);
  same("back on", on, back);
  truth("back on keeps the document size", back.document === on.document, `${on.document} → ${back.document}`);
  return { checks, failures };
}

// Previous/Next walks the end-result site only, in its rendered navigation
// order. Every permanent page is checked.
async function checkPermanentChain(page: Page, origin: string): Promise<string[]> {
  const ready = async (href: string) => {
    await page.goto(`${origin}${href}`, { waitUntil: "networkidle" });
    await page.waitForSelector("body > .pc-header");
  };
  await ready("/demo/components/button.html");
  const order = await page.evaluate(() => [...new Set([...document.querySelectorAll<HTMLAnchorElement>(".pc-nav .bf-side-navigation-group:not([data-page-chrome-temporary]) .bf-side-navigation-link")].map(link => link.pathname))]);
  const failures: string[] = [];
  for (let index = 0; index < order.length; index++) {
    await ready(order[index]);
    const actual = await page.evaluate(() => ({
      previous: document.querySelector<HTMLAnchorElement>("a.pc-sequence-link.is-previous")?.pathname ?? null,
      next: document.querySelector<HTMLAnchorElement>("a.pc-sequence-link.is-next")?.pathname ?? null
    }));
    const expected = { previous: order[index - 1] ?? null, next: order[index + 1] ?? null };
    if (actual.previous !== expected.previous || actual.next !== expected.next) {
      failures.push(`permanent Previous/Next at ${order[index]}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }
  return failures;
}

// Serves demo/page-chrome.js with one source edit, for negatives.
async function editChrome(context: BrowserContext, from: string, to: string): Promise<void> {
  await context.route("**/demo/page-chrome.js", async route => {
    const response = await route.fetch();
    const body = await response.text();
    assert(body.includes(from), `Negative source edit no longer matches page-chrome.js: ${from}`);
    await route.fulfill({ response, body: body.replace(from, to) });
  });
}

export async function verifyReviewFrame(origin: string): Promise<void> {
  const browser = await openBrowser();
  let loads = 0;
  let checks = 0;
  let mutated = 0;
  try {
    for (const width of widths) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      await context.addInitScript("globalThis.__name = value => value;");
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(`${page.url()}: ${error.message}`));
      page.on("console", message => { if (message.type() === "error") errors.push(`${page.url()}: ${message.text()}`); });
      for (const review of reviewPages) {
        await open(page, origin, review);
        const failures = await checkFrame(page, review, width);
        assert(failures.length === 0, `Review frame:\n${failures.join("\n")}`);
        loads++;
        for (const kind of review.measurement) {
          await open(page, origin, review);
          const result = await checkToggle(page, origin, review, kind);
          assert(result.failures.length === 0, `Review frame toggles:\n${result.failures.join("\n")}`);
          checks += result.checks;
        }
      }
      assert(errors.length === 0, `Expected no browser errors in the review frame: ${errors.join(" | ")}.`);
      await context.close();
    }

    const chainContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      const chain = await checkPermanentChain(await chainContext.newPage(), origin);
      assert(chain.length === 0, `Review frame Previous/Next:\n${chain.join("\n")}`);
    } finally {
      await chainContext.close();
    }

    // Each mutation, in its own fresh context, must fail the toggle check on
    // the named expectation; the same page then passes again without it.
    const toggleRun = async (review: ReviewPage, kind: Kind, css?: string, source?: [string, string]) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await context.addInitScript("globalThis.__name = value => value;");
      try {
        if (source) await editChrome(context, ...source);
        if (css) {
          await context.addInitScript(text => {
            document.addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", `<style data-review-mutation>${text}</style>`));
          }, css);
        }
        const page = await context.newPage();
        await open(page, origin, review);
        return await checkToggle(page, origin, review, kind);
      } finally {
        await context.close();
      }
    };
    for (const kind of ["bands", "guides"] as Kind[]) {
      const review = reviewPages.find(item => item.href.includes(kind === "bands" ? "container-ownership" : "02-action-inline"))!;
      const mutations = [
        { css: `.pc-hide-measurement-${kind} .pc-content { padding-block-start: 1px; }`, expect: "off box changed" },
        { css: `.pc-hide-measurement-${kind} .pc-measurement-${kind === "bands" ? "band" : "guide"} { display: block !important; }`, expect: "hidden when off" }
      ];
      for (const mutation of mutations) {
        const result = await toggleRun(review, kind, mutation.css);
        assert(result.failures.some(failure => failure.includes(mutation.expect)), `Mutation "${mutation.css}" did not fail "${mutation.expect}": ${result.failures.join(" | ") || "no failures"}.`);
        const restored = await toggleRun(review, kind);
        assert(restored.failures.length === 0, `Without "${mutation.css}" the toggle check is not green: ${restored.failures.join(" | ")}.`);
        mutated++;
      }
    }

    // Codex round 1 negatives: geometry that moves only after a persisted-off
    // reload, and QA pages joining the Previous/Next chain.
    const ownership = reviewPages.find(item => item.href.includes("container-ownership"))!;
    const persisted = await toggleRun(ownership, "bands", undefined, [
      "  sync();\n  return toggle;\n}",
      "  if (!toggle.checked && kind === \"bands\") document.head.insertAdjacentHTML(\"beforeend\", \"<style>.pc-hide-measurement-bands .pc-content { padding-block-start: 1px; }</style>\");\n  sync();\n  return toggle;\n}"
    ]);
    assert(persisted.failures.some(failure => failure.includes("persisted off box changed")), `The persisted-off geometry negative did not fail: ${persisted.failures.join(" | ") || "no failures"}.`);
    mutated++;
    const wrapper = await toggleRun(ownership, "bands", undefined, [
      "  sync();\n  return toggle;\n}",
      "  if (!toggle.checked && kind === \"bands\") document.head.insertAdjacentHTML(\"beforeend\", \"<style>.pc-hide-measurement-bands .pc-content { padding-block-end: 1px; }</style>\");\n  sync();\n  return toggle;\n}"
    ]);
    assert(wrapper.failures.some(failure => failure.includes("persisted off")), `The persisted-off wrapper negative did not fail: ${wrapper.failures.join(" | ") || "no failures"}.`);
    mutated++;
    const buttonContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      await buttonContext.addInitScript("globalThis.__name = value => value;");
      await editChrome(buttonContext, "next: pages[index + 1] ?? null", "next: pages[index + (currentPath.endsWith(\"/components/button.html\") ? 2 : 1)] ?? null");
      const chain = await checkPermanentChain(await buttonContext.newPage(), origin);
      assert(chain.some(failure => failure.includes("permanent Previous/Next at /demo/components/button.html")), `The Button-only Next negative did not fail: ${chain.join(" | ") || "no failures"}.`);
      mutated++;
    } finally {
      await buttonContext.close();
    }
    const sequenceContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      await sequenceContext.addInitScript("globalThis.__name = value => value;");
      await editChrome(sequenceContext, "orderedCatalogSections().filter(section => !section.temporary)", "orderedCatalogSections()");
      const page = await sequenceContext.newPage();
      await open(page, origin, ownership);
      const frame = await checkFrame(page, ownership, 1280);
      const chain = await checkPermanentChain(page, origin);
      assert(frame.some(failure => failure.includes("Previous/Next")) && chain.some(failure => failure.includes("permanent Previous/Next")), `The Previous/Next negative did not fail both checks: ${[...frame, ...chain].join(" | ") || "no failures"}.`);
      mutated++;
    } finally {
      await sequenceContext.close();
    }
    const drawerContext = await browser.newContext({ viewport: { width: 390, height: 900 } });
    try {
      await drawerContext.addInitScript("globalThis.__name = value => value;");
      await editChrome(drawerContext, "() => revealCurrentInDrawer(nav)", "() => {}");
      const page = await drawerContext.newPage();
      const narrow = reviewPages.find(item => item.href.includes("narrow-panel"))!;
      await open(page, origin, narrow);
      const frame = await checkFrame(page, narrow, 390);
      assert(frame.some(failure => failure.includes("does not reveal")), `The drawer-reveal negative did not fail: ${frame.join(" | ") || "no failures"}.`);
      mutated++;
    } finally {
      await drawerContext.close();
    }
  } finally {
    await browser.close();
  }
  console.log(`Review frame passed: ${reviewPages.length} review pages in the frame at ${widths.join(" and ")}px (${loads} loads, side navigation, native measurement Switches, mobile Pages drawer), ${checks} toggle checks at both widths with no content box moved in-session or after a persisted-off reload, Previous/Next on every end-result page and none on QA pages, ${mutated} mutations failed and restored green.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server, origin } = await createStaticServer(path.resolve("."));
  try {
    await verifyReviewFrame(origin);
  } finally {
    await closeServer(server);
  }
}
