import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { closeServer, createStaticServer, waitForFonts } from "../component-demo-shared.ts";
import { assert, openBrowser } from "./browser-helpers.ts";

const tiers = ["editorial", "documentation", "app", "os"] as const;
const channel = "--_bf-cell-control-block-current";
const order = "@layer bf.cell-context-defaults, bf.cell-context-providers;";

export async function verifyCellProviderContext(origin: string, baseCssDirectory?: string): Promise<void> {
  const sheets = new Map<string, { defaults: string; providers: string; base: string }>();
  let sourceComparisons = 0;
  for (const relative of ["styles.css", ...tiers.map(tier => `tiers/${tier}/styles.css`)]) {
    const css = await fs.readFile(path.resolve("dist", relative), "utf8");
    const ast = postcss.parse(css);
    // Keep this provider-isolation proof independent of the Search fit proof.
    ast.walkDecls("padding-block", declaration => {
      if (declaration.value === `var(${channel})`) declaration.remove();
    });
    const provider = ast.nodes.find(node => node.type === "atrule" && node.name === "layer" && node.params === "bf.cell-context-providers");
    assert(provider, `Missing emitted cell providers in ${relative}.`);
    const providers = provider.toString();
    const baseAst = ast.clone();
    baseAst.walkAtRules("layer", rule => { if (rule.params.startsWith("bf.cell-context-")) rule.remove(); });
    let base = baseAst.toString();
    if (baseCssDirectory) {
      const original = await fs.readFile(path.resolve(baseCssDirectory, relative), "utf8");
      const normalized = (text: string) => text.replace(/\s+/g, " ").trim();
      assert(normalized(original) === normalized(base), `Expected ${relative} to preserve merge-base CSS outside the new isolated layers.`);
      base = original;
      sourceComparisons++;
    }
    provider.remove();
    sheets.set(`/dist/${relative}`, { defaults: ast.toString(), providers, base });
  }

  const browser = await openBrowser();
  let configurations = 0;
  let observations = 0;
  let mutations = 0;
  let geometryComparisons = 0;
  let selectedOnlyComparisons = 0;
  let negatives = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1100 } });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    let mode: "base" | "candidate" | "negative" = "candidate";
    let providerText = "";
    await page.route(/\/dist\/(?:tiers\/[^/]+\/)?styles\.css$/, async route => {
      const sheet = sheets.get(new URL(route.request().url()).pathname);
      assert(sheet, `Unexpected production stylesheet ${route.request().url()}.`);
      await route.fulfill({ status: 200, contentType: "text/css", body: mode === "base" ? sheet.base : sheet.defaults });
    });
    const open = async (tier: string, bundle: string, size: number, direction: string, first: boolean) => {
      const relative = bundle === "direct" ? `/dist/tiers/${tier}/styles.css` : "/dist/styles.css";
      providerText = sheets.get(relative)!.providers;
      await page.goto(`${origin}/demo/spec/buckets/18-cell-provider-context.html?tier=${tier}&bundle=${bundle}&root=${size}&dir=${direction}`);
      await page.waitForSelector('html[data-cell-ready="true"]');
      await page.waitForFunction(href => [...document.styleSheets].some(sheet => sheet.href === href), origin + relative);
      if (mode !== "base") {
        const declaration = `${channel}: var(--bf-control-block-inset-dense);`;
        assert(providerText.split(declaration).length === 2, "Expected exactly one emitted cell selection declaration.");
        const text = order + "\n" + (mode === "negative" ? providerText.replace(declaration, "") : providerText);
        await page.evaluate(({ text, first }) => {
          const style = document.createElement("style");
          style.textContent = text;
          if (first) document.head.prepend(style); else document.head.append(style);
        }, { text, first });
      }
      await waitForFonts(page);
    };
    const geometry = () => page.evaluate(`(() => {
      const nodes = [...document.querySelectorAll('[data-geometry]')];
      if (nodes.length !== 25) throw new Error('Expected 25 real geometry reference nodes, found ' + nodes.length);
      const lengths = ['paddingBlockStart','paddingBlockEnd','paddingInlineStart','paddingInlineEnd','marginBlockStart','marginBlockEnd','borderTopWidth','borderBottomWidth','fontSize','lineHeight'];
      const boxes = nodes.map(node => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        const values = [box.x, box.y, box.width, box.height, ...lengths.map(key => parseFloat(style[key]))];
        if (!values.every(Number.isFinite)) throw new Error('Expected finite real component geometry for ' + node.tagName);
        return values;
      });
      const aliases = ['cell-outer','cell-inner','cell-same'].flatMap(id => [...document.getElementById(id).children].filter(node => node.matches('.cell-input,.cell-default,.cell-public,.cell-compact-block,.cell-compact-inline')).map(node => node.getBoundingClientRect().width));
      if (aliases.length !== 15 || !aliases.every(Number.isFinite)) throw new Error('Missing finite input/default/compact probes');
      return { boxes, aliases };
    })()`);
    const sameGeometry = (a: { boxes: number[][]; aliases: number[] }, b: typeof a, label: string) => {
      assert(a.boxes.length === b.boxes.length && a.aliases.length === b.aliases.length, label + " reference counts");
      const left = [...a.boxes.flat(), ...a.aliases];
      const right = [...b.boxes.flat(), ...b.aliases];
      assert(left.every((value, index) => Number.isFinite(value) && Number.isFinite(right[index]) && Math.abs(value - right[index]) < .07), `${label}: control/table or public/default/compact geometry changed.`);
    };
    for (const tier of tiers) for (const bundle of ["direct", "shared"]) for (const size of [14, 16, 20]) for (const direction of ["ltr", "rtl"]) for (const forced of [false, true]) for (const first of [false, true]) {
      const label = `${tier}/${bundle}/${size}/${direction}/${forced ? "forced" : "normal"}/${first ? "providers-first" : "defaults-first"}`;
      await page.emulateMedia({ forcedColors: forced ? "active" : "none" });
      mode = "base";
      await open(tier, bundle, size, direction, first);
      const baseGeometry = await geometry();
      mode = "candidate";
      await open(tier, bundle, size, direction, first);
      const candidateGeometry = await geometry();
      sameGeometry(baseGeometry, candidateGeometry, label + " base/candidate");
      geometryComparisons += candidateGeometry.boxes.length;
      const result = await page.evaluate(`(() => {
        const label = ${JSON.stringify(label)};
        const channel = ${JSON.stringify(channel)};
        const rootIds = ['cell-outer','cell-inner','cell-same'];
        const roots = rootIds.map(id => document.getElementById(id));
        const near = (actual, expected, message) => {
          if (!Number.isFinite(actual) || !Number.isFinite(expected) || Math.abs(actual - expected) > .07) throw new Error(label + ' ' + message + ': expected ' + expected + ', received ' + actual);
        };
        const pair = root => {
          const probe = selector => [...root.children].find(node => node.matches(selector)).getBoundingClientRect().width;
          return { dense: probe('.cell-input'), default: probe('.cell-default') };
        };
        const initial = roots.map(pair);
        const probes = [...document.querySelectorAll('[data-cell-probe]')];
        if (probes.length !== 25) throw new Error(label + ' expected 25 selected-context observations');
        const check = (overrides = {}, all) => {
          const [outer, inner, same] = roots.map(pair);
          const values = { 'outer-dense': outer.dense, 'outer-default': outer.default, 'inner-dense': inner.dense, 'inner-default': inner.default, 'same-dense': same.dense };
          for (const probe of probes) {
            const actual = probe.getBoundingClientRect().width;
            const expected = all === undefined ? values[overrides[probe.dataset.cellProbe] || probe.dataset.expectation] : all;
            near(actual, expected, probe.dataset.cellProbe + ' selected');
          }
          return probes.length;
        };
        if (matchMedia('(forced-colors: active)').matches !== ${forced}) throw new Error(label + ' forced-colors state');
        const count = check();
        let scenarios = 0;
        const styles = new Map();
        const preserveStyle = node => { if (!styles.has(node)) styles.set(node, node.getAttribute('style')); };
        const restoreStyle = node => { const value = styles.get(node); if (value === null) node.removeAttribute('style'); else node.setAttribute('style', value); };
        const moving = document.querySelector('[data-cell-probe="td-one"]');
        const parent = moving.parentNode;
        const next = moving.nextSibling;
        const dynamic = document.getElementById('cell-dynamic');
        const role = dynamic.getAttribute('role');
        const focused = document.activeElement;
        let failure;
        try {
          for (let index = 0; index < roots.length; index++) {
            const root = roots[index];
            preserveStyle(root);
            root.style.setProperty('--bf-control-block-inset-dense', '11px');
            near(pair(root).dense, 11, root.id + ' positive dense-input probe');
            near(pair(root).default, initial[index].default, root.id + ' unchanged default member');
            check(); scenarios++;
          }
          dynamic.removeAttribute('role'); check({ dynamic: 'outer-default' }); scenarios++;
          dynamic.setAttribute('role', 'columnheader'); check(); scenarios++;
          dynamic.setAttribute('role', role);
          document.getElementById('cell-outside').append(moving); check({ 'td-one': 'outer-default' }); scenarios++;
          document.getElementById('inner-cell').append(moving); check({ 'td-one': 'inner-dense' }); scenarios++;
        } catch (error) { failure = error; }
        finally {
          try {
            parent.insertBefore(moving, next); dynamic.setAttribute('role', role);
            for (const node of styles.keys()) restoreStyle(node);
            focused?.focus(); check();
          } catch (cleanup) { if (failure) console.warn('Secondary cell-context cleanup failure: ' + cleanup); else failure = cleanup; }
        }
        if (failure) throw failure;
        return { count, scenarios };
      })()`);
      observations += result.count;
      mutations += result.scenarios;
      // Mutate only the new channel: legacy inputs and every reference stay fixed.
      const originalStyles = await page.locator(".bf-theme, td, th, [role='cell'], [role='gridcell'], [role='rowheader'], [role='columnheader']").evaluateAll(nodes => nodes.map(node => node.getAttribute("style")));
      let mutationFailure: unknown;
      try {
        await page.locator(".bf-theme, td, th, [role='cell'], [role='gridcell'], [role='rowheader'], [role='columnheader']").evaluateAll((nodes, channel) => nodes.forEach(node => (node as HTMLElement).style.setProperty(channel, "13px", "important")), channel);
        const selected = await page.locator("[data-cell-probe]").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
        assert(selected.length === 25 && selected.every(value => Number.isFinite(value) && Math.abs(value - 13) < .07), label + " selected-only positive probes");
        sameGeometry(candidateGeometry, await geometry(), label + " selected-only mutation");
        selectedOnlyComparisons += candidateGeometry.boxes.length;
        mutations++;
      } catch (error) { mutationFailure = error; }
      finally {
        try {
          await page.locator(".bf-theme, td, th, [role='cell'], [role='gridcell'], [role='rowheader'], [role='columnheader']").evaluateAll((nodes, styles) => nodes.forEach((node, index) => { if (styles[index] === null) node.removeAttribute("style"); else node.setAttribute("style", styles[index]!); }), originalStyles);
          sameGeometry(candidateGeometry, await geometry(), label + " restored selection");
        } catch (cleanup) { if (mutationFailure) console.warn("Secondary selection cleanup failure:", cleanup); else mutationFailure = cleanup; }
      }
      if (mutationFailure) throw mutationFailure;
      configurations++;
    }
    await page.emulateMedia({ forcedColors: "none" });
    for (const first of [false, true]) {
      mode = "negative";
      await open("editorial", "shared", 16, "ltr", first);
      let rejection = "";
      try {
        await page.evaluate(() => {
          const root = document.getElementById("cell-outer")!;
          const original = root.getAttribute("style");
          try {
            root.style.setProperty("--bf-control-block-inset-dense", "11px");
            const input = root.querySelector(":scope > .cell-input")!.getBoundingClientRect().width;
            if (input !== 11) throw new Error("Dense input did not mutate positively");
            const actual = root.querySelector('[data-cell-probe="td-direct"]')!.getBoundingClientRect().width;
            if (actual !== 11) throw new Error(`td-direct selected: expected 11, received ${actual}`);
          } finally { if (original === null) root.removeAttribute("style"); else root.setAttribute("style", original); }
        });
      } catch (error) { rejection = String(error); }
      assert(rejection.includes("td-direct selected: expected 11, received 0"), `Expected independent removed-declaration failure for ${first ? "providers-first" : "defaults-first"}, received ${rejection}.`);
      negatives++;
    }
    mode = "candidate";
    await open("editorial", "shared", 16, "ltr", false);
    assert(errors.length === 0, `Expected no browser errors: ${errors.join(" | ")}.`);
    console.log(`Cell provider context passed: ${configurations} configurations; ${observations} primary selected observations; ${mutations} mutation scenarios; ${geometryComparisons} reference/candidate and ${selectedOnlyComparisons} selected-only geometry node comparisons; ${negatives} removed-declaration negatives; ${sourceComparisons} captured-base stylesheet comparisons (${baseCssDirectory ? "explicit captured base" : "selection-stripped reference"}).`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { server, origin } = await createStaticServer(path.resolve("."));
  const baseCssDirectory = process.argv.find(argument => argument.startsWith("--base-css-dir="))?.slice("--base-css-dir=".length);
  try { await verifyCellProviderContext(origin, baseCssDirectory); }
  finally { await closeServer(server); }
}
