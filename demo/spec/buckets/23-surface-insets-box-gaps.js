import { initReviewFrame } from "../../review-frame.js";
import { installBaselineMarker, renderGuides } from "./bucket-guides.js";

// Frame first: moving an iframe later would reload it.
initReviewFrame();

const tiers = [["editorial", "Site"], ["documentation", "Docs"], ["app", "App"], ["os", "OS"]];
const viewports = [["large", "Large viewport", 1100], ["small", "Small viewport", 720]];
const body = "Edited two hours ago by the brand team.";
const px = value => `${Math.round(value * 100) / 100}px`;

const reference = `<div class="bf-stack b23-reference" data-owner><p class="bf-body" data-target>A plain paragraph sets the reference baseline for this row.</p><div><button class="bf-button" type="button">Action</button></div></div>`;
const cardWithHeader = (title, span = "") => `<article class="bf-card b23-card${span}" data-box><header class="bf-card-header" data-title-part><h3 class="bf-h4">${title}</h3></header><div class="bf-card-content" data-content-part><p class="bf-body">${body}</p></div></article>`;
const cardWithInner = title => `<article class="bf-card b23-card" data-box><div class="bf-card-inner"><p class="bf-h4" data-title-part>${title}</p><p class="bf-body" data-content-part>${body}</p></div></article>`;
const optionCard = (label, meta, active = false) => `<button class="bf-option-card${active ? " is-active" : ""}" type="button" data-box><span class="bf-option-card-label">${label}</span><span class="bf-option-card-meta">${meta}</span></button>`;
const optionCards = optionCard("Landscape", "1280 × 720", true) + optionCard("Portrait", "1080 × 1920");
const choiceRow = (name, meta, checked = false) => `<label class="bf-choice-row"><input type="radio" name="__GROUP__"${checked ? " checked" : ""} /><span class="bf-choice-row-name">${name}</span><span class="bf-choice-row-meta">${meta}</span></label>`;
const choiceRows = choiceRow("Square", "1080 × 1080", true) + choiceRow("Story", "1080 × 1920");
const modal = `<div class="bf-modal-dialog b23-modal" data-overlay="modal" data-owner><header class="bf-modal-header"><h2 class="bf-modal-title">Export image</h2><button class="bf-modal-close" type="button">Close</button></header><div class="bf-modal-body"><p class="bf-body">Choose a format and a destination for the exported image.</p></div><footer class="bf-modal-footer"><button class="bf-button is-base" type="button">Cancel</button><button class="bf-button" type="button">Export</button></footer></div>`;
const panel = `<section class="bf-panel b23-panel" data-overlay="panel" data-owner aria-label="Quick settings"><header class="bf-panel-header"><h2 class="bf-panel-title">Quick settings</h2><button class="bf-panel-toggle" type="button">Close</button></header><div class="bf-panel-content"><p class="bf-body">Keep this surface close to its related workspace controls.</p></div><footer class="bf-panel-footer"><button class="bf-button is-base" type="button">Cancel</button><button class="bf-button" type="button">Apply</button></footer></section>`;

const tieredList = `<section class="bf-tiered-list b23-tiered" data-gap-owner aria-label="Partner programme"><header class="bf-tiered-list-header"><hr><div class="bf-tiered-list-header-title"><h2>Partner programme</h2></div><div class="bf-tiered-list-header-description"><p>Resell, train and grow with one programme for every partner tier.</p></div></header><ol class="bf-tiered-list-items"><li class="bf-tiered-list-item"><hr><div class="bf-tiered-list-item-title"><h5>Sales enablement</h5></div><div class="bf-tiered-list-item-description"><p>Train field and presales teams with shared collateral.</p></div></li><li class="bf-tiered-list-item"><hr><div class="bf-tiered-list-item-title"><h5>Partner portal</h5></div><div class="bf-tiered-list-item-description"><p>Pricing, incentives and deal registration in one place.</p></div></li></ol><aside class="bf-tiered-list-cta" aria-label="Call to action"><hr><div class="bf-tiered-list-cta-block bf-stack is-dense"><h3>Ready to start?</h3><p>Talk to us about the right tier.</p><a href="#b23-page" class="bf-button">Contact partnerships</a></div></aside></section>`;
const optionStack = `<div class="bf-option-grid b23-stack" data-gap-owner>${optionCards}</div>`;
const cardStack = `<div class="bf-stack b23-stack" data-gap-owner>${cardWithHeader("Atlas")}${cardWithHeader("Summit")}</div>`;
const listPair = section => `<div class="bf-stack${section ? " is-section" : ""} b23-pair" data-gap-owner>${tieredList}${tieredList.replaceAll("Partner programme", "Support programme")}</div>`;

// Each specimen: [kind, caption, markup, scope]. Scope is false for shipped
// BF, "proposed" for the proposal and "nov28" for the November 28 overlays.
const sections = [
  {
    id: "card-title",
    title: "Card title → content, and the rule between them",
    note: "Proposed: one root line height between the Card's title and its content (Site 24px, Docs and App 20px, OS 24px). A rule between two elements comes after the gap and belongs to the following element: the Card header's bottom rule moves to the top of the Card content, tight to its text, so the text hangs from it. Heading baseline compensation adds to the visible distance.",
    specimens: [
      ["card-title", "Current · Card header and content: rule at the header's bottom, before the gap", cardWithHeader("Atlas"), false],
      ["card-title", "Current · Card with title and content in one inner block (no rule)", cardWithInner("Atlas"), false],
      ["card-title", "Proposed · gap, then the rule on top of the content", cardWithHeader("Atlas"), "proposed"]
    ]
  },
  {
    id: "box-gaps",
    title: "Box gaps by surface area",
    note: "Proposed: box-to-box gaps scale with the boxes' surface area, by bucket. Small boxes (boxed Choice Rows, Option Cards and Rich Choices) are one baseline unit apart: 8px Site, 4px Docs, App and OS. Boxed Choice Rows already are, so current and proposed match. Cards are one grid gutter apart; gutters here follow this window's width, and OS uses 16px at Large and X-Large, applied on this page only.",
    specimens: [
      ["choice-stack", "Current · boxed Choice Rows", `<div class="bf-choice-list b23-stack" data-gap-owner>${choiceRows}</div>`, false],
      ["choice-stack", "Proposed · boxed Choice Rows · small-box bucket (matches current)", `<div class="bf-choice-list b23-stack" data-gap-owner>${choiceRows}</div>`, "proposed"],
      ["option-stack", "Current · Option Card stack", optionStack, false],
      ["option-stack", "Proposed · Option Cards · small-box bucket", optionStack, "proposed"],
      ["card-stack", "Current · Card stack", cardStack, false],
      ["card-stack", "Proposed · Card stack · one grid gutter", cardStack, "proposed"]
    ]
  },
  ...viewports.map(([viewport, label, width]) => ({
    id: `grid-${viewport}`,
    title: `Card grid, both axes · ${label} (${width}px frame)`,
    note: viewport === "large"
      ? "Proposed: Cards in a grid are one grid gutter apart on both axes, so columns and rows are equally spaced. Today the rows touch. At Large the gutter is 32px on Site and Docs, 24px on App and, on this page only, 16px on OS. Each frame is a real viewport, and both gaps are read from its page grid. In the site frame a 1100px viewport is wider than the content column, so these rows scroll sideways; the frames stay at 1:1 so the gutters keep their true size."
      : "At Small the grid gutter is 24px in every tier.",
    flag: viewport === "large" ? "BF's own OS grid default stays 32px at Large; the proposed OS frame applies 16px locally." : null,
    specimens: [
      ["grid", "Current · Cards in the page grid", viewport, false],
      ["grid", "Proposed · one grid gutter on both axes", viewport, "proposed"]
    ]
  })),
  {
    id: "large-block",
    title: "Inside a large block",
    note: "Proposed: inside a large self-contained block, the header, items and call to action keep the group gap (Site 24px, Docs and App 20px, OS 24px). Tiered List already does this, so current and proposed match. Its rules already sit on top of the element they introduce.",
    specimens: [
      ["large-block", "Current · Tiered List header, items and call to action", tieredList, false],
      ["large-block", "Proposed · group gap (matches current)", tieredList, "proposed"]
    ]
  },
  {
    id: "large-pair",
    title: "Between two large blocks",
    note: "Proposed: between two large blocks (two Tiered Lists, and any full fixed-width sections or patterns) the gap is the section gap: 72px on Site, 40px on Docs and App, and BF's OS section gap of 48px, three OS body lines. Current shows what a plain stack gives today, the group gap.",
    specimens: [
      ["large-pair", "Current · two Tiered Lists in a plain stack (group gap)", listPair(false), false],
      ["large-pair", "Proposed · section gap between them", listPair(true), "proposed"]
    ]
  },
  {
    id: "overlays",
    title: "Overlay block inset and dividers",
    note: "Proposed: Modal and SidePanel sections inset 24px on Site, 16px on Docs and App and 8px on OS. A section's block-end inset is the gap; the divider belongs to the following section, which has no block-start inset, so its text hangs from the rule. The Modal header's divider moves to the top of the body. Current is the November 28 construction, with each divided section padding both edges. Inline gutters are unchanged; both overlays are rendered open in place.",
    specimens: [
      ["overlay", "Current · Modal · November 28 construction", modal, "nov28"],
      ["overlay", "Proposed · Modal · divider on the following section", modal, "proposed"],
      ["overlay", "Current · SidePanel · November 28 construction", panel, "nov28"],
      ["overlay", "Proposed · SidePanel · divider on the following section", panel, "proposed"]
    ]
  }
];
function frameDocument(tier, proposed) {
  const base = document.baseURI;
  const cards = ["Atlas", "Summit", "Harbour", "Meridian"].map(title => cardWithHeader(title, " bf-span-4")).join("");
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><base href="${base}"><link rel="stylesheet" href="../../demo-fonts.css"><link rel="stylesheet" href="../../../dist/styles.css"><link rel="stylesheet" href="./23-surface-insets-box-gaps.css"><style>body{margin:0}.b23-card{inline-size:auto}</style></head><body class="bf-theme bf-tier-${tier}"><main class="bf-page"><div class="${proposed ? "b23-proposed" : ""}"><div class="bf-grid" data-gap-owner="card-grid">${cards}</div></div></main></body></html>`;
}
const root = document.querySelector("#b23-sections");
const frames = [];
let radioGroups = 0;
for (const section of sections) {
  const element = document.createElement("section");
  element.className = "b23-section";
  element.dataset.section = section.id;
  element.innerHTML = `<h2 class="bf-h4">${section.title}</h2><p class="bf-body">${section.note}</p>${section.flag ? `<p class="bf-body b23-flag">${section.flag}</p>` : ""}`;
  for (const [tier, tierLabel] of tiers) {
    const row = document.createElement("div");
    row.className = `bf-theme bf-tier-${tier} b23-tier`;
    row.dataset.tier = tier;
    row.innerHTML = `<span class="b23-tier-name">${tierLabel}</span><div class="b23-track"><div class="bucket-guide-layer" aria-hidden="true"></div></div>`;
    const track = row.querySelector(".b23-track");
    const all = [["reference", "Reference · paragraph and Button", reference, false], ...section.specimens];
    // Current and proposed specimens of one member wrap together as a unit.
    let group = null;
    let groupKey = "";
    for (const [kind, caption, markup, scope] of all) {
      const key = kind === "overlay" ? (markup === modal ? "modal" : "panel") : kind;
      if (key !== groupKey) {
        group = document.createElement("div");
        group.className = "b23-group";
        track.append(group);
        groupKey = key;
      }
      const proposed = scope === "proposed";
      const scopeClass = scope ? ` b23-${scope}` : "";
      const sample = document.createElement("article");
      sample.className = "b23-sample bucket-sample";
      sample.dataset.kind = kind;
      sample.dataset.variant = kind === "reference" ? "reference" : proposed ? "proposed" : "current";
      if (scope === "nov28") sample.dataset.construction = "nov28";
      sample.dataset.caption = caption;
      if (kind === "grid") {
        const width = viewports.find(([name]) => name === markup)[2];
        sample.dataset.viewport = markup;
        sample.innerHTML = `<div class="b23-probe bucket-probe${scopeClass}"><iframe class="b23-frame" title="${tierLabel} ${caption}" width="${width}" height="200" loading="eager"></iframe></div>`;
        const frame = sample.querySelector("iframe");
        frame.srcdoc = frameDocument(tier, proposed);
        frames.push(new Promise(resolve => frame.addEventListener("load", resolve, { once: true })));
      } else {
        sample.innerHTML = `<div class="b23-probe bucket-probe${scopeClass}">${markup.replaceAll("__GROUP__", `b23-choice-${++radioGroups}`)}</div>`;
      }
      sample.insertAdjacentHTML("beforeend", `<span class="b23-caption${proposed ? " is-proposed" : ""}">${caption}</span><pre hidden aria-label="Computed evidence"></pre>`);
      group.append(sample);
    }
    element.append(row);
  }
  root.append(element);
}

const blockGap = (a, b) => {
  const first = a.getBoundingClientRect();
  const second = b.getBoundingClientRect();
  return second.top - first.bottom - (parseFloat(getComputedStyle(a).marginBlockEnd) || 0) - (parseFloat(getComputedStyle(b).marginBlockStart) || 0);
};
const inlineGap = (a, b) => {
  const first = a.getBoundingClientRect();
  const second = b.getBoundingClientRect();
  return getComputedStyle(a).direction === "rtl" ? first.left - second.right : second.left - first.right;
};

function measure(sample) {
  const kind = sample.dataset.kind;
  if (kind === "card-title") {
    const title = sample.querySelector("[data-title-part]");
    const content = sample.querySelector("[data-content-part]");
    const rule = getComputedStyle(content, "::after");
    return {
      titleToContent: blockGap(title, content),
      ownerRowGap: parseFloat(getComputedStyle(title.parentElement).rowGap),
      headerRule: getComputedStyle(title).getPropertyValue("--bf-overlay-stroke-layer").trim(),
      contentRule: rule.content === "none" ? "none" : rule.boxShadow,
      contentBlockStart: parseFloat(getComputedStyle(content).paddingBlockStart)
    };
  }
  if (kind === "large-block") {
    const [header, items, cta] = sample.querySelector("[data-gap-owner]").children;
    return { headerToItems: blockGap(header, items), itemsToFooter: blockGap(items, cta) };
  }
  if (kind === "large-pair") {
    const [first, second] = sample.querySelector("[data-gap-owner]").children;
    return { blockToBlock: blockGap(first, second) };
  }
  if (kind === "option-stack" || kind === "choice-stack" || kind === "card-stack") {
    const owner = sample.querySelector("[data-gap-owner]");
    const [a, b] = owner.children;
    return { boxToBox: blockGap(a, b), visibleBoxToBox: b.getBoundingClientRect().top - a.getBoundingClientRect().bottom, ownerRowGap: parseFloat(getComputedStyle(owner).rowGap) };
  }
  if (kind === "grid") {
    const doc = sample.querySelector("iframe").contentDocument;
    const grid = doc.querySelector('[data-gap-owner="card-grid"]');
    const style = doc.defaultView.getComputedStyle(grid);
    return {
      viewport: doc.defaultView.innerWidth,
      columnGutter: parseFloat(style.columnGap),
      rowGutter: parseFloat(style.rowGap),
      cardToCardInline: inlineGap(grid.children[0], grid.children[1]),
      cardToCardBlock: blockGap(grid.children[0], grid.children[2])
    };
  }
  if (kind === "overlay") {
    const owner = sample.querySelector("[data-overlay]");
    const style = getComputedStyle(owner);
    const parts = [...owner.children].map(part => {
      const partStyle = getComputedStyle(part);
      return { part: part.className, paddingBlockStart: parseFloat(partStyle.paddingBlockStart), paddingBlockEnd: parseFloat(partStyle.paddingBlockEnd), paddingInlineStart: parseFloat(partStyle.paddingInlineStart) };
    });
    const sectionGaps = parts.slice(1).map((_, index) => blockGap(owner.children[index], owner.children[index + 1]));
    return { frameBlockStart: parseFloat(style.paddingBlockStart), frameBlockEnd: parseFloat(style.paddingBlockEnd), frameInline: parseFloat(style.paddingInlineStart), sectionGaps, parts };
  }
  return {};
}

function band(layer, track, tone, box, frameOffset = { left: 0, top: 0 }) {
  const trackBox = track.getBoundingClientRect();
  const mark = document.createElement("span");
  mark.className = `pc-measurement-band b23-band is-${tone}`;
  mark.style.insetInlineStart = px(box.left + frameOffset.left - trackBox.left + track.scrollLeft);
  mark.style.insetBlockStart = px(box.top + frameOffset.top - trackBox.top);
  mark.style.inlineSize = px(Math.max(box.width, 1));
  mark.style.blockSize = px(Math.max(box.height, 1));
  layer.append(mark);
}

const between = (a, b, axis) => {
  const first = a.getBoundingClientRect();
  const second = b.getBoundingClientRect();
  return axis === "block"
    ? { left: Math.min(first.left, second.left), top: first.bottom, width: Math.max(first.right, second.right) - Math.min(first.left, second.left), height: second.top - first.bottom }
    : { left: Math.min(first.right, second.right), top: Math.min(first.top, second.top), width: Math.abs(second.left - first.right), height: Math.max(first.bottom, second.bottom) - Math.min(first.top, second.top) };
};

function paintBands(sample, track, layer) {
  const kind = sample.dataset.kind;
  const proposed = sample.dataset.variant === "proposed";
  if (kind === "card-title") {
    const title = sample.querySelector("[data-title-part]");
    const content = sample.querySelector("[data-content-part]");
    // A title in the Card header is separated by the Card frame's group gap.
    band(layer, track, title.parentElement.matches(".bf-card") ? "group" : "other", between(title, content, "block"));
  } else if (kind === "option-stack" || kind === "choice-stack" || kind === "card-stack") {
    const [a, b] = sample.querySelector("[data-gap-owner]").children;
    const tone = kind === "choice-stack" || (kind === "option-stack" && proposed) ? "item"
      : kind === "card-stack" ? proposed ? "gutter" : "group" : "other";
    band(layer, track, tone, between(a, b, "block"));
  } else if (kind === "large-block") {
    const [header, items, cta] = sample.querySelector("[data-gap-owner]").children;
    band(layer, track, "group", between(header, items, "block"));
    band(layer, track, "group", between(items, cta, "block"));
  } else if (kind === "large-pair") {
    const [first, second] = sample.querySelector("[data-gap-owner]").children;
    band(layer, track, proposed ? "section" : "group", between(first, second, "block"));
  } else if (kind === "grid") {
    const frame = sample.querySelector("iframe");
    const offset = frame.getBoundingClientRect();
    const grid = frame.contentDocument.querySelector('[data-gap-owner="card-grid"]');
    band(layer, track, "gutter", between(grid.children[0], grid.children[1], "inline"), offset);
    band(layer, track, proposed ? "gutter" : "other", between(grid.children[0], grid.children[2], "block"), offset);
  } else if (kind === "overlay") {
    // Pale red bands mark every block inset: the frame's and each part's.
    const owner = sample.querySelector("[data-overlay]");
    for (const node of [owner, ...owner.children]) {
      const box = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const start = parseFloat(style.paddingBlockStart);
      const end = parseFloat(style.paddingBlockEnd);
      if (start > 0) band(layer, track, "inset", { left: box.left, top: box.top, width: box.width, height: start });
      if (end > 0) band(layer, track, "inset", { left: box.left, top: box.bottom - end, width: box.width, height: end });
    }
    for (const [index, part] of [...owner.children].entries()) {
      if (index === 0) continue;
      const gap = between(owner.children[index - 1], part, "block");
      if (gap.height > 0.5) band(layer, track, "group", gap);
    }
  }
}

function partGuides(sample, track, layer) {
  // Red lines mark where each block inset starts and ends, blue lines each
  // part's first text baseline; both span only that overlay.
  const owner = sample.querySelector("[data-overlay]");
  if (!owner) return;
  const trackBox = track.getBoundingClientRect();
  const ownerBox = owner.getBoundingClientRect();
  const add = (kind, y) => {
    const mark = document.createElement("span");
    mark.className = `pc-measurement-guide bucket-guide-mark is-${kind} is-line`;
    mark.style.insetInlineStart = px(ownerBox.left - trackBox.left + track.scrollLeft);
    mark.style.insetBlockStart = px(y - trackBox.top);
    mark.style.inlineSize = px(ownerBox.width);
    mark.style.blockSize = "1px";
    layer.append(mark);
  };
  for (const node of [owner, ...owner.children]) {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const start = parseFloat(style.paddingBlockStart);
    const end = parseFloat(style.paddingBlockEnd);
    if (start > 0) { add("top", box.top); add("top", box.top + start); }
    if (end > 0) { add("end", box.bottom - end); add("end", box.bottom); }
  }
  for (const part of owner.children) {
    const marker = part.querySelector(".bucket-baseline-marker");
    if (marker) add("baseline", marker.getBoundingClientRect().top);
  }
}

function baselineTarget(sample) {
  if (sample.dataset.kind === "reference") return sample.querySelector("[data-target]");
  if (sample.dataset.kind === "overlay") return sample.querySelector(".bf-modal-title, .bf-panel-title");
  if (sample.dataset.kind === "grid") return null;
  return sample.querySelector("[data-title-part] .bf-h4, p[data-title-part], .bf-option-card-label, .bf-choice-row-name, .bf-card-header .bf-h4, .bf-tiered-list-header h2");
}

function installOverlayMarkers() {
  for (const owner of document.querySelectorAll("[data-overlay]")) {
    for (const part of owner.children) {
      const text = part.querySelector(".bf-modal-title, .bf-panel-title, .bf-body, .bf-button");
      if (text && !text.querySelector(".bucket-baseline-marker")) installBaselineMarker(text);
    }
  }
}

function sizeFrames() {
  for (const frame of document.querySelectorAll(".b23-frame")) {
    const doc = frame.contentDocument;
    if (doc?.body) frame.height = String(Math.ceil(doc.documentElement.scrollHeight));
  }
}

function render() {
  sizeFrames();
  for (const track of document.querySelectorAll(".b23-track")) {
    const layer = track.querySelector(".bucket-guide-layer");
    const samples = [...track.querySelectorAll(".b23-sample")];
    const peers = samples.map(sample => ({ sample, target: baselineTarget(sample), owner: sample.querySelector(".b23-probe") }))
      .filter(peer => peer.target);
    for (const peer of peers) {
      const data = measure(peer.sample);
      peer.metrics = Object.entries(data).map(([key, value]) => `${key} ${typeof value === "number" ? px(value) : JSON.stringify(value)}`).join("; ");
    }
    renderGuides(track, peers, 0);
    for (const sample of samples) {
      const data = measure(sample);
      sample.dataset.measure = JSON.stringify(data);
      const pre = sample.querySelector("pre");
      if (sample.dataset.kind === "grid") pre.textContent = JSON.stringify(data);
      paintBands(sample, track, layer);
      partGuides(sample, track, layer);
    }
  }
}

await document.fonts.ready;
await Promise.all(frames);
await Promise.all([...document.querySelectorAll(".b23-frame")].map(frame => frame.contentDocument.fonts.ready));
for (const sample of document.querySelectorAll(".b23-sample")) {
  const target = baselineTarget(sample);
  if (target && !target.querySelector(".bucket-baseline-marker")) installBaselineMarker(target);
}
installOverlayMarkers();
render();
let pending = 0;
addEventListener("resize", () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(render);
});
document.documentElement.dataset.b23Ready = "true";
