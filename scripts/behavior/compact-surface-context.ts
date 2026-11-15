import path from "node:path";
import { pathToFileURL } from "node:url";
import { closeServer, createStaticServer, waitForFonts } from "../component-demo-shared.ts";
import { assert, openBrowser } from "./browser-helpers.ts";

const tiers = ["editorial", "documentation", "app", "os"] as const;
const blockRem = { editorial: 0, documentation: 0.25, app: 0.25, os: 0 };
const inlineRem = { editorial: 0.5, documentation: 0.5, app: 0.5, os: 0.25 };

function tooltipMarkup(id: string): string {
  return `<div class="sample">
    <div class="bf-tooltip is-detached">
      <button class="bf-button is-base" type="button">Detached help</button>
      <p class="bf-tooltip-message" aria-hidden="false"><span class="bf-tooltip-text">Compact surface with independently measured text compensation.</span></p>
    </div>
    <div class="bf-tooltip">
      <button class="bf-button is-base" type="button" id="trigger-${id}">Positioned help</button>
      <p class="bf-tooltip-message" aria-hidden="true"><span class="bf-tooltip-text">Compact surface with independently measured text compensation.</span></p>
    </div>
    <span class="dense-probe" aria-hidden="true"></span>
  </div>`;
}

export async function verifyCompactSurfaceContext(origin: string): Promise<void> {
  const browser = await openBrowser();
  let configurations = 0;
  let tooltipObservations = 0;
  let mutationScenarios = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
    const pageErrors: string[] = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    for (const tier of tiers) {
      for (const shared of [false, true]) {
        for (const fontSize of [14, 16, 20]) {
          for (const direction of ["ltr", "rtl"]) {
            for (const forced of [false, true]) {
              await page.emulateMedia({ forcedColors: forced ? "active" : "none" });
              const stylesheet = shared ? "dist/styles.css" : `dist/tiers/${tier}/styles.css`;
              const nested = tiers.map((inner, index) => `<section class="bf-theme bf-tier-${inner}" id="nested-${index}">${tooltipMarkup(`nested-${index}`)}</section>`).join("");
              await page.setContent(`<!doctype html><html dir="${direction}" style="font-size:${fontSize}px"><head>
                <link rel="stylesheet" href="${origin}/demo/demo-fonts.css">
                <link rel="stylesheet" href="${origin}/${stylesheet}">
                <style>body{margin:0}.sample{display:grid;gap:2rem;justify-items:start;padding:1rem}
                .dense-probe{display:block;width:var(--bf-control-block-inset-dense);height:0}</style>
                </head><body><section class="bf-theme ${shared ? `bf-tier-${tier}` : ""}" id="outer">
                ${tooltipMarkup("outer")}${nested}</section></body></html>`);
              await page.waitForFunction(href => [...document.styleSheets].some(sheet => sheet.href === href), `${origin}/${stylesheet}`);
              await waitForFonts(page);
              const expected = [tier, ...tiers].map((name, index) => ({
                id: index === 0 ? "outer" : `nested-${index - 1}`,
                block: blockRem[name] * fontSize,
                inline: inlineRem[name] * fontSize,
                dense: name === "os" ? 0 : fontSize * 0.25
              }));
              const label = `${tier}/${shared ? "shared" : "direct"}/${fontSize}/${direction}/${forced ? "forced" : "normal"}`;
              const result = await page.evaluate(`(() => {
                const expected = ${JSON.stringify(expected)};
                const label = ${JSON.stringify(label)};
                const near = (actual, target, message) => {
                  if (!Number.isFinite(actual) || !Number.isFinite(target) || Math.abs(actual - target) > 0.06) throw new Error(label + " " + message + ": expected finite " + target + ", received " + actual);
                };
                const roots = expected.map(item => ({ ...item, element: document.getElementById(item.id) }));
                let observations = 0;
                let mutations = 0;
                const check = (changed, property, value) => {
                  let checkedOwners = 0;
                  for (const root of roots) {
                    const block = root === changed && property === "--spacing-inset-surface-compact-block" ? value : root.block;
                    const inline = root === changed && property === "--spacing-inset-surface-compact-inline" ? value : root.inline;
                    const dense = root === changed && property === "--_spacing-inset-control-block-dense" ? value : root.dense;
                    const sample = root.element.firstElementChild;
                    near(sample.querySelector('.dense-probe').getBoundingClientRect().width, dense, root.id + " actual BF dense alias");
                    const owners = [...sample.querySelectorAll('.bf-tooltip')];
                    if (owners.length !== 2 || owners.filter(owner => owner.classList.contains('is-detached')).length !== 1 || owners.filter(owner => !owner.classList.contains('is-detached')).length !== 1) throw new Error(label + ' expected one detached and one positioned Tooltip in ' + root.id);
                    for (const owner of owners) {
                      const trigger = owner.querySelector('button');
                      trigger.focus();
                      const message = owner.querySelector('.bf-tooltip-message');
                      const text = message.querySelector('.bf-tooltip-text');
                      const style = getComputedStyle(message);
                      const textStyle = getComputedStyle(text);
                      const box = message.getBoundingClientRect();
                      const inner = text.getBoundingClientRect();
                      const marginEnd = parseFloat(textStyle.marginBlockEnd);
                      const nudge = parseFloat(textStyle.paddingBlockStart);
                      const textEndPadding = parseFloat(textStyle.paddingBlockEnd);
                      const positioned = !owner.classList.contains('is-detached');
                      for (const edge of ['paddingBlockStart', 'paddingBlockEnd']) near(parseFloat(style[edge]), block, root.id + ' computed ' + edge);
                      for (const edge of ['paddingInlineStart', 'paddingInlineEnd']) near(parseFloat(style[edge]), inline, root.id + ' computed ' + edge);
                      near(inner.left - box.left, inline, root.id + ' physical left inset');
                      near(box.right - inner.right, inline, root.id + ' physical right inset');
                      near(inner.top - box.top, block, root.id + ' physical block start');
                      near(box.bottom - inner.bottom - marginEnd, block, root.id + ' physical block end excluding text compensation');
                      if (style.visibility !== 'visible' || Number(style.opacity) !== 1 || box.width <= 0 || box.height <= 0) throw new Error(label + ' visible real Tooltip ' + root.id);
                      if (style.position !== (positioned ? 'absolute' : 'relative')) throw new Error(label + ' preserved Tooltip positioning ' + root.id);
                      const paint = getComputedStyle(message, '::after');
                      if (paint.position !== 'absolute' || paint.pointerEvents !== 'none' || style.borderTopWidth !== '0px') throw new Error(label + ' preserved paint-only Tooltip frame ' + root.id);
                      if (![nudge, marginEnd, textEndPadding].every(Number.isFinite) || nudge <= 0 || marginEnd < nudge || textEndPadding !== 0) throw new Error(label + ' separate finite metric text compensation ' + root.id);
                      near(box.height, inner.height + marginEnd + block * 2, root.id + ' outer containment');
                      checkedOwners++;
                    }
                  }
                  return checkedOwners;
                };
                const forced = matchMedia('(forced-colors: active)').matches;
                if (forced !== ${forced}) throw new Error(label + ' forced-colors media state');
                observations += check();
                for (const root of roots) {
                  for (const [property, value] of [
                    ['--_spacing-inset-control-block-dense', 11],
                    ['--spacing-inset-surface-compact-inline', 13],
                    ['--spacing-inset-surface-compact-block', 17]
                  ]) {
                    const original = root.element.getAttribute('style');
                    let failure;
                    try {
                      root.element.style.setProperty(property, value + 'px');
                      check(root, property, value);
                    } catch (error) {
                      failure = error;
                    } finally {
                      if (original === null) root.element.removeAttribute('style');
                      else root.element.setAttribute('style', original);
                    }
                    if (failure) throw failure;
                    if ((root.element.getAttribute('style') ?? '') !== (original ?? '')) throw new Error(label + ' equivalent temporary style restoration ' + root.id + ' ' + property);
                    check();
                    mutations++;
                  }
                }
                document.activeElement.blur();
                return { observations, mutations, forced };
              })()`);
              assert(result.forced === forced, `Expected confirmed media state: ${label}.`);
              configurations++;
              tooltipObservations += result.observations;
              mutationScenarios += result.mutations;
            }
          }
        }
      }
    }
    assert(pageErrors.length === 0, `Expected no page errors: ${JSON.stringify(pageErrors)}.`);
    await page.emulateMedia({ forcedColors: "none" });
    console.log(`Compact surface context passed: ${configurations} configurations, ${tooltipObservations} primary Tooltip observations, ${mutationScenarios} mutation scenarios across four tiers, direct/shared bundles, nested roots, root sizes, directions and normal/forced colors.`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server, origin } = await createStaticServer(path.resolve("."));
  try {
    await verifyCompactSurfaceContext(origin);
  } finally {
    await closeServer(server);
  }
}
