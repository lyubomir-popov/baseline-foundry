import { initReviewFrame } from "../../review-frame.js";

const tiers = ["editorial", "documentation", "app", "os"];
const params = new URLSearchParams(location.search);
const tier = tiers.includes(params.get("tier")) ? params.get("tier") : "editorial";
const rootSize = Number(params.get("root")) || 16;
document.documentElement.style.fontSize = `${rootSize}px`;
document.documentElement.dir = params.get("dir") === "rtl" ? "rtl" : "ltr";
document.querySelector("#part-stylesheet").href = params.get("bundle") === "direct"
  ? `../../../dist/tiers/${tier}/styles.css` : "../../../dist/styles.css";
document.querySelector("#outer").className = `bf-theme bf-tier-${tier} part-page`;

const actions = '<button class="bf-button is-base" type="button">Back</button><button class="bf-button" type="button">Save</button>';
const samples = [
  ["panel-header", "Panel header", '<section class="bf-panel"><header class="bf-panel-header"><h3 class="bf-panel-title">Title</h3><button class="bf-button is-base" type="button">Edit</button></header></section>'],
  ["panel-controls", "Panel controls", `<section class="bf-panel"><header class="bf-panel-header"><div class="bf-panel-controls">${actions}</div></header></section>`],
  ["modal-header", "Modal header", '<div class="bf-modal-dialog"><header class="bf-modal-header"><h3 class="bf-modal-title">Title</h3><button class="bf-modal-close" type="button">Close</button></header></div>'],
  ["panel-footer", "Panel footer reference", `<section class="bf-panel"><footer class="bf-panel-footer">${actions}</footer></section>`],
  ["modal-footer", "Modal footer reference", `<div class="bf-modal-dialog"><footer class="bf-modal-footer">${actions}</footer></div>`],
  ["card-inner", "Card block reference", '<article class="bf-card"><div class="bf-card-inner"><p>First field</p><p>Next field</p></div></article>'],
  ["brand", "Navigation zero-gap reference", '<section class="bf-panel"><header class="bf-panel-header is-navigation-brand"><div class="bf-top-navigation-logo is-canonical-tagged"><a class="bf-top-navigation-link" href="#outer"><span class="bf-top-navigation-logo-tag" aria-hidden="true"><img class="bf-top-navigation-logo-icon" src="../../assets/canonical-mark.svg" alt="" /></span><span class="bf-top-navigation-logo-title">Canonical</span></a></div></header></section>'],
  ["wrapping", "Wrapped controls", `<div class="bf-panel-controls">${actions}<button class="bf-button is-base" type="button">Reset</button></div>`]
];

function render(root, name) {
  root.querySelector(".part-fixtures").innerHTML = `<h2 class="bf-h4">${name}</h2><div class="part-row">${samples.map(([kind, label, markup]) => `<div class="part-sample ${kind === "brand" ? "is-brand" : kind === "wrapping" ? "is-wrapping" : ""}" data-part="${kind}"><span class="part-caption bf-body">${label}</span>${markup}</div>`).join("")}</div>`;
}

render(document.querySelector("#outer"), `${tier} · selected`);
for (const inner of tiers) {
  const root = document.createElement("section");
  root.id = `nested-${inner}`;
  root.className = `bf-theme bf-tier-${inner}`;
  root.innerHTML = '<section class="part-fixtures"></section>';
  document.querySelector("#part-nested").append(root);
  render(root, `${inner} · independent product root`);
}

const dialog = document.querySelector("#part-dialog");
document.querySelector("#part-open").addEventListener("click", () => dialog.showModal());
for (const id of ["part-close", "part-done"]) {
  document.getElementById(id).addEventListener("click", () => dialog.close());
}
initReviewFrame({ tier, tierParam: true });
document.documentElement.dataset.partReady = "true";
