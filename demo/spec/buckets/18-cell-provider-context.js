import { initReviewFrame } from "../../review-frame.js";

const tiers = ["editorial", "documentation", "app", "os"];
const params = new URLSearchParams(location.search);
const tier = tiers.includes(params.get("tier")) ? params.get("tier") : "editorial";
const innerTier = tiers[(tiers.indexOf(tier) + 1) % tiers.length];
document.documentElement.style.fontSize = `${Number(params.get("root")) || 16}px`;
document.documentElement.dir = params.get("dir") === "rtl" ? "rtl" : "ltr";
document.getElementById("cell-stylesheet").href = params.get("bundle") === "direct"
  ? `../../../dist/tiers/${tier}/styles.css` : "../../../dist/styles.css";
document.getElementById("cell-outer").className = `bf-theme bf-tier-${tier} cell-page`;

const probe = (id, expectation) => `<span class="cell-probe" data-cell-probe="${id}" data-expectation="${expectation}" aria-hidden="true"></span>`;
const content = kind => `<span>${kind}</span>${probe(`${kind}-direct`, "outer-dense")}<div>${probe(`${kind}-one`, "outer-dense")}<div class="dense comfortable is-nested" data-ds-density-reset>${probe(`${kind}-two`, "outer-dense")}</div></div>`;
const native = (kind, body) => kind === "th"
  ? `<table><thead><tr><th id="host-${kind}" data-geometry>${body}</th></tr></thead></table>`
  : `<table><tbody><tr><td id="host-${kind}" data-geometry>${body}</td></tr></tbody></table>`;
document.getElementById("cell-hosts").innerHTML = ["td", "th", "cell", "gridcell", "rowheader", "columnheader"].map(kind => {
  const markup = ["td", "th"].includes(kind) ? native(kind, content(kind))
    : `<div role="${kind === "gridcell" ? "grid" : "table"}" aria-label="${kind} example"><div role="row"><div role="${kind}" id="host-${kind}" data-geometry>${content(kind)}</div></div></div>`;
  return `<div class="cell-sample"><h2 class="bf-h5">${kind}</h2>${markup}</div>`;
}).join("");
document.getElementById("cell-outside").insertAdjacentHTML("beforeend", probe("outside", "outer-default"));

const pair = '<span class="cell-input" aria-hidden="true"></span><span class="cell-default" aria-hidden="true"></span><span class="cell-public" aria-hidden="true"></span><span class="cell-compact-block" aria-hidden="true"></span><span class="cell-compact-inline" aria-hidden="true"></span>';
document.getElementById("cell-outer").insertAdjacentHTML("afterbegin", pair);
document.getElementById("cell-boundaries").innerHTML = `<table><tbody><tr><td id="outer-boundary-cell">
  ${probe("outer-boundary", "outer-dense")}
  <section id="cell-inner" class="bf-theme bf-tier-${innerTier} bf-stack is-dense">
    ${pair}<h2 class="bf-h4">Independent ${innerTier} section</h2>${probe("inner-default", "inner-default")}
    <table><tbody><tr><td id="inner-cell">Inner provider${probe("inner-cell", "inner-dense")}<table><tbody><tr><td>Nested native cell${probe("nested-cell", "inner-dense")}</td></tr></tbody></table></td></tr></tbody></table>
  </section>
</td></tr></tbody></table>
<div role="table" aria-label="Product cell section"><div role="row"><section role="cell" id="cell-same" class="bf-theme bf-tier-${innerTier}">${pair}<p>Product root and cell on one section</p>${probe("same-root", "same-dense")}</section></div></div>
<div role="table" aria-label="Dynamic provider"><div role="row"><div role="cell" id="cell-dynamic">Dynamic role${probe("dynamic", "outer-dense")}</div></div></div>`;

document.getElementById("cell-references").innerHTML = `<table class="bf-table" data-geometry><thead><tr><th data-geometry>Button</th><th>Chip</th><th>Field</th><th>Textarea</th><th>Search</th></tr></thead><tbody><tr data-geometry>
<td data-geometry><button class="bf-button is-base" type="button" data-geometry>Save</button></td>
<td data-geometry><span class="bf-chip" data-geometry>Ready <span class="bf-badge" data-geometry>2</span></span></td>
<td data-geometry><span class="bf-field-boundary" data-geometry><input class="bf-input" type="text" value="Atlas" aria-label="Name" data-geometry /></span></td>
<td data-geometry><span class="bf-field-boundary" data-geometry><textarea class="bf-input" rows="2" aria-label="Notes" data-geometry>Keep two lines.</textarea></span></td>
<td data-geometry><div class="bf-search-box" data-geometry><input class="bf-search-box-input bf-input" type="search" value="Atlas" aria-label="Search reference" data-geometry /><button class="bf-search-box-reset" type="button" data-geometry>Reset</button><button class="bf-search-box-button" type="button" data-geometry>Search</button></div></td>
</tr></tbody></table>`;
initReviewFrame({ tier, tierParam: true });
document.documentElement.dataset.cellReady = "true";
