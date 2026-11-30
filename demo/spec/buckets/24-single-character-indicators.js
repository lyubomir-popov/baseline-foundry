import { initReviewFrame } from "../../review-frame.js";

// Frame first: specimens are built into the framed content afterwards.
initReviewFrame();

const tiers = [["editorial", "Site"], ["documentation", "Docs"], ["app", "App"], ["os", "OS"]];
// Current is the frame-base build, pinned with its provenance; Proposed is
// this branch's live build. Each specimen renders in its own shadow root.
const stylesheets = { current: "./24-current/styles.css", proposed: "../../../dist/styles.css" };

const bareSearch = '<span class="bf-field-boundary b24-search" data-search><input class="bf-input" type="search" value="Atlas" aria-label="Search"></span>';
const search = '<div class="bf-search-box b24-search" data-search><input class="bf-search-box-input bf-input" type="search" value="Atlas" aria-label="Search"><button class="bf-search-box-reset" type="button">Reset</button><button class="bf-search-box-button" type="button">Search</button></div>';
const choiceRow = {
  current: '<div class="bf-choice-list b24-choices" data-choice><label class="bf-choice-row"><input type="radio" name="b24-choice" checked><span class="bf-choice-row-name">Square</span><span class="bf-choice-row-meta">1080 × 1080</span></label></div>',
  proposed: '<div class="bf-choice-list b24-choices" data-choice><label class="bf-choice-row"><span class="bf-radio"><input class="bf-radio-input" type="radio" name="b24-choice" checked><span class="bf-radio-label bf-choice-row-name">Square</span></span><span class="bf-choice-row-meta">1080 × 1080</span></label></div>'
};
const sideNavigation = (host, indicator, narrow = false) => `<nav class="bf-side-navigation b24-nav${narrow ? " is-narrow" : ""}" aria-label="Side navigation specimen"><ul class="bf-side-navigation-list"><li class="bf-side-navigation-item">${host === "link"
  ? `<a class="bf-side-navigation-link" href="#b24-page" data-clip><span class="bf-side-navigation-label" data-host>Nav</span><span class="bf-side-navigation-status">${indicator}</span></a>`
  : `<span class="bf-side-navigation-text" data-clip><span class="bf-side-navigation-label" data-host>Nav</span><span class="bf-side-navigation-status">${indicator}</span></span>`}</li></ul></nav>`;

// [id, caption, kind, markup or { current, proposed }]
const items = [
  ["badge-p-1", "Badge 3 in a paragraph", "badge", '<p data-host>Inbox <span class="bf-badge" data-indicator>3</span></p>'],
  ["badge-p-3", "Badge 128 in a paragraph", "badge", '<p data-host>Inbox <span class="bf-badge" data-indicator>128</span></p>'],
  ["badge-chip-1", "Badge 3 in a Chip", "badge", '<span class="bf-chip" data-host data-surface><span class="bf-chip-value">Chip</span><span class="bf-badge" data-indicator>3</span></span>'],
  ["badge-chip-3", "Badge 128 in a Chip", "badge", '<span class="bf-chip" data-host data-surface><span class="bf-chip-value">Chip</span><span class="bf-badge" data-indicator>128</span></span>'],
  ["badge-tab-1", "Badge 3 in a tab", "badge", '<div role="tablist" aria-label="Tab specimen"><button class="bf-tabs-link is-active" type="button" role="tab" aria-selected="true" data-host data-surface>Tab <span class="bf-badge is-nested" data-indicator>3</span></button></div>'],
  ["badge-tab-3", "Badge 128 in a tab", "badge", '<div role="tablist" aria-label="Tab specimen"><button class="bf-tabs-link is-active" type="button" role="tab" aria-selected="true" data-host data-surface>Tab <span class="bf-badge is-nested" data-indicator>128</span></button></div>'],
  ["badge-cell-1", "Badge 3 in a table cell", "badge", '<table class="bf-table"><tbody><tr><td data-host data-surface>Cell <span class="bf-badge is-nested" data-indicator>3</span></td></tr></tbody></table>'],
  ["badge-cell-3", "Badge 128 in a table cell", "badge", '<table class="bf-table"><tbody><tr><td data-host data-surface>Cell <span class="bf-badge is-nested" data-indicator>128</span></td></tr></tbody></table>'],
  ["status-nav", "StatusLabel 3 in a side-navigation text row", "status", sideNavigation("text", '<span class="bf-status-label is-caution is-nested" data-indicator>3</span>')],
  ["chip-1", "Chip, one character (is-single)", "chip", '<span class="bf-chip is-single" data-chip>3</span>'],
  ["chip-n", "Chip, several characters", "chip", '<span class="bf-chip" data-chip>Ready</span>'],
  ["chip-nav-5", "Chip 3 (is-single) in a 5rem side-navigation row", "chip", sideNavigation("link", '<span class="bf-chip is-information is-nested is-single" data-chip>3</span>', true)],
  ["chip-nav", "Chip 3 (is-single) in a 10rem side-navigation row", "chip", sideNavigation("link", '<span class="bf-chip is-information is-nested is-single" data-chip>3</span>')],
  ["icon-button", "Icon-only Button (SP-9 square, reference)", "button", '<button class="bf-button is-icon" type="button" aria-label="Search" data-icon-button><span class="bf-icon is-search" aria-hidden="true"></span></button>'],
  ["radio", "Official radio, checked", "radio", '<div class="bf-radio"><input class="bf-radio-input" type="radio" id="b24-radio" checked><label class="bf-radio-label" for="b24-radio" data-radio>Radio</label></div>'],
  ["choice-row", "Choice Row radio (Choice Card)", "choice", choiceRow],
  ["choice-row-legacy", "Choice Row, original markup (native radio)", "choice-legacy", choiceRow.current],
  ["search", "Search box with BF's clear action", "search", search],
  ["search-bare", "Bare search field (keeps the native clear)", "search-bare", bareSearch]
];
const reference = '<div class="bf-stack is-dense"><p data-host>A plain paragraph sets this row\'s text baseline.</p><div class="bf-cluster"><span class="bf-chip" data-chip>Chip</span><button class="bf-button is-icon" type="button" aria-label="Search"><span class="bf-icon is-search" aria-hidden="true"></span></button></div></div>';
const shadowCss = ".b24-root{display:inline-block}.b24-nav{inline-size:10rem}.b24-nav.is-narrow{inline-size:5rem}.b24-choices{inline-size:16rem}.b24-search{inline-size:16rem}";

const loads = [];
function specimen(tier, variant, markup) {
  const host = document.createElement("div");
  host.className = "b24-host";
  const root = host.attachShadow({ mode: "open" });
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(stylesheets[variant], import.meta.url).href;
  loads.push(new Promise(resolve => link.addEventListener("load", resolve, { once: true })));
  const style = document.createElement("style");
  style.textContent = shadowCss;
  const wrapper = document.createElement("div");
  wrapper.className = `bf-theme bf-tier-${tier} b24-root`;
  wrapper.innerHTML = markup;
  root.append(link, style, wrapper);
  return host;
}

function sample(tier, id, caption, kind, variant, markup) {
  const article = document.createElement("article");
  article.className = "b24-sample";
  Object.assign(article.dataset, { item: id, kind, variant, tier, caption: `${variant === "reference" ? "Reference" : variant === "current" ? "Current" : "Proposed"} · ${caption}` });
  article.append(specimen(tier, variant === "reference" ? "proposed" : variant, markup));
  article.insertAdjacentHTML("beforeend", `<span class="b24-caption${variant === "proposed" ? " is-proposed" : ""}">${article.dataset.caption}</span>`);
  return article;
}

const container = document.querySelector("#b24-tiers");
for (const [tier, label] of tiers) {
  const row = document.createElement("section");
  row.className = "b24-tier";
  row.dataset.tier = tier;
  row.innerHTML = `<h2 class="b24-tier-name">${label}</h2><div class="b24-track"></div>`;
  const track = row.querySelector(".b24-track");
  track.append(sample(tier, "reference", "paragraph, Chip and icon-only Button", "reference", "reference", reference));
  for (const [id, caption, kind, markup] of items) {
    const group = document.createElement("div");
    group.className = "b24-group";
    for (const variant of ["current", "proposed"]) {
      group.append(sample(tier, id, caption, kind, variant, typeof markup === "string" ? markup : markup[variant]));
    }
    track.append(group);
  }
  container.append(row);
}

const round = value => Math.round(value * 1000) / 1000;
function baselineOf(element) {
  if (!element) return null;
  const text = [...element.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
    ?? [...element.querySelectorAll(".bf-chip-value")].flatMap(node => [...node.childNodes]).find(node => node.nodeType === Node.TEXT_NODE);
  if (!text) return null;
  const marker = document.createElement("span");
  marker.style.cssText = "display:inline-block;inline-size:0;block-size:0;margin:0;padding:0;border:0;vertical-align:baseline";
  // One wrapper keeps the marker on the text's line even in a grid container.
  const wrapper = document.createElement("span");
  wrapper.style.whiteSpace = "nowrap";
  text.replaceWith(wrapper);
  wrapper.append(marker, text);
  const top = marker.getBoundingClientRect().top;
  wrapper.replaceWith(text);
  return top;
}

// Inset strokes a host paints over its own box (Chip outline, active tab
// bar, cell rule): transparent layers are not paint.
function strokeInsets(element) {
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const after = getComputedStyle(element, "::after");
  for (const value of [getComputedStyle(element).boxShadow, after.content !== "none" ? after.boxShadow : "none"]) {
    if (!value || value === "none") continue;
    for (const layer of value.split(/,(?![^(]*\))/)) {
      if (!layer.includes("inset") || /rgba\([^)]*,\s*0\)/.test(layer)) continue;
      const [x = 0, y = 0, , spread = 0] = [...layer.replace(/rgba?\([^)]*\)/, "").matchAll(/(-?[\d.]+)px/g)].map(match => Number(match[1]));
      insets.top = Math.max(insets.top, spread + Math.max(0, y));
      insets.bottom = Math.max(insets.bottom, spread + Math.max(0, -y));
      insets.left = Math.max(insets.left, spread + Math.max(0, x));
      insets.right = Math.max(insets.right, spread + Math.max(0, -x));
    }
  }
  return insets;
}

// The host's height in a twin of the specimen with its indicator removed.
function plainHostHeight(root) {
  const source = root.querySelector(".b24-root");
  const twin = source.cloneNode(true);
  twin.querySelectorAll("[data-indicator]").forEach(node => node.remove());
  twin.style.cssText = "position:absolute;visibility:hidden;inset-block-start:0;inset-inline-start:0";
  source.after(twin);
  const height = twin.querySelector("[data-host]").getBoundingClientRect().height;
  twin.remove();
  return height;
}

const resolveLength = (host, value) => {
  const probe = document.createElement("i");
  probe.style.cssText = `position:absolute;visibility:hidden;inline-size:${value}`;
  host.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
};

// Measures one specimen from its real render: painted size, radius, host
// baseline offset, host line box and clearance. Stored for the verifier.
function measure(article) {
  const root = article.querySelector(".b24-host").shadowRoot;
  const data = {};
  const indicator = root.querySelector("[data-indicator]");
  if (indicator) {
    const box = indicator.getBoundingClientRect();
    const style = getComputedStyle(indicator);
    const paintHeight = indicator.matches(".bf-badge") ? parseFloat(style.backgroundSize.split(",")[0].trim().split(" ")[1]) : parseFloat(style.backgroundSize.split(" ")[1]);
    const host = root.querySelector("[data-host]");
    const paintTop = box.top + ((box.height - paintHeight) / 2);
    Object.assign(data, {
      text: indicator.textContent.trim(),
      paintWidth: round(box.width),
      paintHeight: round(paintHeight),
      fontSize: parseFloat(style.fontSize),
      lineBox: round(box.height),
      baselineOffset: round(baselineOf(indicator) - baselineOf(host)),
      hostHeight: round(host.getBoundingClientRect().height),
      plainHostHeight: round(plainHostHeight(root))
    });
    if (indicator.matches(".bf-badge")) {
      // Painted ends: two closest-side circles the height of the band.
      data.caps = (style.backgroundImage.match(/radial-gradient\(circle closest-side/g) ?? []).length;
      data.capSize = round(parseFloat(style.backgroundSize.split(",")[0].trim().split(" ")[0]));
    }
    const surface = root.querySelector("[data-surface]");
    if (surface) {
      const outer = surface.getBoundingClientRect();
      const stroke = strokeInsets(surface);
      data.clearance = round(Math.min(paintTop - (outer.top + stroke.top), (outer.bottom - stroke.bottom) - (paintTop + paintHeight), box.left - (outer.left + stroke.left), (outer.right - stroke.right) - box.right));
    }
  }
  const chip = root.querySelector("[data-chip]");
  if (chip) {
    const box = chip.getBoundingClientRect();
    const clip = root.querySelector("[data-clip]");
    const clipBox = clip?.getBoundingClientRect();
    const clipStyle = clip && getComputedStyle(clip);
    Object.assign(data, {
      text: chip.textContent.trim(),
      width: round(box.width),
      height: round(box.height),
      radius: parseFloat(getComputedStyle(chip).borderTopLeftRadius),
      overflow: chip.scrollWidth - chip.clientWidth,
      clipped: clip ? round(box.right - (clipBox.right - parseFloat(clipStyle.paddingInlineEnd))) : 0,
      // What the row's overflow actually cuts off (it clips at its padding edge).
      cut: clip ? round(Math.max(0, box.right - clipBox.right)) : 0,
      paddingInlineStart: round(parseFloat(getComputedStyle(chip).paddingInlineStart)),
      paddingInlineEnd: round(parseFloat(getComputedStyle(chip).paddingInlineEnd)),
      paddingBlockStart: round(parseFloat(getComputedStyle(chip).paddingBlockStart)),
      actionInset: round(resolveLength(chip, "var(--bf-component-inline-inset-action)"))
    });
    const label = root.querySelector("[data-host]");
    if (label) data.baselineOffset = round(baselineOf(chip) - baselineOf(label));
  }
  const row = root.querySelector(".bf-choice-row");
  if (row) {
    const rowBox = row.getBoundingClientRect();
    const name = row.querySelector(".bf-choice-row-name");
    const range = document.createRange();
    range.selectNodeContents(name);
    const text = range.getBoundingClientRect();
    Object.assign(data, {
      rowHeight: round(rowBox.height),
      textStart: round(text.left - rowBox.left),
      textTop: round(text.top - rowBox.top),
      metaTop: round(row.querySelector(".bf-choice-row-meta").getBoundingClientRect().top - rowBox.top)
    });
    // The official keyline: row inset plus the radio label's mark offset.
    if (name.matches(".bf-radio-label")) data.keyline = round(parseFloat(getComputedStyle(row).paddingInlineStart) + parseFloat(getComputedStyle(name).paddingInlineStart));
  }
  const button = root.querySelector("[data-icon-button]");
  if (button) {
    const box = button.getBoundingClientRect();
    Object.assign(data, { width: round(box.width), height: round(box.height) });
  }
  const radio = root.querySelector("[data-radio], [data-choice] .bf-radio-label") ?? root.querySelector("[data-choice] input[type='radio']");
  if (radio) {
    const ring = document.createElement("i");
    ring.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-radio-ring-size, 0px)";
    const markHost = radio.matches(".bf-radio-label") ? radio : null;
    let outer = null;
    let ringSize = 0;
    if (markHost) {
      markHost.append(ring);
      ringSize = ring.getBoundingClientRect().width;
      ring.remove();
      const before = getComputedStyle(markHost, "::before");
      outer = parseFloat(before.width);
      // The dot is the box's own centre when the ring is an unshifted inset
      // shadow and nothing else paints a dot on the box.
      const ringLayer = before.boxShadow.split(/,(?![^(]*\))/).find(layer => layer.includes("inset")) ?? "";
      const [x = 0, y = 0] = [...ringLayer.replace(/rgba?\([^)]*\)/, "").matchAll(/(-?[\d.]+)px/g)].map(match => Number(match[1]));
      data.geometricOffset = round(Math.max(Math.abs(x), Math.abs(y)));
      data.markImage = before.backgroundImage;
      data.afterWidth = parseFloat(getComputedStyle(markHost, "::after").width) || 0;
      // The frame-base build drew the dot as a separate ::after box.
      if (data.afterWidth > 0) ringSize = (outer - data.afterWidth) / 2;
    } else {
      outer = radio.getBoundingClientRect().width;
    }
    const dpr = devicePixelRatio;
    Object.assign(data, {
      official: Boolean(root.querySelector(".bf-radio > .bf-radio-input + .bf-radio-label")),
      outer: round(outer),
      ring: round(ringSize),
      dot: round(outer - (ringSize * 2)),
      outerDevice: round(outer * dpr),
      dotDevice: round((outer - (ringSize * 2)) * dpr)
    });
  }
  return data;
}

function guide(article, offset) {
  const line = document.createElement("span");
  line.className = "pc-measurement-guide b24-guide";
  line.setAttribute("aria-hidden", "true");
  line.style.insetBlockStart = `${offset}px`;
  article.append(line);
}

function render() {
  for (const article of document.querySelectorAll(".b24-sample")) {
    article.querySelectorAll(".b24-guide").forEach(line => line.remove());
    const data = measure(article);
    article.dataset.measure = JSON.stringify(data);
    // Blue: the host's text baseline, which every nested indicator shares.
    const root = article.querySelector(".b24-host").shadowRoot;
    const host = root.querySelector("[data-host]") ?? root.querySelector("[data-chip]");
    const baseline = baselineOf(host);
    if (baseline !== null) guide(article, baseline - article.getBoundingClientRect().top);
  }
}

// Exposed for the verifier's in-memory mutations.
window.b24Measure = () => {
  render();
  return [...document.querySelectorAll(".b24-sample")].map(article => ({ ...article.dataset, measure: JSON.parse(article.dataset.measure) }));
};

await Promise.all(loads);
await document.fonts.ready;
render();
let pending = 0;
addEventListener("resize", () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(render);
});
document.documentElement.dataset.b24Ready = "true";
