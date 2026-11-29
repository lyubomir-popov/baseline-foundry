import { findPageByPath, normalizePagePath, pageCatalogSections, pageUrl } from "./page-catalog.js";
import { preserveBundleVersion } from "./bundle-version.js";
import { readStoredMeasurement, storeMeasurement } from "./page-chrome-storage.js";

let chromeId = 0;
const navigationScrollStorageKey = "bf-demo-page-navigation-scroll-top";

function readNavigationScrollTop() {
  try {
    const value = Number.parseFloat(sessionStorage.getItem(navigationScrollStorageKey) ?? "");
    return Number.isFinite(value) ? Math.max(0, value) : null;
  } catch {
    return null;
  }
}

function storeNavigationScrollTop(nav) {
  try {
    sessionStorage.setItem(navigationScrollStorageKey, String(nav.scrollTop));
  } catch {
    // The catalog remains usable when storage is unavailable.
  }
}

function restoreNavigationScroll(nav) {
  const activeLink = nav.querySelector(".bf-side-navigation-link[aria-current='page']");
  const savedScrollTop = readNavigationScrollTop();

  const restore = () => {
    if (nav.scrollHeight <= nav.clientHeight) {
      return;
    }

    if (savedScrollTop !== null) {
      nav.scrollTop = savedScrollTop;
    }

    if (!(activeLink instanceof HTMLElement)) {
      return;
    }

    const navRect = nav.getBoundingClientRect();
    const activeRect = activeLink.getBoundingClientRect();
    const activeIsVisible = activeRect.top >= navRect.top && activeRect.bottom <= navRect.bottom;

    if (!activeIsVisible) {
      const centeredOffset = (nav.clientHeight - activeRect.height) / 2;
      nav.scrollTop = Math.max(0, nav.scrollTop + activeRect.top - navRect.top - centeredOffset);
    }
  };

  nav.addEventListener("scroll", () => storeNavigationScrollTop(nav), { passive: true });
  window.addEventListener("pagehide", () => storeNavigationScrollTop(nav), { once: true });
  requestAnimationFrame(() => requestAnimationFrame(restore));
  document.fonts?.ready.then(restore).catch(() => {});
}

function revealCurrentInDrawer(nav) {
  const drawer = nav.querySelector(".bf-side-navigation-drawer");
  const link = nav.querySelector(".bf-side-navigation-link[aria-current='page']");
  if (!drawer || !link || drawer.scrollHeight <= drawer.clientHeight) {
    return;
  }

  const drawerRect = drawer.getBoundingClientRect();
  const linkRect = link.getBoundingClientRect();
  if (linkRect.top >= drawerRect.top && linkRect.bottom <= drawerRect.bottom) {
    return;
  }

  drawer.scrollTop = Math.max(0, drawer.scrollTop + linkRect.top - drawerRect.top - ((drawer.clientHeight - linkRect.height) / 2));
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const authoredSequenceSections = new Set(["Overview", "Specification", "Tiers"]);

function orderedCatalogSections() {
  return pageCatalogSections.map(section => ({
    ...section,
    items: section.temporary || authoredSequenceSections.has(section.heading)
      ? [...section.items]
      : [...section.items].sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }))
  }));
}

function adjacentPages(currentPath) {
  const pages = orderedCatalogSections().filter(section => !section.temporary).flatMap(section => section.items);
  const index = pages.findIndex(page => normalizePagePath(page.href) === currentPath);

  if (index < 0) {
    return { previous: null, next: null };
  }

  return {
    previous: pages[index - 1] ?? null,
    next: pages[index + 1] ?? null
  };
}

function renderSequenceLink(page, direction) {
  if (!page) {
    return "";
  }

  const label = direction === "previous" ? "Previous" : "Next";
  const icon = direction === "previous" ? "is-chevron-left" : "is-chevron-right";
  return `<a class="bf-button is-base is-icon pc-sequence-link is-${direction}" href="${preserveBundleVersion(pageUrl(page.href))}" rel="${direction === "previous" ? "prev" : "next"}" aria-label="${label}: ${escapeHtml(page.title)}" title="${escapeHtml(page.title)}"><span class="bf-icon ${icon}" aria-hidden="true"></span></a>`;
}

function renderSequenceNavigation(currentPath) {
  const { previous, next } = adjacentPages(currentPath);

  if (!previous && !next) {
    return "";
  }

  return `
    <nav class="bf-cluster pc-sequence" aria-label="Adjacent pages">
      ${renderSequenceLink(previous, "previous")}
      ${renderSequenceLink(next, "next")}
    </nav>`;
}

function renderBreadcrumbs(page, showProvenance) {
  return `
    <nav class="bf-breadcrumbs pc-breadcrumbs" aria-label="Breadcrumb">
      <ol class="bf-breadcrumbs-items">
        <li class="bf-breadcrumbs-item"><span>${escapeHtml(page.section)}</span></li>
        <li class="bf-breadcrumbs-item"><span aria-current="page">${escapeHtml(page.title)}</span></li>
        ${showProvenance ? `<li class="bf-breadcrumbs-item"><a href="${pageUrl("/demo/spec-028/provenance.json")}">Bundle provenance</a></li>` : ""}
      </ol>
    </nav>`;
}

function renderNavigationBrand() {
  return `
    <div class="bf-panel-header is-sticky is-navigation-brand">
      <div class="bf-top-navigation-logo is-canonical-tagged">
        <a class="bf-top-navigation-link" href="${preserveBundleVersion(pageUrl("/demo/"))}" aria-label="Baseline Foundry home">
          <span class="bf-top-navigation-logo-tag" aria-hidden="true">
            <img class="bf-top-navigation-logo-icon" src="${pageUrl("/demo/assets/canonical-mark.svg")}" alt="">
          </span>
          <span class="bf-top-navigation-logo-title">Baseline Foundry</span>
        </a>
      </div>
    </div>`;
}

function renderDrawerSections(currentPath) {
  return orderedCatalogSections()
    .map((section, index) => {
      const items = section.items
        .map(item => {
          const isCurrent = normalizePagePath(item.href) === currentPath;
          const currentAttr = isCurrent ? ' aria-current="page"' : "";
          return `
            <li class="bf-side-navigation-item">
              <a class="bf-side-navigation-link" href="${preserveBundleVersion(pageUrl(item.href))}"${currentAttr}>
                <span class="bf-side-navigation-label">${escapeHtml(item.title)}</span>
              </a>
            </li>`;
        })
        .join("");

      const groupAttributes = section.temporary
        ? 'class="bf-side-navigation-group pc-nav-temporary" data-page-chrome-temporary'
        : 'class="bf-side-navigation-group"';
      return `
        <section ${groupAttributes}>
          <div class="bf-side-navigation-group-header">
            ${index > 0 ? "<hr>" : ""}
            <h3 class="bf-side-navigation-heading">${escapeHtml(section.heading)}</h3>
          </div>
          ${section.note ? `<p class="pc-nav-note">${escapeHtml(section.note)}</p>` : ""}
          <ul class="bf-side-navigation-list">
            ${items}
          </ul>
        </section>`;
    })
    .join("");
}

function renderSwitch(kind, label) {
  return `
    <label class="bf-switch pc-switch">
      <input class="bf-switch-input" data-page-chrome-${kind}-toggle type="checkbox">
      <span class="bf-switch-slider" aria-hidden="true"></span>
      <span class="bf-switch-label">${escapeHtml(label)}</span>
    </label>`;
}

function renderSelect(kind, options, selectedValue, ariaLabel) {
  const optionMarkup = options
    .map(option => {
      const selectedAttr = option.value === selectedValue ? " selected" : "";
      return `<option value="${escapeHtml(option.value)}"${selectedAttr}>${escapeHtml(option.label)}</option>`;
    })
    .join("");

  return `
    <div class="bf-control pc-select-wrap">
      <span class="bf-field-boundary">
        <select data-page-chrome-${kind}-select aria-label="${escapeHtml(ariaLabel)}">
          ${optionMarkup}
        </select>
      </span>
    </div>`;
}

function normalizeControls(controls) {
  if (!controls) {
    return null;
  }

  // Spacing review pages declare their measurement paint, e.g.
  // data-page-measurement="bands guides"; only declared kinds get a switch.
  const measurement = (controls.measurement ?? document.body.dataset.pageMeasurement ?? "").split(/\s+/);

  return {
    showTone: controls.showTone !== false,
    showBaseline: controls.showBaseline !== false,
    showBands: measurement.includes("bands"),
    showGuides: measurement.includes("guides"),
    toneLabel: controls.toneLabel ?? "Dark theme",
    baselineLabel: controls.baselineLabel ?? "Baseline grid",
    versionOptions: controls.versionOptions ?? [],
    selectedVersion: controls.selectedVersion ?? controls.versionOptions?.[0]?.value ?? "",
    versionAriaLabel: controls.versionAriaLabel ?? "Bundle version",
    tierOptions: controls.tierOptions ?? [],
    selectedTier: controls.selectedTier ?? controls.tierOptions?.[0]?.value ?? "",
    tierAriaLabel: controls.tierAriaLabel ?? "Tier"
  };
}

// Measurement bands and guides are absolutely positioned paint. Their switch
// toggles one body class that hides .pc-measurement-band or
// .pc-measurement-guide, so no layout box moves. On by default, persisted.
function connectMeasurementToggle(footer, kind) {
  const toggle = footer?.querySelector(`[data-page-chrome-${kind}-toggle]`) ?? null;
  if (!(toggle instanceof HTMLInputElement)) {
    return null;
  }

  const sync = () => document.body.classList.toggle(`pc-hide-measurement-${kind}`, !toggle.checked);
  toggle.checked = readStoredMeasurement(kind) !== "off";
  toggle.addEventListener("change", () => {
    storeMeasurement(kind, toggle.checked);
    sync();
  });
  sync();
  return toggle;
}

export function ensureTargetId(target, prefix) {
  if (!target) {
    return null;
  }

  if (!target.id) {
    chromeId += 1;
    target.id = `${prefix}-${chromeId}`;
  }

  return target.id;
}

export function injectPageChrome(options = {}) {
  const currentPath = normalizePagePath(options.currentPath ?? window.location.pathname);
  const currentPage = findPageByPath(currentPath) ?? {
    title: options.pageTitle ?? document.title,
    section: options.sectionLabel ?? "Current page"
  };
  const controls = normalizeControls(options.controls);

  let contentWrapper = null;
  if (options.wrapBodyContent) {
    contentWrapper = document.createElement("div");
    contentWrapper.classList.add("pc-content", "bf-page");

    const nodesToMove = Array.from(document.body.childNodes).filter(node => {
      return !(node instanceof HTMLScriptElement);
    });

    for (const node of nodesToMove) {
      contentWrapper.appendChild(node);
    }
  }

  chromeId += 1;
  const navId = `page-chrome-nav-${chromeId}`;
  const controlsMarkup = controls
    ? `
        <div class="bf-cluster pc-controls">
          ${controls.showTone ? renderSwitch("tone", controls.toneLabel) : ""}
          ${controls.showBaseline ? renderSwitch("baseline", controls.baselineLabel) : ""}
          ${controls.showBands ? renderSwitch("bands", "Measurement bands") : ""}
          ${controls.showGuides ? renderSwitch("guides", "Measurement guides") : ""}
          ${controls.versionOptions.length > 0 ? renderSelect("version", controls.versionOptions, controls.selectedVersion, controls.versionAriaLabel) : ""}
          ${controls.tierOptions.length > 0 ? renderSelect("tier", controls.tierOptions, controls.selectedTier, controls.tierAriaLabel) : ""}
        </div>`
    : "";
  const sequenceMarkup = renderSequenceNavigation(currentPath);
  const breadcrumbsMarkup = renderBreadcrumbs(currentPage, Boolean(controls?.versionOptions.length));

  const nav = document.createElement("aside");
  nav.classList.add("pc-root", "pc-nav");
  nav.id = `${navId}-shell`;
  nav.setAttribute("aria-label", "Page navigation");
  nav.dataset.pageChrome = "true";
  nav.dataset.captureIgnore = "true";
  nav.dataset.baselineIgnore = "true";
  nav.innerHTML = `
    <div class="bf-side-navigation is-drawer-hidden" id="${navId}">
      <button class="bf-side-navigation-toggle" type="button" aria-controls="${navId}" aria-expanded="false">Pages</button>
      <div class="bf-side-navigation-overlay" aria-controls="${navId}" aria-hidden="true"></div>
      <nav class="bf-side-navigation-drawer" aria-label="Page list" aria-hidden="true">
        <div class="bf-side-navigation-drawer-chrome">
          <div class="bf-side-navigation-drawer-header">
            <button class="bf-side-navigation-toggle is-in-drawer" type="button" aria-controls="${navId}" aria-expanded="false">Close</button>
          </div>
        </div>
        <div class="bf-side-navigation-drawer-body">
          ${renderNavigationBrand()}
          <div class="bf-side-navigation-groups">
            ${renderDrawerSections(currentPath)}
          </div>
        </div>
      </nav>
    </div>`;

  const header = document.createElement("header");
  header.classList.add("pc-root", "pc-header");
  header.dataset.pageChrome = "true";
  header.dataset.captureIgnore = "true";
  header.dataset.baselineIgnore = "true";
  header.innerHTML = `
    <div class="pc-bar">
      ${breadcrumbsMarkup}
      ${sequenceMarkup}
    </div>`;

  const footer = controlsMarkup ? document.createElement("footer") : null;
  if (footer) {
    footer.classList.add("pc-root", "pc-footer");
    footer.dataset.pageChrome = "true";
    footer.dataset.captureIgnore = "true";
    footer.dataset.baselineIgnore = "true";
    footer.innerHTML = `<div class="pc-footer-bar">${controlsMarkup}</div>`;
  }

  document.body.insertBefore(header, document.body.firstChild);
  document.body.insertBefore(nav, header);
  restoreNavigationScroll(nav);
  // On narrow screens the catalog opens as a drawer; reveal the current page.
  for (const toggle of nav.querySelectorAll(".bf-side-navigation-toggle:not(.is-in-drawer)")) {
    toggle.addEventListener("click", () => requestAnimationFrame(() => requestAnimationFrame(() => revealCurrentInDrawer(nav))));
  }

  if (contentWrapper) {
    const firstScript = document.body.querySelector(":scope > script");
    document.body.insertBefore(contentWrapper, firstScript ?? null);
  }

  if (footer) {
    const firstScript = document.body.querySelector(":scope > script");
    document.body.insertBefore(footer, firstScript ?? null);
    const reserveFooter = () => {
      const rootRem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      document.body.style.setProperty("--pc-footer-block-size", `calc(${footer.getBoundingClientRect().height / rootRem}rem + var(--bf-baseline))`);
    };
    reserveFooter();
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(reserveFooter);
      observer.observe(footer);
      window.addEventListener("pagehide", () => observer.disconnect(), { once: true });
    }
  }

  const toneToggle = footer?.querySelector("[data-page-chrome-tone-toggle]") ?? null;
  const baselineToggle = footer?.querySelector("[data-page-chrome-baseline-toggle]") ?? null;
  const bandsToggle = connectMeasurementToggle(footer, "bands");
  const guidesToggle = connectMeasurementToggle(footer, "guides");
  const tierSelect = footer?.querySelector("[data-page-chrome-tier-select]") ?? null;
  const versionSelect = footer?.querySelector("[data-page-chrome-version-select]") ?? null;

  if (controls?.tierAriaLabel && tierSelect instanceof HTMLSelectElement) {
    tierSelect.setAttribute("aria-label", controls.tierAriaLabel);
  }

  return {
    baselineToggle,
    bandsToggle,
    contentWrapper,
    footer,
    guidesToggle,
    header,
    nav,
    root: nav,
    tierSelect,
    toneToggle,
    versionSelect
  };
}
