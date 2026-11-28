import { installBaselineMarker, renderGuides } from "./bucket-guides.js";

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

// Each specimen: [kind, caption, markup, proposed]. Kinds drive measurement.
const sections = [
  {
    id: "card-title",
    title: "Card title → content",
    note: "Proposed: one root line height between the Card's title and its content (Site 24px, Docs and App 20px, OS the tier group gap). Heading baseline compensation adds to the visible distance.",
    specimens: [
      ["card-title", "Current · Card header and content", cardWithHeader("Atlas"), false],
      ["card-title", "Current · Card with title and content in one inner block", cardWithInner("Atlas"), false],
      ["card-title", "Proposed · title in the Card header, content below", cardWithHeader("Atlas"), true]
    ]
  },
  {
    id: "stacked-boxes",
    title: "Stacked boxes",
    note: "Proposed: stacked Option Cards, boxed Choice Rows and Cards are one root line height apart. A Choice Row's trailing baseline compensation adds to the visible distance.",
    specimens: [
      ["option-stack", "Current · Option Card stack", `<div class="bf-option-grid b23-stack" data-gap-owner>${optionCards}</div>`, false],
      ["choice-stack", "Current · Choice Row list", `<div class="bf-choice-list b23-stack" data-gap-owner>${choiceRows}</div>`, false],
      ["card-stack", "Current · Card stack", `<div class="bf-stack b23-stack" data-gap-owner>${cardWithHeader("Atlas")}${cardWithHeader("Summit")}</div>`, false],
      ["option-stack", "Proposed · Option Card stack", `<div class="bf-option-grid b23-stack" data-gap-owner>${optionCards}</div>`, true],
      ["choice-stack", "Proposed · Choice Row list", `<div class="bf-choice-list b23-stack" data-gap-owner>${choiceRows}</div>`, true],
      ["card-stack", "Proposed · Card stack", `<div class="bf-stack b23-stack" data-gap-owner>${cardWithHeader("Atlas")}${cardWithHeader("Summit")}</div>`, true]
    ]
  },
  ...viewports.map(([viewport, label, width]) => ({
    id: `grid-${viewport}`,
    title: `Side-by-side boxes · ${label} (${width}px frame)`,
    note: viewport === "large"
      ? "Proposed: boxes side by side in grid columns are one grid gutter apart. At Large the gutter is 32px on Site and Docs and 24px on App. Each frame is a real viewport, and the gap is read from its page grid."
      : "At Small the grid gutter is 24px in every tier.",
    flag: viewport === "large" ? "OS has no gutter value of its own: it reads the live page grid, 32px at Large, not App's 24px." : null,
    specimens: [
      ["grid", `Current · Cards in the page grid and an Option Card row`, viewport, false],
      ["grid", `Proposed · both one grid gutter apart`, viewport, true]
    ]
  })),
  {
    id: "overlays",
    title: "Overlay block inset",
    note: "Proposed: Modal and SidePanel header, content and footer block inset of 24px on Site and 16px on Docs and App. Each divided part pads its own edges; seams without a divider get one inset. Inline gutters are unchanged. Both overlays are rendered open in place.",
    flag: "OS has no owner value yet. The proposed OS specimens show the App value.",
    specimens: [
      ["overlay", "Current · Modal", modal, false],
      ["overlay", "Proposed · Modal", modal, true],
      ["overlay", "Current · SidePanel", panel, false],
      ["overlay", "Proposed · SidePanel · header without divider", panel, true]
    ]
  }
];

function frameDocument(tier, proposed) {
  const base = document.baseURI;
  const cards = cardWithHeader("Atlas", " bf-span-4") + cardWithHeader("Summit", " bf-span-4");
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><base href="${base}"><link rel="stylesheet" href="../../demo-fonts.css"><link rel="stylesheet" href="../../../dist/styles.css"><link rel="stylesheet" href="./23-surface-insets-box-gaps.css"><style>body{margin:0}.b23-card{inline-size:auto}</style></head><body class="bf-theme bf-tier-${tier}"><main class="bf-page"><div class="bf-stack${proposed ? " b23-proposed" : ""}"><div class="bf-grid" data-gap-owner="card-grid">${cards}</div><div class="bf-option-grid" data-gap-owner="option-row">${optionCards}</div></div></main></body></html>`;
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
    for (const [kind, caption, markup, proposed] of all) {
      const sample = document.createElement("article");
      sample.className = "b23-sample bucket-sample";
      sample.dataset.kind = kind;
      sample.dataset.variant = kind === "reference" ? "reference" : proposed ? "proposed" : "current";
      sample.dataset.caption = caption;
      const flagged = proposed && tier === "os" && section.id === "overlays";
      const captionText = flagged ? `${caption} · OS shows the App value` : caption;
      if (kind === "grid") {
        const width = viewports.find(([name]) => name === markup)[2];
        sample.dataset.viewport = markup;
        sample.innerHTML = `<div class="b23-probe bucket-probe${proposed ? " b23-proposed" : ""}"><iframe class="b23-frame" title="${tierLabel} ${caption}" width="${width}" height="200" loading="eager"></iframe></div>`;
        const frame = sample.querySelector("iframe");
        frame.srcdoc = frameDocument(tier, proposed);
        frames.push(new Promise(resolve => frame.addEventListener("load", resolve, { once: true })));
      } else {
        sample.innerHTML = `<div class="b23-probe bucket-probe${proposed ? " b23-proposed" : ""}">${markup.replaceAll("__GROUP__", `b23-choice-${++radioGroups}`)}</div>`;
      }
      sample.insertAdjacentHTML("beforeend", `<span class="b23-caption${proposed ? " is-proposed" : ""}">${captionText}</span><pre hidden aria-label="Computed evidence"></pre>`);
      track.append(sample);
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
    return { titleToContent: blockGap(title, content), ownerRowGap: parseFloat(getComputedStyle(title.parentElement).rowGap) };
  }
  if (kind === "option-stack" || kind === "choice-stack" || kind === "card-stack") {
    const owner = sample.querySelector("[data-gap-owner]");
    const [a, b] = owner.children;
    return { boxToBox: blockGap(a, b), visibleBoxToBox: b.getBoundingClientRect().top - a.getBoundingClientRect().bottom, ownerRowGap: parseFloat(getComputedStyle(owner).rowGap) };
  }
  if (kind === "grid") {
    const doc = sample.querySelector("iframe").contentDocument;
    const grid = doc.querySelector('[data-gap-owner="card-grid"]');
    const options = doc.querySelector('[data-gap-owner="option-row"]');
    return {
      viewport: doc.defaultView.innerWidth,
      gridGutter: parseFloat(doc.defaultView.getComputedStyle(grid).columnGap),
      cardToCard: inlineGap(grid.children[0], grid.children[1]),
      optionToOption: inlineGap(options.children[0], options.children[1])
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
  mark.className = `b23-band is-${tone}`;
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
    band(layer, track, proposed || kind === "card-stack" ? "group" : "other", between(a, b, "block"));
  } else if (kind === "grid") {
    const frame = sample.querySelector("iframe");
    const offset = frame.getBoundingClientRect();
    const doc = frame.contentDocument;
    const grid = doc.querySelector('[data-gap-owner="card-grid"]');
    const options = doc.querySelector('[data-gap-owner="option-row"]');
    band(layer, track, "gutter", between(grid.children[0], grid.children[1], "inline"), offset);
    band(layer, track, proposed ? "gutter" : "other", between(options.children[0], options.children[1], "inline"), offset);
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
      band(layer, track, "group", between(owner.children[index - 1], part, "block"));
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
    mark.className = `bucket-guide-mark is-${kind} is-line`;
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
  return sample.querySelector("[data-title-part] .bf-h4, p[data-title-part], .bf-option-card-label, .bf-choice-row-name, .bf-card-header .bf-h4");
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
