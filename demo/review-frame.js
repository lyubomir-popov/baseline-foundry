import { initBaselineGridToggles, initSideNavigations } from "../dist/index.js";
import { ensureTargetId, injectPageChrome } from "./page-chrome.js";
import { readStoredBaseline, readStoredTone, storeBaseline, storeTone } from "./page-chrome-storage.js";

const TIER_OPTIONS = [
  { value: "editorial", label: "Editorial" },
  { value: "documentation", label: "Docs" },
  { value: "app", label: "App" },
  { value: "os", label: "OS" }
];

function applyTone(tone) {
  // Product roots inside the page carry their own bf-theme, so they follow too.
  for (const root of [document.body, ...document.querySelectorAll(".pc-content .bf-theme")]) {
    root.classList.toggle("is-dark", tone === "dark");
    root.classList.toggle("is-light", tone === "light");
  }
  document.documentElement.style.colorScheme = tone;
}

// Frames a standalone spacing review page that picks its own bundle and tier
// roots. The frame adds navigation, tone, the baseline grid and any declared
// measurement switches; it never swaps the page's stylesheet. With
// `tierParam`, the Tier select reloads the page with ?tier=.
export function initReviewFrame({ tier = "editorial", tierParam = false } = {}) {
  document.body.classList.add("bf-theme", `bf-tier-${tier}`);
  const chrome = injectPageChrome({
    controls: {
      selectedTier: tier,
      showBaseline: true,
      showTone: true,
      tierAriaLabel: "Tier",
      tierOptions: tierParam ? TIER_OPTIONS : []
    },
    currentPath: window.location.pathname,
    wrapBodyContent: true
  });
  applyTone(readStoredTone() === "dark" ? "dark" : "light");
  initSideNavigations();

  const targetId = ensureTargetId(document.body, "review-page");
  if (chrome.baselineToggle instanceof HTMLInputElement && targetId) {
    chrome.baselineToggle.setAttribute("aria-controls", targetId);
    chrome.baselineToggle.dataset.baselineDefault = readStoredBaseline() ?? "on";
    initBaselineGridToggles({ toggleSelector: "[data-page-chrome-baseline-toggle][aria-controls]", defaultEnabled: true });
    chrome.baselineToggle.addEventListener("change", () => storeBaseline(chrome.baselineToggle.checked));
  }

  if (chrome.toneToggle instanceof HTMLInputElement) {
    chrome.toneToggle.checked = document.body.classList.contains("is-dark");
    chrome.toneToggle.addEventListener("change", () => {
      const tone = chrome.toneToggle.checked ? "dark" : "light";
      applyTone(tone);
      storeTone(tone);
      chrome.baselineToggle?.dispatchEvent(new Event("change"));
    });
  }

  if (chrome.tierSelect instanceof HTMLSelectElement) {
    chrome.tierSelect.addEventListener("change", () => {
      const url = new URL(window.location.href);
      url.searchParams.set("tier", chrome.tierSelect.value);
      window.location.assign(url);
    });
  }

  return chrome;
}
