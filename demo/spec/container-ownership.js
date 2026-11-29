import { initSpecRuntime } from "../spec-runtime.js";

// Each gap: the two children, the container that owns the gap, and the role
// the spacing catalog assigns ("Which gap belongs between these children?").
const gaps = [
  { a: "field-name-label", b: "field-name-control", owner: "field-name", ownerName: "Field", role: "attached" },
  { a: "field-name-control", b: "field-name-help", owner: "field-name", ownerName: "Field", role: "attached" },
  { a: "field-path-label", b: "field-path-control", owner: "field-path", ownerName: "Field", role: "attached" },
  { a: "field-path-control", b: "field-path-message", owner: "field-path", ownerName: "Field", role: "attached" },
  { a: "choices-label", b: "choices-list", owner: "choices", ownerName: "Field", role: "attached" },
  { a: "choice-1", b: "choice-2", owner: "choices-list", ownerName: "attached rows", role: "rows" },
  { a: "choice-2", b: "choice-3", owner: "choices-list", ownerName: "attached rows", role: "rows" },
  { a: "field-name", b: "field-path", owner: "form", ownerName: "Form", role: "group" },
  { a: "field-path", b: "choices", owner: "form", ownerName: "Form", role: "group" },
  { a: "choices", b: "boxed-side", owner: "form", ownerName: "Form", role: "group" },
  { a: "boxed-side-1", b: "boxed-side-2", owner: "boxed-side", ownerName: "Boxed choices, side by side", role: "undecided", candidate: "16px" },
  { a: "boxed-side", b: "boxed-stack", owner: "form", ownerName: "Form", role: "group" },
  { a: "boxed-stack-1", b: "boxed-stack-2", owner: "boxed-stack", ownerName: "Boxed choices, stacked", role: "undecided", candidate: "16px" },
  { a: "boxed-stack", b: "footer", owner: "form", ownerName: "Form", role: "group" },
  { a: "footer-cancel", b: "footer-save", owner: "footer", ownerName: "Footer", role: "item-inline" },
  { a: "section-1-heading", b: "form", owner: "section-1", ownerName: "Section", role: "group" },
  { a: "section-1", b: "section-2", owner: "page", ownerName: "Page layout", role: "section" },
  { a: "section-2-heading", b: "cards", owner: "section-2", ownerName: "Section", role: "group" },
  { a: "card-1", b: "card-2", owner: "cards", ownerName: "Card stack", role: "undecided", candidate: "32px" },
  { a: "card-1-header", b: "card-1-content", owner: "card-1", ownerName: "Card frame", role: "group" }
];

const roles = {
  attached: { token: null, label: "0, attached field rule", tone: "attached" },
  rows: { token: null, label: "0, plain options abut; each row's text seat separates them", tone: "attached" },
  item: { token: "spacing.gap.item.block", property: "--spacing-gap-item-block", tone: "item" },
  "item-inline": { token: "spacing.gap.item.inline", property: "--spacing-gap-item-inline", tone: "item" },
  group: { token: "spacing.gap.group.block", property: "--spacing-gap-group-block", tone: "group" },
  section: { token: "spacing.gap.section.block", property: "--spacing-gap-section-block", tone: "section" },
  undecided: { token: null, tone: "undecided" }
};

const canvas = document.querySelector("#ownership-canvas");
const layer = document.querySelector("#ownership-layer");
const gutter = document.querySelector("#ownership-gutter");
const node = name => name === "choices-label" ? document.querySelector("[data-ann='choices'] > .bf-form-label") : document.querySelector(`[data-ann='${name}']`);
const px = value => `${Math.round(value * 100) / 100}px`;

function resolve(owner, property) {
  const probe = document.createElement("span");
  probe.style.cssText = `position: absolute; visibility: hidden; inline-size: var(${property});`;
  owner.append(probe);
  const value = probe.getBoundingClientRect().width;
  probe.remove();
  return value;
}

function render() {
  layer.replaceChildren();
  gutter.replaceChildren();
  const base = canvas.getBoundingClientRect();
  const gutterBase = gutter.getBoundingClientRect();
  // The gutter drops below the example on narrow screens (container query).
  const narrow = gutterBase.top >= base.bottom - 1;
  const contentEnd = base.right - (parseFloat(getComputedStyle(canvas).paddingInlineEnd) || 0);
  let nextFree = -Infinity;
  const measuredGaps = gaps.map(gap => {
    const a = node(gap.a), b = node(gap.b), owner = node(gap.owner);
    if (!a || !b || !owner) return null;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    // A pair is side by side when the second child starts after the first
    // ends on the inline axis; a wrapped grid stacks it on the block axis.
    const inline = rb.left >= ra.right - 0.5 && rb.top < ra.bottom;
    return { gap, owner, ra, rb, inline, centre: inline ? (ra.top + ra.bottom) / 2 : (ra.bottom + rb.top) / 2 };
  }).filter(Boolean).sort((x, y) => x.centre - y.centre);
  for (const [index, { gap, owner, ra, rb, inline, centre }] of measuredGaps.entries()) {
    const number = index + 1;
    const measured = inline ? rb.left - ra.right : rb.top - ra.bottom;
    const ownerStyle = getComputedStyle(owner);
    const ownerGapText = inline ? ownerStyle.columnGap : ownerStyle.rowGap;
    const ownerGap = parseFloat(ownerGapText) || 0;
    const role = roles[gap.role];
    const edges = Math.abs(measured - ownerGap) >= 0.5 ? ` · edges ${px(measured)}` : "";

    const band = document.createElement("div");
    band.className = `pc-measurement-band ownership-band is-role-${role.tone}${Math.abs(measured) < 0.5 ? " is-zero" : ""}`;
    const thickness = Math.max(Math.abs(measured), 2);
    if (inline) {
      Object.assign(band.style, { left: `${ra.right - base.left}px`, top: `${Math.max(ra.top, rb.top) - base.top}px`, width: `${thickness}px`, height: `${Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)}px` });
    } else {
      const top = Math.abs(measured) < 0.5 ? ra.bottom - base.top - 1 : ra.bottom - base.top;
      Object.assign(band.style, { left: `${Math.max(ra.left, rb.left) - base.left}px`, top: `${top}px`, width: `${Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)}px`, height: `${thickness}px` });
    }
    layer.append(band);

    let detail;
    if (gap.role === "attached" || gap.role === "rows") {
      detail = `${role.label}${edges}${edges ? " (text metrics)" : ""}`;
    } else if (gap.role === "undecided") {
      detail = `undecided: current ${px(ownerGap)} · candidate ${gap.candidate}${edges}`;
    } else {
      const roleValue = resolve(owner, role.property);
      detail = `${role.token} = ${px(roleValue)}${edges}`;
      if (Math.abs(roleValue - ownerGap) >= 0.5) detail += ` · BF binding differs from the role`;
    }

    const label = document.createElement("div");
    label.className = `ownership-label is-role-${role.tone}`;
    label.innerHTML = `<b>${narrow ? `${number}. ` : ""}${px(ownerGap)}</b> · ${gap.ownerName}<span>${detail}</span>`;
    gutter.append(label);

    const leader = document.createElement("div");
    leader.className = `ownership-leader is-role-${role.tone}`;
    const from = inline ? ra.right - base.left : Math.min(ra.right, rb.right) - base.left;
    if (narrow) {
      // Marker in the reserved end margin, pushed down past the previous one;
      // a vertical connector joins it to its gap when it moves.
      const markerSize = 20;
      const y = Math.max(centre - base.top - markerSize / 2, nextFree);
      nextFree = y + markerSize + 2;
      const markerLeft = contentEnd - base.left + 6;
      Object.assign(leader.style, { left: `${from}px`, top: `${centre - base.top}px`, width: `${markerLeft - from}px` });
      const marker = document.createElement("div");
      marker.className = `ownership-marker is-role-${role.tone}`;
      marker.textContent = String(number);
      Object.assign(marker.style, { left: `${markerLeft}px`, top: `${y}px` });
      const connector = document.createElement("div");
      connector.className = `ownership-connector is-role-${role.tone}`;
      const top = Math.min(centre - base.top, y + markerSize / 2);
      Object.assign(connector.style, { left: `${markerLeft}px`, top: `${top}px`, height: `${Math.abs(y + markerSize / 2 - (centre - base.top))}px` });
      layer.append(leader, connector, marker);
    } else {
      const y = Math.max(centre - gutterBase.top - 10, nextFree);
      label.style.top = `${y}px`;
      nextFree = y + label.getBoundingClientRect().height + 4;
      Object.assign(leader.style, { left: `${from}px`, top: `${centre - base.top}px`, width: `${gutterBase.left - base.left - from}px` });
      layer.append(leader);
    }
  }
  gutter.style.minBlockSize = narrow ? "" : `${Math.max(0, nextFree) + 8}px`;
}

const schedule = () => document.fonts.ready.then(() => requestAnimationFrame(render));
document.querySelector("#spec-tier-stylesheet").addEventListener("load", schedule);
window.addEventListener("resize", schedule, { passive: true });
new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ["class"] });
await initSpecRuntime({});
schedule();
