import path from "node:path";
import { pathToFileURL } from "node:url";
import { closeServer, createStaticServer, waitForFonts } from "../component-demo-shared.ts";
import { assert, openBrowser } from "./browser-helpers.ts";

const tiers = ["editorial", "documentation", "app", "os"] as const;
const kinds = ["panel-header", "panel-controls", "modal-header", "panel-footer", "modal-footer", "card-inner", "brand", "wrapping"];
const changedKinds = kinds.slice(0, 3);

export async function verifySurfacePartGaps(origin: string): Promise<void> {
  const browser = await openBrowser();
  let configurations = 0;
  let owners = 0;
  let mutations = 0;
  let negatives = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    const open = async (tier: string, bundle: string, size: number, direction: string) => {
      await page.goto(`${origin}/demo/spec/buckets/17-surface-part-gaps.html?tier=${tier}&bundle=${bundle}&root=${size}&dir=${direction}`);
      await page.waitForSelector('html[data-part-ready="true"]');
      const href = `${origin}/dist/${bundle === "direct" ? `tiers/${tier}/` : ""}styles.css`;
      await page.waitForFunction(value => [...document.styleSheets].some(sheet => sheet.href === value), href);
      await waitForFonts(page);
    };
    for (const tier of tiers) {
      for (const bundle of ["direct", "shared"]) {
        for (const size of [14, 16, 20]) {
          for (const direction of ["ltr", "rtl"]) {
            for (const forced of [false, true]) {
              await page.emulateMedia({ forcedColors: forced ? "active" : "none" });
              await open(tier, bundle, size, direction);
              const label = `${tier}/${bundle}/${size}/${direction}/${forced ? "forced" : "normal"}`;
              const result = await page.evaluate(`(() => {
                const label = ${JSON.stringify(label)};
                const size = ${size};
                const kinds = ${JSON.stringify(kinds)};
                const changedKinds = ${JSON.stringify(changedKinds)};
                const rootNames = [${JSON.stringify(tier)}, ...${JSON.stringify(tiers)}];
                const roots = ['outer', ...${JSON.stringify(tiers)}.map(name => 'nested-' + name)];
                const near = (actual, expected, message) => {
                  if (!Number.isFinite(actual) || !Number.isFinite(expected) || Math.abs(actual - expected) > .07) throw new Error(label + ' ' + message + ': expected finite ' + expected + ', received ' + actual);
                };
                const collect = () => roots.flatMap((id, index) => {
                  const root = document.getElementById(id);
                  const samples = [...root.querySelector(':scope > .part-fixtures .part-row').children];
                  if (samples.length !== kinds.length) throw new Error(label + ' missing sample variants in ' + id);
                  return samples.map((sample, sampleIndex) => {
                    const kind = kinds[sampleIndex];
                    if (sample.dataset.part !== kind) throw new Error(label + ' unexpected owner order');
                    const owner = sample.querySelector(kind === 'brand' ? '.bf-panel-header' : kind === 'wrapping' ? '.bf-panel-controls' : '.bf-' + kind);
                    if (!owner) throw new Error(label + ' missing actual owner ' + kind);
                    const style = getComputedStyle(owner);
                    const children = [...owner.children];
                    if (children.length !== (kind === 'brand' ? 1 : kind === 'wrapping' ? 3 : 2)) throw new Error(label + ' unexpected child count ' + kind);
                    const boxes = children.map(child => child.getBoundingClientRect());
                    const childStyles = children.map(child => getComputedStyle(child));
                    const vertical = kind === 'card-inner' || kind === 'wrapping';
                    const physical = kind === 'brand' ? null : vertical
                      ? boxes[1].top - boxes[0].bottom - parseFloat(childStyles[0].marginBottom) - parseFloat(childStyles[1].marginTop)
                      : style.direction === 'rtl' ? boxes[0].left - boxes[1].right : boxes[1].left - boxes[0].right;
                    const frame = sample.querySelector('.bf-panel, .bf-modal-dialog, .bf-card');
                    const frameStyle = frame && getComputedStyle(frame);
                    const frameFacts = frameStyle && ['paddingBlockStart', 'paddingBlockEnd', 'paddingInlineStart', 'paddingInlineEnd', 'rowGap', 'columnGap', 'overflowX', 'overflowY', 'borderTopWidth', 'borderBottomWidth'].map(key => frameStyle[key]);
                    const childFacts = children.map((child, i) => ['fontSize', 'lineHeight', 'paddingBlockStart', 'paddingBlockEnd', 'paddingInlineStart', 'paddingInlineEnd', 'marginBlockEnd', 'borderTopWidth', 'borderBottomWidth'].map(key => childStyles[i][key]).concat(boxes[i].height));
                    return { id, tier: rootNames[index], kind, row: parseFloat(style.rowGap), column: parseFloat(style.columnGap), physical, vertical, childFacts, frameFacts };
                  });
                });
                const baseline = collect();
                const check = change => {
                  const current = collect();
                  if (current.length !== 40) throw new Error(label + ' expected 40 observed owners');
                  current.forEach((item, index) => {
                    let block = size * (item.tier === 'editorial' ? .5 : .25);
                    let inline = size * (item.tier === 'os' ? .25 : .5);
                    if (change && item.id === change.id && (!change.kind || item.kind === change.kind)) {
                      if (change.axis === 'block') block = change.value;
                      else inline = change.value;
                    }
                    const row = item.kind === 'brand' ? 0 : block;
                    const column = item.kind === 'brand' ? 0 : item.kind === 'card-inner' ? block : inline;
                    near(item.row, row, item.id + '/' + item.kind + ' row gap');
                    near(item.column, column, item.id + '/' + item.kind + ' column gap');
                    if (item.physical !== null) near(item.physical, item.vertical ? row : column, item.id + '/' + item.kind + ' physical gap excluding child margins');
                    if (JSON.stringify(item.frameFacts) !== JSON.stringify(baseline[index].frameFacts)) throw new Error(label + ' changed frame/group gap/padding/overflow/border ' + item.kind);
                    if (JSON.stringify(item.childFacts) !== JSON.stringify(baseline[index].childFacts)) throw new Error(label + ' changed metric child construction ' + item.kind);
                  });
                  return current.length;
                };
                const focusedBefore = document.activeElement;
                const forced = matchMedia('(forced-colors: active)').matches;
                if (forced !== ${forced}) throw new Error(label + ' incorrect forced-colors state');
                const observed = check();
                let scenarios = 0;
                const mutate = (target, property, value, change) => {
                  const original = target.getAttribute('style');
                  try { target.style.setProperty(property, value + 'px'); check(change); scenarios++; }
                  finally { if (original === null) target.removeAttribute('style'); else target.setAttribute('style', original); }
                  check();
                };
                for (const id of roots) {
                  const root = document.getElementById(id);
                  for (const [axis, value] of [['block', size * .625], ['inline', size * .8125]]) {
                    mutate(root, '--spacing-gap-item-' + axis, value, { id, axis, value });
                  }
                }
                const outerFixtures = document.querySelector('#outer > .part-fixtures');
                for (const [axis, property, value] of [['block', '--bf-field-gap', size * .625], ['inline', '--bf-element-gap-inline', size * .8125]]) {
                  mutate(outerFixtures, property, value, { id: 'outer', axis, value });
                }
                for (const kind of changedKinds) {
                  const owner = outerFixtures.querySelector('[data-part="' + kind + '"] .bf-' + kind);
                  for (const value of [0, size * .9375]) mutate(owner, '--bf-element-gap-inline', value, { id: 'outer', kind, axis: 'inline', value });
                }
                focusedBefore?.focus();
                return { observed, scenarios };
              })()`);
              configurations++;
              owners += result.observed;
              mutations += result.scenarios;
            }
          }
        }
      }
    }
    // Reverse each actual emitted relationship independently; every reversal
    // must produce its own named mismatch on the real bucket page.
    await page.emulateMedia({ forcedColors: "none" });
    const minimumGaps = () => page.locator("#outer > .part-fixtures .part-sample").evaluateAll((samples, names) => names.map(kind => {
      const sample = samples.find(item => item.getAttribute("data-part") === kind)!;
      const owner = sample.querySelector(`.bf-${kind}`)!;
      const boxes = [...owner.children].map(child => child.getBoundingClientRect());
      return { kind, computed: parseFloat(getComputedStyle(owner).columnGap), physical: boxes[1].left - boxes[0].right };
    }), changedKinds);
    for (const kind of changedKinds) {
      let replacements = 0;
      await page.route("**/dist/styles.css", async route => {
        const response = await route.fetch();
        const source = await response.text();
        const selector = `:where(.bf-theme) :where(.bf-${kind}) {`;
        // The modal has an earlier paint-owner rule with the same selector.
        // Reverse the geometry rule, leaving that paint declaration intact.
        const candidates = [...source.matchAll(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"))]
          .map(match => match.index!)
          .filter(start => source.slice(start, source.indexOf("}", start)).includes("column-gap: var(--bf-element-gap-inline);"));
        assert(candidates.length === 1, `Expected one emitted ${kind} geometry rule, found ${candidates.length}.`);
        const start = candidates[0];
        const end = source.indexOf("}", start);
        const rule = source.slice(start, end);
        assert(rule.includes("column-gap: var(--bf-element-gap-inline);") && rule.includes("row-gap: var(--bf-field-gap);"), `Missing independent axes in ${kind}.`);
        const old = rule.replace("column-gap: var(--bf-element-gap-inline);", "gap: var(--bf-field-gap);").replace("row-gap: var(--bf-field-gap);", "");
        replacements++;
        await route.fulfill({ response, body: source.slice(0, start) + old + source.slice(end) });
      });
      try {
        await open("documentation", "shared", 16, "ltr");
        const measurements = await minimumGaps();
        const mismatches = measurements.filter(item => !Number.isFinite(item.computed) || !Number.isFinite(item.physical) || Math.abs(item.computed - 8) > .07 || Math.abs(item.physical - 8) > .07);
        const reversed = measurements.find(item => item.kind === kind)!;
        assert(replacements === 1 && mismatches.length === 1 && mismatches[0].kind === kind && reversed.computed === 4 && Math.abs(reversed.physical - 4) < .07,
          `Expected only ${kind} to fail its computed/physical 8px oracle after one old-source reversal: ${JSON.stringify(measurements)}.`);
        negatives++;
      } finally {
        await page.unroute("**/dist/styles.css");
      }
      await open("documentation", "shared", 16, "ltr");
      assert((await minimumGaps()).every(item => Number.isFinite(item.computed) && Number.isFinite(item.physical) && Math.abs(item.computed - 8) < .07 && Math.abs(item.physical - 8) < .07), `Expected all three physical/computed minimum gaps restored after ${kind} negative.`);
    }
    await open("documentation", "shared", 16, "ltr");
    await page.locator("#part-open").click();
    assert(await page.locator("#part-dialog").evaluate(dialog => dialog.open && dialog.matches(":modal")), "Expected real native modal opening.");
    await page.locator("#part-close").click();
    assert(await page.locator("#part-dialog").evaluate(dialog => !dialog.open), "Expected modal close.");
    await page.locator("#part-open").click();
    await page.keyboard.press("Escape");
    assert(await page.locator("#part-dialog").evaluate(dialog => !dialog.open), "Expected native Escape closing.");
    assert(await page.locator("#part-open").evaluate(button => button === document.activeElement), "Expected focus return to modal opener.");
    assert(errors.length === 0, `Expected no browser errors: ${errors.join(" | ")}.`);
    console.log(`Surface part gaps passed: ${configurations} configurations, ${owners} primary owner observations (${owners - configurations * 5} physical gaps, ${configurations * 5} zero-gap brand owners), ${mutations} mutation scenarios, ${negatives} independent emitted-source negatives with physical/computed failures and green restoration; native modal open/close/Escape/focus return passed in Documentation/shared/16/LTR/normal.`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server, origin } = await createStaticServer(path.resolve("."));
  try {
    await verifySurfacePartGaps(origin);
  } finally {
    await closeServer(server);
  }
}
