import { verifyBreadcrumbParagraphLeading } from "./behavior/breadcrumb-paragraph.ts";
import { verifyCompactSurfaceContext } from "./behavior/compact-surface-context.ts";
import { verifySurfacePartGaps } from "./behavior/surface-part-gaps.ts";
import { verifyCellProviderContext } from "./behavior/cell-provider-context.ts";
import { verifyReviewFrame } from "./behavior/review-frame.ts";
import { verifySingleCharacterIndicators } from "./behavior/single-character-indicators.ts";
import { verifyDrawerElevation } from "./behavior/drawer-elevation.ts";
import { verifyProseLinkAlignment } from "./behavior/prose-link-alignment.ts";
import fs from "node:fs/promises";
import path from "node:path";
import { closeServer, createStaticServer, waitForFonts } from "./component-demo-shared.ts";
import { assert, disableDemoChromeHitTesting, openBrowser } from "./behavior/browser-helpers.ts";
import { verifyStaticNavigationIndicators } from "./behavior/static-navigation-chip-density.ts";
import {
  verifyContentCardGeometry,
  verifyInteractiveTables,
  verifyLinkedLogoAndStickyFooterGeometry,
  verifyPortedCompositionGeometry,
  verifyReducedNavigationAndTableOfContents,
  verifyRichListsAndTabSectionGeometry,
  verifySiteShellPrimitiveGeometry,
  verifySitesRecipeCompositions
} from "./behavior/ported-component-contracts.ts";

async function readAsideWidth(page: import("playwright").Page): Promise<number> {
  return page.locator(".bf-aside.is-pinned").evaluate(element => element.getBoundingClientRect().width);
}

async function readPseudoBorderBox(page: import("playwright").Page, selector: string, pseudoType: "after" | "before"): Promise<{ height: number; left: number; top: number; width: number }> {
  const session = await page.context().newCDPSession(page);
  try {
    const documentResult = await session.send("DOM.getDocument", { depth: -1, pierce: true }) as { root: { nodeId: number } };
    const queryResult = await session.send("DOM.querySelector", { nodeId: documentResult.root.nodeId, selector }) as { nodeId: number };
    assert(queryResult.nodeId > 0, `Expected ${selector} to resolve for ${pseudoType} geometry.`);
    const description = await session.send("DOM.describeNode", { depth: 1, nodeId: queryResult.nodeId, pierce: true }) as {
      node: { pseudoElements?: Array<{ nodeId: number; pseudoType: string }> };
    };
    const pseudo = description.node.pseudoElements?.find(candidate => candidate.pseudoType === pseudoType);
    assert(pseudo, `Expected ${selector}::${pseudoType} in Chromium's DOM tree.`);
    const boxResult = await session.send("DOM.getBoxModel", { nodeId: pseudo.nodeId }) as { model: { border: number[] } };
    const xs = boxResult.model.border.filter((_, index) => index % 2 === 0);
    const ys = boxResult.model.border.filter((_, index) => index % 2 === 1);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    return { height: Math.max(...ys) - top, left, top, width: Math.max(...xs) - left };
  } finally {
    await session.detach();
  }
}

async function verifyNativeNumberStepper(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 720 }
    });
    const runtimeErrors: string[] = [];
    page.on("pageerror", error => runtimeErrors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") runtimeErrors.push(message.text());
    });
    await page.goto(`${origin}/demo/spec/spacing-horizontal.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await page.waitForFunction(() => {
      const brandIcon = document.querySelector('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-icon');
      return Boolean(brandIcon?.complete && brandIcon.naturalWidth > 0);
    });
    assert(await page.locator(".pc-nav").count() === 1 && await page.locator(".pc-header").count() === 1 && await page.locator(".pc-footer").count() === 1, "Expected the horizontal audit to retain the shared page chrome and side navigation.");
    const overlay = page.locator("[data-spacing-keyline-debug]");
    const keylines = page.locator("[data-spacing-keyline]");
    assert(await overlay.count() === 1 && await keylines.count() === 3, "Expected the horizontal audit to install exactly one three-line keyline overlay.");
    const initialUpdateCount = Number(await overlay.getAttribute("data-spacing-keyline-update-count"));
    const initialKeylines = await keylines.evaluateAll(lines => lines.map(line => {
      const style = getComputedStyle(line);
      return {
        authoredLeft: (line as HTMLElement).style.left,
        authoredWidth: (line as HTMLElement).style.width,
        color: style.backgroundColor,
        left: style.left,
        opacity: style.opacity,
        width: style.width
      };
    }));
    assert(initialKeylines.every(line => line.opacity === "0.5" && line.width === "1px" && line.authoredWidth === "0.0625rem" && line.authoredLeft.endsWith("rem")), "Expected every spacing keyline to use rem-authored geometry and resolve to one CSS pixel at the default root size with 50% opacity.");
    assert(initialKeylines.map(line => line.color).join("|") === "rgb(255, 0, 0)|rgb(0, 128, 0)|rgb(0, 0, 255)", "Expected one-rem, field-text, and disclosure-label keylines to remain red, green, and blue.");
    const alignmentGeometry = await page.evaluate(`(() => {
      const number = value => Number.parseFloat(value) || 0;
      const box = selector => {
        const element = document.querySelector(selector);
        if (!element) throw new Error("Missing spacing-audit element: " + selector);
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return { left: rect.left, top: rect.top, width: rect.width, paddingLeft: number(style.paddingLeft), gap: number(style.gap) };
      };
      const pseudo = (selector, name = "::before") => {
        const element = document.querySelector(selector);
        if (!element) throw new Error("Missing spacing-audit pseudo host: " + selector);
        const style = getComputedStyle(element, name);
        return { left: number(style.left), top: number(style.top), width: number(style.width), height: number(style.height) };
      };
      const iconLabelStart = selector => {
        const host = box(selector);
        const icon = pseudo(selector);
        return host.left + host.paddingLeft + icon.width + host.gap;
      };
      const textStart = selector => {
        const element = document.querySelector(selector);
        if (!element) throw new Error("Missing spacing-audit text host: " + selector);
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node && !node.textContent.trim()) node = walker.nextNode();
        if (!node) throw new Error("Missing spacing-audit text: " + selector);
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect().left;
      };
      const radio = box(".bf-radio-label");
      const radioOuter = pseudo(".bf-radio-label");
      // The dot is the outer circle's own centre, left by an inset ring.
      const ringProbe = document.createElement("i");
      ringProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-radio-ring-size)";
      document.querySelector(".bf-radio-label").append(ringProbe);
      const ring = ringProbe.getBoundingClientRect().width;
      ringProbe.remove();
      const radioDot = { left: radioOuter.left + ring, top: radioOuter.top + ring, width: radioOuter.width - (ring * 2), height: radioOuter.height - (ring * 2) };
      const radioAfterWidth = number(getComputedStyle(document.querySelector(".bf-radio-label"), "::after").width);
      const ringStep = number(getComputedStyle(document.documentElement).fontSize) * 0.125;
      const borderProbe = document.createElement("i");
      borderProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-border-width);block-size:1px";
      document.body.append(borderProbe);
      const paintedBorderWidth = borderProbe.getBoundingClientRect().width;
      borderProbe.remove();
      const checkbox = box(".bf-checkbox-label");
      const checkboxOuter = pseudo(".bf-checkbox-label");
      const checkboxCheck = pseudo(".bf-checkbox-label", "::after");
      const prose = box(".bf-prose ul > li");
      const proseDot = pseudo(".bf-prose ul > li");
      const markCenter = selector => {
        const host = box(selector);
        const mark = pseudo(selector);
        return host.left + mark.left + (mark.width / 2);
      };
      const page = box("main.bf-page");
      const panelCopy = document.querySelector(".bf-panel-content p");
      const panelRoot = panelCopy?.closest(".bf-panel");
      const panelContentInset = panelRoot ? Number.parseFloat(getComputedStyle(panelRoot).paddingInlineStart) || 0 : 0;
      const actionProbe = document.createElement("i");
      actionProbe.style.cssText = "inline-size:var(--bf-component-inline-inset-action);position:absolute;visibility:hidden";
      document.body.append(actionProbe);
      const actionInset = actionProbe.getBoundingClientRect().width;
      actionProbe.remove();
      const brandIcon = document.querySelector('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-icon');
      const red = document.querySelector("[data-spacing-keyline='action-inset']");
      const green = document.querySelector("[data-spacing-keyline='field-text-start']");
      const blue = document.querySelector("[data-spacing-keyline='disclosure-label-start']");
      if (!red || !green || !blue) throw new Error("Missing a spacing debug keyline.");
      return {
        proseDotCenter: prose.left + proseDot.left + (proseDot.width / 2),
        radioCenter: radio.left + radioOuter.left + (radioOuter.width / 2),
        radioDotCenterX: radio.left + radioDot.left + (radioDot.width / 2),
        radioCenterY: radio.top + radioOuter.top + (radioOuter.height / 2),
        radioDotCenterY: radio.top + radioDot.top + (radioDot.height / 2),
        radioDotWidth: radioDot.width,
        borderWidth: paintedBorderWidth,
        expectedRadioDotWidth: radioOuter.width - (2 * Math.round(((radioOuter.width - (radioOuter.width * 0.375) - paintedBorderWidth) / 2) / ringStep) * ringStep),
        radioAfterWidth,
        checkboxCenter: checkbox.left + checkboxOuter.left + (checkboxOuter.width / 2),
        checkboxCenterY: checkbox.top + checkboxOuter.top + (checkboxOuter.height / 2),
        checkboxCheckCenterY: checkbox.top + checkboxCheck.top + (checkboxCheck.height / 2),
        leadingMarkCenters: [".bf-prose ul > li", ".bf-list-item.is-ticked", ".bf-list-item.is-crossed", ".bf-checkbox-label", ".bf-radio-label"].map(markCenter),
        markedTextStarts: [".bf-prose ul > li", ".bf-prose ol > li", ".bf-list-item.is-ticked", ".bf-list-item.is-crossed", ".bf-checkbox-label", ".bf-radio-label", ".bf-validation-message"].map(textStart),
        fieldTextStarts: [".bf-table td", ".bf-status-label"].map(textStart),
        commandTextStarts: [".bf-button", ".bf-chip", ".bf-chip.is-borderless", ".bf-segmented-control-button", ".bf-tabs-link", ".bf-pagination-link"].map(textStart),
        accordionStart: iconLabelStart(".bf-accordion-tab"),
        listTreeStart: iconLabelStart(".bf-list-tree-toggle"),
        treeChildStart: textStart(".bf-list-tree .bf-list-tree .bf-list-tree-link"),
        brandTagStart: box('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-tag').left,
        brandTagWidth: box('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-tag').width,
        brandTagGap: textStart('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-title') - box('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-tag').left - box('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-tag').width,
        brandTitle: textStart('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-title'),
        brandIconLoaded: Boolean(brandIcon?.complete && brandIcon.naturalWidth > 0),
        sideNavigationPlainStart: textStart('section[aria-labelledby="horizontal-icon-navigation"] .bf-side-navigation-link'),
        sideNavigationDisclosureStart: textStart('section[aria-labelledby="horizontal-icon-navigation"] .bf-side-navigation-accordion-button'),
        tableOfContentsHeadingStart: textStart(".bf-table-of-contents-heading"),
        tableOfContentsLinkStart: textStart(".bf-table-of-contents-link"),
        notificationStart: box(".bf-notification-title").left,
        panelStart: box(".bf-panel-content p").left,
        expectedPanelStart: panelRoot ? panelRoot.getBoundingClientRect().left + panelContentInset : page.left,
        redStart: red.getBoundingClientRect().left,
        greenStart: green.getBoundingClientRect().left,
        blueStart: blue.getBoundingClientRect().left,
        expectedRedStart: page.left + page.paddingLeft + actionInset
      };
    })()`);
    assert(Math.max(...alignmentGeometry.leadingMarkCenters) - Math.min(...alignmentGeometry.leadingMarkCenters) < 0.51, "Expected prose-list, state-list, checkbox, and radio marks to share one leading-mark centre.");
    assert(Math.abs(alignmentGeometry.radioDotCenterX - alignmentGeometry.radioCenter) < 0.01 && Math.abs(alignmentGeometry.radioDotCenterY - alignmentGeometry.radioCenterY) < 0.01, "Expected the radio inner dot to be concentric with the outer circle.");
    assert(Math.abs(alignmentGeometry.radioDotWidth - alignmentGeometry.expectedRadioDotWidth) < 0.01 && alignmentGeometry.radioAfterWidth === 0, "Expected the radio inner dot to be the outer circle's own centre, left by a whole 0.125rem ring, with no separate dot box.");
    assert(Math.abs(alignmentGeometry.checkboxCenterY - alignmentGeometry.checkboxCheckCenterY) <= alignmentGeometry.borderWidth * 0.5, "Expected the checkbox check to sit optically within half a scalable border unit of the outer-box centre.");
    // SP-17 small-box check: boxes of 14px and smaller shrink the check by
    // their shortfall from 1rem; larger boxes keep the original geometry.
    const checkSizes = await page.evaluate(() => {
      const label = document.querySelector<HTMLElement>(".bf-checkbox-label")!;
      const host = label.parentElement!;
      const rows = [12, 14, 14.015625, 15, 16, 18].map(size => {
        host.style.setProperty("--bf-control-visual-size", `${size}px`);
        const style = getComputedStyle(label, "::after");
        return { size, width: Number.parseFloat(style.width), height: Number.parseFloat(style.height), left: Number.parseFloat(style.left) };
      });
      host.style.removeProperty("--bf-control-visual-size");
      return rows;
    });
    const checkMismatch = checkSizes.filter(({ size, width, height, left }) => {
      const shrink = size <= 14 ? 16 - size : 0;
      // Layout snaps to 1/64px.
      return Math.abs(width - (size * 0.6 - shrink * 0.55)) > 0.02 || Math.abs(height - (size * 0.35 - shrink * 0.25)) > 0.02 || Math.abs(left - (size * 0.2 + shrink * 0.275)) > 0.02;
    });
    assert(!checkMismatch.length, `Expected the checkbox check to shrink only in boxes of 14px and smaller and keep its original geometry above; got ${JSON.stringify(checkMismatch)}.`);
    assert(alignmentGeometry.markedTextStarts.every(start => Math.abs(start - alignmentGeometry.blueStart) < 0.51), `Expected prose-list, list-row, checkbox, and radio text to share the blue continuation keyline: ${JSON.stringify({ starts: alignmentGeometry.markedTextStarts, blue: alignmentGeometry.blueStart })}.`);
    assert(alignmentGeometry.fieldTextStarts.every(start => Math.abs(start - alignmentGeometry.greenStart) < 0.51), "Expected table-cell and status-label text to share the green field-inset keyline.");
    assert(alignmentGeometry.commandTextStarts.every(start => Math.abs(start - alignmentGeometry.redStart) < 0.51), `Expected button, chip, segmented-control, tab, and pagination text to share the red Action keyline: ${JSON.stringify({ starts: alignmentGeometry.commandTextStarts, red: alignmentGeometry.redStart })}.`);
    assert(alignmentGeometry.brandIconLoaded && alignmentGeometry.brandTitle > alignmentGeometry.brandTagStart, `Expected the imported tagged brand asset and Baseline Foundry wordmark to render as one primary-navigation logo; got ${JSON.stringify(alignmentGeometry)}.`);
    const continuationStarts = [alignmentGeometry.accordionStart, alignmentGeometry.listTreeStart, alignmentGeometry.treeChildStart, alignmentGeometry.tableOfContentsHeadingStart, alignmentGeometry.tableOfContentsLinkStart, alignmentGeometry.notificationStart];
    assert(Math.max(...continuationStarts) - Math.min(...continuationStarts) < 0.51, `Expected accordion, list-tree disclosure/child, table of contents, and notification to share one continuation inset; got ${JSON.stringify({ continuationStarts, alignmentGeometry })}.`);
    assert(Math.abs(alignmentGeometry.brandTitle - alignmentGeometry.sideNavigationPlainStart) < 0.51, `Expected the tagged brand wordmark to continue the SideNavigation label keyline while preserving the tag-to-title offset; got ${JSON.stringify(alignmentGeometry)}.`);
    assert(Math.abs(alignmentGeometry.brandTitle - alignmentGeometry.brandTagStart - alignmentGeometry.brandTagWidth - alignmentGeometry.brandTagGap) < 0.51 && Math.abs(alignmentGeometry.brandTagWidth - 22) < 0.51 && Math.abs(alignmentGeometry.brandTagGap - 4) < 0.51, `Expected the navigation brand's existing 22px tag and 4px wordmark gap to remain intact; got ${JSON.stringify(alignmentGeometry)}.`);
    assert(Math.abs(alignmentGeometry.panelStart - alignmentGeometry.expectedPanelStart) < 0.51, `Expected panel copy to start at the responsive page gutter; got ${JSON.stringify(alignmentGeometry)}.`);
    assert(Math.abs(alignmentGeometry.sideNavigationPlainStart - alignmentGeometry.sideNavigationDisclosureStart) < 0.51, `Expected plain and disclosure SideNavigation rows to share their panel-owned label keyline; got ${JSON.stringify(alignmentGeometry)}.`);
    assert(Math.abs(alignmentGeometry.redStart - alignmentGeometry.expectedRedStart) < 0.51, "Expected the red audit keyline to represent the active tier Action inset.");
    const tierSelect = page.getByLabel("Tier", { exact: true });
    const toneToggle = page.locator("[data-page-chrome-tone-toggle]");
    const number = page.locator('input[type="number"]').first();
    const select = page.locator("select").first();
    await number.evaluate(element => {
      element.style.textAlign = "right";
      element.value = "123456789";
    });
    for (const tone of ["light", "dark"] as const) {
      const wantsDark = tone === "dark";
      if (await toneToggle.isChecked() !== wantsDark) {
        await toneToggle.setChecked(wantsDark, { force: true });
      }
      await page.waitForFunction(expectedDark => document.body.classList.contains("is-dark") === expectedDark, wantsDark);
      for (const tier of ["editorial", "documentation", "app", "os"] as const) {
        await tierSelect.selectOption(tier);
        await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
        await page.waitForTimeout(50);
        const matrix = await page.evaluate(`(() => {
          const textStart = selector => {
            const element = document.querySelector(selector);
            if (!element) throw new Error("Missing spacing matrix element: " + selector + ".");
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            let node = walker.nextNode();
            while (node && !node.textContent?.trim()) node = walker.nextNode();
            if (!node) throw new Error("Missing spacing matrix text: " + selector + ".");
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getBoundingClientRect().left;
          };
          const line = name => {
            const element = document.querySelector("[data-spacing-keyline='" + name + "']");
            if (!element) throw new Error("Missing spacing matrix keyline: " + name + ".");
            return element.getBoundingClientRect().left;
          };
          const markCenter = selector => {
            const element = document.querySelector(selector);
            if (!element) throw new Error("Missing spacing matrix mark: " + selector + ".");
            const host = element.getBoundingClientRect();
            const mark = getComputedStyle(element, "::before");
            return host.left + Number.parseFloat(mark.left) + (Number.parseFloat(mark.width) / 2);
          };
          const numberStyle = getComputedStyle(document.querySelector('input[type="number"]'));
          const numberField = document.querySelector('input[type="number"]');
          const brandTag = document.querySelector('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-tag').getBoundingClientRect();
          const brandTitleStart = textStart('section[aria-label="Branded primary side navigation"] .bf-top-navigation-logo-title');
          const panelCopy = document.querySelector(".bf-panel-content p");
          const panelRoot = panelCopy?.closest(".bf-panel");
          const panelStyle = panelRoot ? getComputedStyle(panelRoot) : null;
          const panelInset = Number.parseFloat(panelStyle?.paddingInlineStart || "0") || 0;
          const pageMarginProbe = document.createElement("i");
          pageMarginProbe.style.cssText = "inline-size:var(--bf-page-margin);position:absolute;visibility:hidden";
          document.body.append(pageMarginProbe);
          const pageMargin = pageMarginProbe.getBoundingClientRect().width;
          pageMarginProbe.remove();
          const disclosureTranslation = selector => {
            const element = document.querySelector(selector);
            if (!element) throw new Error("Missing spacing matrix disclosure: " + selector + ".");
            const matrix = new DOMMatrixReadOnly(getComputedStyle(element, "::before").transform);
            return { x: matrix.m41, y: matrix.m42 };
          };
          return {
            action: [".bf-button", ".bf-chip", ".bf-chip.is-borderless", ".bf-segmented-control-button", ".bf-tabs-link", ".bf-pagination-link"].map(textStart),
            panelContent: {
              textStart: textStart(".bf-panel-content p"),
              expectedStart: panelRoot ? panelRoot.getBoundingClientRect().left + panelInset : null,
              selectedInset: panelInset,
              pageMargin
            },
            continuation: [
              textStart(".bf-accordion-tab"),
              textStart(".bf-list-tree-toggle"),
              textStart(".bf-list-tree .bf-list-tree .bf-list-tree-link"),
              textStart(".bf-table-of-contents-heading"),
              textStart(".bf-table-of-contents-link"),
              document.querySelector(".bf-notification-title").getBoundingClientRect().left
            ],
            brand: { titleStart: brandTitleStart, tagStart: brandTag.left, tagWidth: brandTag.width, tagGap: brandTitleStart - brandTag.left - brandTag.width },
            sideNavigation: [
              textStart('section[aria-labelledby="horizontal-icon-navigation"] .bf-side-navigation-link'),
              textStart('section[aria-labelledby="horizontal-icon-navigation"] .bf-side-navigation-accordion-button')
            ],
            field: [".bf-table td", ".bf-status-label"].map(textStart),
            keylines: { action: line("action-inset"), field: line("field-text-start"), continuation: line("disclosure-label-start") },
            markCenters: [".bf-prose ul > li", ".bf-list-item.is-ticked", ".bf-list-item.is-crossed", ".bf-checkbox-label", ".bf-radio-label"].map(markCenter),
            numberInput: {
              appearance: numberStyle.appearance,
              backgroundImage: numberStyle.backgroundImage,
              rightAligned: numberStyle.textAlign === "right",
              value: numberField.value
            },
            disclosureTranslations: [".bf-accordion-tab", ".bf-list-tree-toggle"].map(disclosureTranslation)
          };
        })()`);
        assert(matrix.action.every(start => Math.abs(start - matrix.keylines.action) < 0.51), `Expected ${tier}/${tone} action copy to share the action inset: ${JSON.stringify(matrix)}.`);
        assert(matrix.panelContent.expectedStart !== null && Math.abs(matrix.panelContent.textStart - matrix.panelContent.expectedStart) < 0.51 && Math.abs(matrix.panelContent.selectedInset - matrix.panelContent.pageMargin) < 0.51, `Expected ${tier}/${tone} panel content to use the responsive page gutter: ${JSON.stringify(matrix.panelContent)}.`);
        assert(matrix.field.every(start => Math.abs(start - matrix.keylines.field) < 0.51), `Expected ${tier}/${tone} field copy to share the field inset: ${JSON.stringify(matrix)}.`);
        assert(matrix.continuation.every(start => Math.abs(start - matrix.keylines.continuation) < 0.51), `Expected ${tier}/${tone} disclosure, list-tree, table-of-contents, and notification copy to share the continuation inset: ${JSON.stringify(matrix)}.`);
        assert(Math.max(...matrix.sideNavigation) - Math.min(...matrix.sideNavigation) < 0.51, `Expected ${tier}/${tone} SideNavigation rows to share the panel label keyline: ${JSON.stringify(matrix)}.`);
        assert(Math.abs(matrix.brand.titleStart - matrix.sideNavigation[0]) < 0.51 && Math.abs(matrix.brand.tagWidth - 22) < 0.51 && Math.abs(matrix.brand.tagGap - 4) < 0.51, `Expected ${tier}/${tone} navigation wordmark to share the label keyline while retaining the 22px tag and 4px gap: ${JSON.stringify(matrix.brand)}.`);
        assert(Math.max(...matrix.markCenters) - Math.min(...matrix.markCenters) < 0.51, `Expected ${tier}/${tone} leading marks to share one centre: ${JSON.stringify(matrix.markCenters)}.`);
        assert(matrix.numberInput.appearance === "auto" && matrix.numberInput.backgroundImage === "none", `Expected ${tier}/${tone} number input to retain its native pointer-accessible spinner: ${JSON.stringify(matrix.numberInput)}.`);
        assert(matrix.numberInput.rightAligned && matrix.numberInput.value === "123456789", `Expected ${tier}/${tone} number input to retain right-aligned numeric copy: ${JSON.stringify(matrix.numberInput)}.`);
        assert(matrix.disclosureTranslations.every(({ x, y }) => Math.abs(x) <= 0.01 && Math.abs(y) <= 0.01), `Expected ${tier}/${tone} accordion and list-tree chevrons not to inherit an optical translation: ${JSON.stringify(matrix.disclosureTranslations)}.`);
      }
    }
    const initialTier = await tierSelect.inputValue();
    const nextTier = initialTier === "editorial" ? "documentation" : "editorial";
    await tierSelect.selectOption(nextTier);
    await page.waitForSelector(`body.bf-tier-${nextTier}`);
    await page.waitForTimeout(50);
    const tierKeylines = await keylines.evaluateAll(lines => lines.map(line => ({ authored: (line as HTMLElement).style.left, computed: getComputedStyle(line).left })));
    const tierUpdateCount = Number(await overlay.getAttribute("data-spacing-keyline-update-count"));
    assert(tierUpdateCount > initialUpdateCount && tierKeylines.every(left => left.authored.endsWith("rem") && left.computed.endsWith("px")), "Expected rem-authored spacing keylines to refresh after a tier change.");
    await page.setViewportSize({ width: 1200, height: 720 });
    await page.waitForTimeout(50);
    const resizedKeylines = await keylines.evaluateAll(lines => lines.map(line => ({ authored: (line as HTMLElement).style.left, computed: getComputedStyle(line).left })));
    const resizedUpdateCount = Number(await overlay.getAttribute("data-spacing-keyline-update-count"));
    assert(resizedUpdateCount > tierUpdateCount && resizedKeylines.every(left => left.authored.endsWith("rem") && left.computed.endsWith("px")), "Expected rem-authored spacing keylines to refresh after a viewport resize.");
    const box = await number.boundingBox();
    assert(box, "Expected the horizontal spacing audit to expose a measurable numeric field.");
    const [numberGeometry, selectGeometry] = await Promise.all([
      number.evaluate(element => ({
        appearance: getComputedStyle(element).appearance,
        backgroundImage: getComputedStyle(element).backgroundImage
      })),
      select.evaluate(element => {
        const style = getComputedStyle(element);
        return {
          backgroundPosition: style.backgroundPosition,
          backgroundSize: style.backgroundSize,
          overflow: style.overflow,
          paddingInlineEnd: style.paddingInlineEnd,
          textOverflow: style.textOverflow,
          whiteSpace: style.whiteSpace
        };
      })
    ]);
    assert(numberGeometry.appearance === "auto" && numberGeometry.backgroundImage === "none", `Expected the number field to expose the browser-owned spinner without inert replacement artwork; got ${JSON.stringify(numberGeometry)}.`);
    assert(["hidden", "clip"].includes(selectGeometry.overflow) && selectGeometry.textOverflow === "ellipsis" && selectGeometry.whiteSpace === "nowrap", `Expected constrained selects to truncate before their trailing chevron; got ${JSON.stringify(selectGeometry)}.`);
    const boundaryGeometry = await page.evaluate(() => {
      const native = document.querySelector<HTMLInputElement>('input[type="number"]');
      const owner = native?.closest<HTMLElement>(".bf-field-boundary");
      const select = document.querySelector<HTMLSelectElement>("select");
      const selectOwner = select?.closest<HTMLElement>(".bf-field-boundary");
      if (!native || !owner || !select || !selectOwner) throw new Error("Missing native field boundary specimens.");
      const nativeStyles = getComputedStyle(native);
      const ownerStyles = getComputedStyle(owner);
      const overlayStyles = getComputedStyle(owner, "::after");
      return {
        nativeBorderWidths: [nativeStyles.borderBlockStartWidth, nativeStyles.borderBlockEndWidth, nativeStyles.borderInlineStartWidth, nativeStyles.borderInlineEndWidth],
        nativeMarginBlockEnd: Number.parseFloat(nativeStyles.marginBlockEnd),
        ownerMarginBlockEnd: Number.parseFloat(ownerStyles.marginBlockEnd),
        overlayInsets: [overlayStyles.insetBlockStart, overlayStyles.insetBlockEnd, overlayStyles.insetInlineStart, overlayStyles.insetInlineEnd],
        overlayPointerEvents: overlayStyles.pointerEvents,
        overlayPosition: overlayStyles.position,
        ownerHeight: owner.getBoundingClientRect().height,
        nativeHeight: native.getBoundingClientRect().height,
        selectOwnerHeight: selectOwner.getBoundingClientRect().height,
        selectHeight: select.getBoundingClientRect().height
      };
    });
    assert(boundaryGeometry.nativeBorderWidths.every(width => width === "0px") && boundaryGeometry.nativeMarginBlockEnd === 0 && boundaryGeometry.ownerMarginBlockEnd > 0, `Expected the named field boundary, rather than the replaced native element, to own paint and row compensation: ${JSON.stringify(boundaryGeometry)}.`);
    assert(boundaryGeometry.overlayInsets.every(inset => inset === "0px") && boundaryGeometry.overlayPointerEvents === "none" && boundaryGeometry.overlayPosition === "absolute", `Expected the field stroke to use a non-intercepting automatic last-child overlay: ${JSON.stringify(boundaryGeometry)}.`);
    assert(Math.abs(boundaryGeometry.ownerHeight - boundaryGeometry.nativeHeight) <= 0.1 && Math.abs(boundaryGeometry.selectOwnerHeight - boundaryGeometry.selectHeight) <= 0.1, `Expected native fields and their paint owners to share exact visible bounds: ${JSON.stringify(boundaryGeometry)}.`);
    await number.focus();
    const focusedFieldPaint = await number.evaluate(element => {
      const owner = element.closest<HTMLElement>(".bf-field-boundary");
      if (!owner) throw new Error("Missing focused number field owner.");
      return {
        nativeOutline: getComputedStyle(element).outlineStyle,
        ownerPaint: getComputedStyle(owner, "::after").boxShadow
      };
    });
    assert(focusedFieldPaint.nativeOutline === "none" && focusedFieldPaint.ownerPaint.includes("inset"), `Expected keyboard focus to relay to an inward field overlay that remains visible inside clipping parents without adding native layout paint: ${JSON.stringify(focusedFieldPaint)}.`);
    await page.emulateMedia({ forcedColors: "active" });
    const forcedFieldPaint = await number.evaluate(element => {
      const owner = element.closest<HTMLElement>(".bf-field-boundary");
      if (!owner) throw new Error("Missing forced-colour number field owner.");
      // Live declaration: it reflects the blurred state after blur().
      const overlay = getComputedStyle(owner, "::after");
      const focused = {
        boundaryWidth: Number.parseFloat(overlay.borderBlockEndWidth),
        focusOffset: Number.parseFloat(overlay.outlineOffset),
        focusStyle: overlay.outlineStyle,
        focusWidth: Number.parseFloat(overlay.outlineWidth),
        pointerEvents: overlay.pointerEvents
      };
      element.blur();
      return { ...focused, blurredBoundaryStyle: overlay.borderBlockEndStyle, blurredBoundaryWidth: Number.parseFloat(overlay.borderBlockEndWidth) };
    });
    // SP-17: the 2px inset system ring replaces the one-sided rule while focused.
    assert(forcedFieldPaint.focusStyle === "solid" && forcedFieldPaint.focusWidth === 2 && forcedFieldPaint.focusOffset === -2 && forcedFieldPaint.boundaryWidth === 0 && forcedFieldPaint.pointerEvents === "none" && forcedFieldPaint.blurredBoundaryStyle === "solid" && forcedFieldPaint.blurredBoundaryWidth > 0, `Expected the forced-colours inset focus ring to replace the one-sided field rule inside clipping parents, and the rule to return on blur: ${JSON.stringify(forcedFieldPaint)}.`);
    await page.emulateMedia({ forcedColors: "none" });
    const textareaResize = await page.locator("textarea").evaluate(element => {
      const owner = element.closest<HTMLElement>(".bf-field-boundary");
      if (!owner) throw new Error("Missing textarea field owner.");
      const before = owner.getBoundingClientRect().height;
      element.style.blockSize = `${element.getBoundingClientRect().height + 32}px`;
      return {
        before,
        after: owner.getBoundingClientRect().height,
        nativeAfter: element.getBoundingClientRect().height,
        resize: getComputedStyle(element).resize
      };
    });
    assert(textareaResize.resize === "vertical" && textareaResize.after > textareaResize.before + 31 && Math.abs(textareaResize.after - textareaResize.nativeAfter) <= 0.1, `Expected textarea resizing to remain native while its boundary follows the visible box: ${JSON.stringify(textareaResize)}.`);
    const rtlTrailingGeometry = await page.evaluate(() => {
      const field = document.querySelector<HTMLSelectElement>("select");
      if (!field) throw new Error("Missing RTL select artwork specimen.");
      field.parentElement!.dir = "rtl";
      const style = getComputedStyle(field);
      return {
        backgroundPosition: style.backgroundPosition,
        paddingInlineEnd: Number.parseFloat(style.paddingInlineEnd),
        paddingLeft: Number.parseFloat(style.paddingLeft),
        paddingRight: Number.parseFloat(style.paddingRight)
      };
    });
    assert(rtlTrailingGeometry.backgroundPosition.startsWith(`${rtlTrailingGeometry.paddingRight}px `) && Math.abs(rtlTrailingGeometry.paddingInlineEnd - rtlTrailingGeometry.paddingLeft) < 0.01 && rtlTrailingGeometry.paddingInlineEnd > rtlTrailingGeometry.paddingRight, `Expected select artwork plus its reserved canvas to follow logical inline-end in RTL: ${JSON.stringify(rtlTrailingGeometry)}.`);
    const nestedLtrTrailingGeometry = await page.evaluate(() => {
      const field = document.querySelector<HTMLSelectElement>("select");
      if (!field) throw new Error("Missing nested LTR select artwork specimen.");
      field.dir = "ltr";
      const style = getComputedStyle(field);
      return {
        backgroundPosition: style.backgroundPosition,
        paddingInlineEnd: Number.parseFloat(style.paddingInlineEnd),
        paddingLeft: Number.parseFloat(style.paddingLeft),
        paddingRight: Number.parseFloat(style.paddingRight)
      };
    });
    assert(nestedLtrTrailingGeometry.backgroundPosition.startsWith("calc(100%") && Math.abs(nestedLtrTrailingGeometry.paddingInlineEnd - nestedLtrTrailingGeometry.paddingRight) < 0.01 && nestedLtrTrailingGeometry.paddingInlineEnd > nestedLtrTrailingGeometry.paddingLeft, `Expected an explicit LTR select inside RTL to restore physical-right trailing artwork: ${JSON.stringify(nestedLtrTrailingGeometry)}.`);
    await page.evaluate(() => {
      const selectField = document.querySelector<HTMLElement>("select");
      selectField?.removeAttribute("dir");
      selectField?.parentElement?.removeAttribute("dir");
    });
    const originalValue = await number.inputValue();
    const pointerBox = await number.boundingBox();
    assert(pointerBox, "Expected a measurable number input for pointer-stepper verification.");
    await page.mouse.click(pointerBox.x + pointerBox.width - 14, pointerBox.y + (pointerBox.height * 0.25));
    assert(await number.inputValue() === String(Number(originalValue) + 1), "Expected the visible upper number-stepper target to increment the field by pointer.");
    await page.mouse.click(pointerBox.x + pointerBox.width - 14, pointerBox.y + (pointerBox.height * 0.75));
    assert(await number.inputValue() === originalValue, "Expected the visible lower number-stepper target to decrement the field by pointer.");
    const enlargedGeometry = await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
      window.dispatchEvent(new Event("resize"));
      const radioLabel = document.querySelector<HTMLElement>(".bf-radio-label");
      const red = document.querySelector<HTMLElement>("[data-spacing-keyline='action-inset']");
      const pageElement = document.querySelector<HTMLElement>("main.bf-page");
      if (!radioLabel || !red || !pageElement) throw new Error("Missing enlarged-root spacing specimen.");
      const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const radioOuter = getComputedStyle(radioLabel, "::before");
      const ringProbe = document.createElement("i");
      ringProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-radio-ring-size)";
      radioLabel.append(ringProbe);
      const ring = ringProbe.getBoundingClientRect().width;
      ringProbe.remove();
      const actionProbe = document.createElement("i");
      actionProbe.style.cssText = "inline-size:var(--bf-component-inline-inset-action);block-size:var(--bf-border-width);position:absolute;visibility:hidden";
      pageElement.append(actionProbe);
      const actionInset = actionProbe.getBoundingClientRect().width;
      const paintedBorderWidth = actionProbe.getBoundingClientRect().height;
      actionProbe.remove();
      return {
        rootSize,
        borderWidth: paintedBorderWidth,
        lineWidth: Number.parseFloat(getComputedStyle(red).width),
        lineAuthoredWidth: red.style.width,
        lineAuthoredLeft: red.style.left,
        redStart: red.getBoundingClientRect().left,
        expectedRedStart: pageElement.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(pageElement).paddingInlineStart) + actionInset,
        radioOuterWidth: Number.parseFloat(radioOuter.width),
        radioDotWidth: Number.parseFloat(radioOuter.width) - (ring * 2),
        radioOuterLeft: Number.parseFloat(radioOuter.left),
        radioDotLeft: Number.parseFloat(radioOuter.left) + ring,
        chromePresent: Boolean(document.querySelector(".pc-nav") && document.querySelector(".pc-header") && document.querySelector(".pc-footer"))
      };
    });
    assert(Math.abs(enlargedGeometry.rootSize - 32) < 0.01, `Expected the enlarged-root audit to resolve to twice the default root size; got ${enlargedGeometry.rootSize}.`);
    assert(Math.abs(enlargedGeometry.borderWidth - 2) < 0.01 && Math.abs(enlargedGeometry.lineWidth - 2) < 0.01, `Expected borders and overlay keylines to scale together from their 0.0625rem source length; got ${JSON.stringify(enlargedGeometry)}.`);
    assert(enlargedGeometry.lineAuthoredWidth === "0.0625rem" && enlargedGeometry.lineAuthoredLeft.endsWith("rem"), "Expected the enlarged overlay to retain rem-authored width and position values.");
    assert(Math.abs(enlargedGeometry.redStart - enlargedGeometry.expectedRedStart) < 0.51, "Expected the red audit keyline to retain the active Action inset after root enlargement.");
    const enlargedRadioCenterShift = (enlargedGeometry.radioOuterLeft + (enlargedGeometry.radioOuterWidth / 2)) - (enlargedGeometry.radioDotLeft + (enlargedGeometry.radioDotWidth / 2));
    const enlargedRingStep = enlargedGeometry.rootSize * 0.125;
    const expectedEnlargedDot = enlargedGeometry.radioOuterWidth - (2 * Math.round(((enlargedGeometry.radioOuterWidth - (enlargedGeometry.radioOuterWidth * 0.375) - enlargedGeometry.borderWidth) / 2) / enlargedRingStep) * enlargedRingStep);
    assert(Math.abs(enlargedGeometry.radioDotWidth - expectedEnlargedDot) < 0.02 && Math.abs(enlargedRadioCenterShift) < 0.02, `Expected the radio dot to scale with the root in whole 0.125rem ring steps while remaining concentric; got ${JSON.stringify(enlargedGeometry)}.`);
    assert(enlargedGeometry.chromePresent, "Expected shared page chrome to remain present after root enlargement.");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
      window.dispatchEvent(new Event("resize"));
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1.25 });
    const zoomGeometry = await page.evaluate(() => {
      const fieldLine = document.querySelector<HTMLElement>("[data-spacing-keyline='field-text-start']");
      const continuationLine = document.querySelector<HTMLElement>("[data-spacing-keyline='disclosure-label-start']");
      const field = document.querySelector<HTMLElement>(".bf-status-label");
      const continuation = document.querySelector<HTMLElement>(".bf-table-of-contents-link");
      if (!fieldLine || !continuationLine || !field || !continuation) throw new Error("Missing zoom keylines or specimens.");
      const fieldRange = document.createRange();
      fieldRange.selectNodeContents(field);
      const continuationRange = document.createRange();
      continuationRange.selectNodeContents(continuation);
      return {
        continuationDelta: Math.abs(continuationRange.getBoundingClientRect().left - continuationLine.getBoundingClientRect().left),
        fieldDelta: Math.abs(fieldRange.getBoundingClientRect().left - fieldLine.getBoundingClientRect().left),
        scale: window.visualViewport?.scale ?? 1
      };
    });
    assert(Math.abs(zoomGeometry.scale - 1.25) < 0.01 && zoomGeometry.fieldDelta < 0.51 && zoomGeometry.continuationDelta < 0.51, `Expected inset alignment to survive a non-100% Chromium page scale; got ${JSON.stringify(zoomGeometry)}.`);
    await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
    await number.focus();
    await number.press("Control+A");
    await number.pressSequentially("73");
    assert(await number.inputValue() === "73", "Expected the right-aligned numeric field to retain native keyboard selection and replacement.");
    await number.fill(originalValue);
    await number.press("ArrowUp");
    assert(await number.inputValue() === String(Number(originalValue) + 1), "Expected the numeric field to retain native keyboard increment behaviour.");
    await number.press("ArrowDown");
    assert(await number.inputValue() === originalValue, "Expected the numeric field to retain native keyboard decrement behaviour.");
    await page.goto(`${origin}/demo/spec/spacing-vertical.html`, {
      waitUntil: "networkidle"
    });
    await waitForFonts(page);
    const verticalTierSelect = page.getByLabel("Tier", { exact: true });
    for (const tier of ["editorial", "documentation", "app", "os"] as const) {
      await verticalTierSelect.selectOption(tier);
      await page.waitForSelector(`body.bf-tier-${tier}`);
      const occupiedBlockGeometry = await page.evaluate(() => {
        const families: Record<string, Array<{ label: string; height: number; textTop: number | null; width: number }>> = {};
        const familyGeometry: Record<string, { top: number; bottom: number; height: number; headingHeight: number; scrollHeight: number }> = {};
        for (const headingId of ["vertical-controls", "vertical-text-runs", "vertical-nested-contexts"]) {
          const section = document.getElementById(headingId)?.closest("section");
          if (!section) throw new Error(`Missing vertical audit family: ${headingId}.`);
          const sectionRect = section.getBoundingClientRect();
          const headingRect = document.getElementById(headingId)?.getBoundingClientRect();
          const scrollRect = section.querySelector<HTMLElement>(".spacing-block-scroll")?.getBoundingClientRect();
          familyGeometry[headingId] = {
            top: sectionRect.top,
            bottom: sectionRect.bottom,
            height: sectionRect.height,
            headingHeight: headingRect?.height ?? 0,
            scrollHeight: scrollRect?.height ?? 0
          };
          families[headingId] = Array.from(section.querySelectorAll<HTMLElement>(".spacing-block-sample")).map(sample => {
            const probe = sample.querySelector<HTMLElement>(".spacing-block-probe");
            const range = document.createRange();
            if (probe) range.selectNodeContents(probe);
            const textFragments = probe
              ? Array.from(range.getClientRects()).filter(rect => rect.width > 0 && rect.height > 0)
              : [];
            return {
              label: sample.getAttribute("aria-label") ?? "unlabelled",
              height: probe?.getBoundingClientRect().height ?? 0,
              textTop: textFragments[1]?.top ?? null,
              width: sample.getBoundingClientRect().width
            };
          });
        }
        const scrollRows = Array.from(document.querySelectorAll<HTMLElement>(".spacing-block-scroll"));
        const firstProbe = document.querySelector<HTMLElement>(".spacing-block-probe");
        const before = firstProbe ? getComputedStyle(firstProbe, "::before") : null;
        const after = firstProbe ? getComputedStyle(firstProbe, "::after") : null;
        const statusLabel = document.querySelector<HTMLElement>(".bf-status-label");
        const statusStyles = statusLabel ? getComputedStyle(statusLabel) : null;
        const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        const rejectedDate = document.createElement("input");
        rejectedDate.className = "bf-input is-nested";
        rejectedDate.type = "date";
        rejectedDate.style.cssText = "position:absolute;visibility:hidden";
        const rejectedDateBoundary = document.createElement("span");
        rejectedDateBoundary.className = "bf-field-boundary";
        rejectedDateBoundary.append(rejectedDate);
        const rejectedLinkButton = document.createElement("button");
        rejectedLinkButton.className = "bf-button is-link is-nested";
        rejectedLinkButton.textContent = "Rejected link button";
        rejectedLinkButton.style.cssText = "position:absolute;visibility:hidden";
        document.body.append(rejectedDateBoundary, rejectedLinkButton);
        const allowedNestedInput = document.querySelector<HTMLElement>("[aria-label='Table text input']");
        const allowedNestedButton = document.querySelector<HTMLElement>("[aria-label='Table control row fit comparison'] .bf-button.is-nested");
        const nestedApi = allowedNestedInput && allowedNestedButton ? {
          allowedButtonLine: Number.parseFloat(getComputedStyle(allowedNestedButton).lineHeight),
          allowedButtonMargin: Number.parseFloat(getComputedStyle(allowedNestedButton).marginBlockEnd),
          allowedInputLine: Number.parseFloat(getComputedStyle(allowedNestedInput).lineHeight),
          allowedInputMargin: Number.parseFloat(getComputedStyle(allowedNestedInput).marginBlockEnd),
          rejectedDateLine: Number.parseFloat(getComputedStyle(rejectedDate).lineHeight),
          rejectedDateMargin: Number.parseFloat(getComputedStyle(rejectedDateBoundary).marginBlockEnd),
          rejectedLinkLine: Number.parseFloat(getComputedStyle(rejectedLinkButton).lineHeight),
          rejectedLinkMargin: Number.parseFloat(getComputedStyle(rejectedLinkButton).marginBlockEnd)
        } : null;
        rejectedDateBoundary.remove();
        rejectedLinkButton.remove();
        return {
          baseline: Number.parseFloat(getComputedStyle(document.body).getPropertyValue("--bf-baseline")) * rootSize,
          borderWidth: Number.parseFloat(getComputedStyle(document.body).getPropertyValue("--bf-border-width")) * rootSize,
          rootSize,
          nestedApi,
          interfaceRows: families["vertical-controls"],
          textRuns: families["vertical-text-runs"],
          nested: families["vertical-nested-contexts"],
          familyGeometry,
          statusPadding: statusStyles ? {
            end: Number.parseFloat(statusStyles.paddingBlockEnd),
            start: Number.parseFloat(statusStyles.paddingBlockStart)
          } : null,
          statusType: statusStyles ? {
            fontSize: Number.parseFloat(statusStyles.fontSize),
            lineHeight: Number.parseFloat(statusStyles.lineHeight),
            marginStart: Number.parseFloat(statusStyles.marginBlockStart),
            marginEnd: Number.parseFloat(statusStyles.marginBlockEnd)
          } : null,
          scrollRows: scrollRows.map(row => {
            const cluster = row.querySelector<HTMLElement>(".bf-cluster.is-dense.is-nowrap");
            const firstProbe = cluster?.querySelector<HTMLElement>(".spacing-block-probe");
            return {
              overflowX: getComputedStyle(row).overflowX,
              clusterPaddingBlock: cluster ? Number.parseFloat(getComputedStyle(cluster).paddingBlock) : null,
              scrollbarBlockSize: Number.parseFloat(getComputedStyle(row, "::-webkit-scrollbar").blockSize),
              renderedScrollbarBlockSize: row.offsetHeight - row.clientHeight,
              overflows: row.scrollWidth > row.clientWidth,
              clusterHeight: cluster?.getBoundingClientRect().height ?? 0,
              scrollHeight: row.getBoundingClientRect().height,
              probeStartDelta: cluster && firstProbe
                ? firstProbe.getBoundingClientRect().top - cluster.getBoundingClientRect().top
                : null
            };
          }),
          startRule: before ? { blockSize: Number.parseFloat(before.blockSize), top: Number.parseFloat(before.top) } : null,
          endRule: after ? { blockSize: Number.parseFloat(after.blockSize), bottom: Number.parseFloat(after.bottom) } : null
        };
      });
      const renderedBorderTolerance = Math.max(occupiedBlockGeometry.borderWidth, 0.51);
      const assertSharedHeight = (name: string, samples: Array<{ height: number }>) => {
        const heights = samples.map(sample => sample.height);
        assert(Math.max(...heights) - Math.min(...heights) <= renderedBorderTolerance, `Expected ${tier} ${name} specimens to share one occupied-block family within one rasterised rem-based border; got ${JSON.stringify(samples)}.`);
      };
      assert(occupiedBlockGeometry.interfaceRows.length === 29, `Expected ${tier} shared interface bucket to contain the reference plus all 28 distinct single-line specimens.`);
      assert(occupiedBlockGeometry.textRuns.length === 8, `Expected ${tier} unboxed-text bucket to contain the reference plus all seven distinct metric roles.`);
      assert(occupiedBlockGeometry.nested.length === 10, `Expected ${tier} nested bucket to contain the reference plus all nine supported host/content combinations.`);
      assert(occupiedBlockGeometry.nestedApi && occupiedBlockGeometry.nestedApi.allowedInputLine === occupiedBlockGeometry.nestedApi.allowedButtonLine && occupiedBlockGeometry.nestedApi.allowedInputMargin === 0 && occupiedBlockGeometry.nestedApi.allowedButtonMargin === 0, `Expected ${tier} allowlisted nested fields and bordered buttons to consume the nested contract: ${JSON.stringify(occupiedBlockGeometry.nestedApi)}.`);
      assert(occupiedBlockGeometry.nestedApi && occupiedBlockGeometry.nestedApi.rejectedDateLine >= occupiedBlockGeometry.nestedApi.allowedInputLine && occupiedBlockGeometry.nestedApi.rejectedLinkLine >= occupiedBlockGeometry.nestedApi.allowedButtonLine && occupiedBlockGeometry.nestedApi.rejectedDateMargin > 0, `Expected ${tier} date inputs and link buttons outside a table provider to retain their default closure rather than opt into the legacy nested seat: ${JSON.stringify(occupiedBlockGeometry.nestedApi)}.`);
      const interfaceReference = occupiedBlockGeometry.interfaceRows[0];
      const interfaceComponents = occupiedBlockGeometry.interfaceRows.slice(1);
      const bodyInterfaceComponents = interfaceComponents.filter(sample => sample.label !== "Status label");
      assertSharedHeight("single-line interface", bodyInterfaceComponents);
      const sharesBaselinePhase = (position: number, reference: number) => {
        const delta = Math.abs(position - reference) % occupiedBlockGeometry.baseline;
        return Math.min(delta, occupiedBlockGeometry.baseline - delta) <= renderedBorderTolerance;
      };
      const sharesExactTextTop = (samples: Array<{ label: string; textTop: number | null }>) => {
        const measured = samples.filter((sample): sample is { label: string; textTop: number } => sample.textTop !== null);
        if (measured.length < 2) return true;
        const positions = measured.map(sample => sample.textTop);
        return Math.max(...positions) - Math.min(...positions) < 0.51;
      };
      assert(interfaceReference.label === "Baseline reference" && bodyInterfaceComponents.every(sample => sample.textTop === null || interfaceReference.textTop === null || sharesBaselinePhase(sample.textTop, interfaceReference.textTop)), `Expected ${tier} body-sized single-line interface text to share the five-letter reference baseline phase; got ${JSON.stringify(occupiedBlockGeometry.interfaceRows)}.`);
      assert(sharesExactTextTop(bodyInterfaceComponents), `Expected ${tier} measurable body-sized interface components to share one exact component text top; got ${JSON.stringify(bodyInterfaceComponents)}.`);
      assertSharedHeight("text-run", occupiedBlockGeometry.textRuns);
      const nestedReference = occupiedBlockGeometry.nested[0];
      const nestedHosts = occupiedBlockGeometry.nested.slice(1);
      const nestedHostReferenceFamily = nestedHosts;
      assertSharedHeight("nested host", nestedHostReferenceFamily);
      const familyReferences = [interfaceReference, occupiedBlockGeometry.textRuns[0], nestedReference];
      const baselinePhase = (position: number) => ((position % occupiedBlockGeometry.baseline) + occupiedBlockGeometry.baseline) % occupiedBlockGeometry.baseline;
      const interfaceReferencePhase = interfaceReference.textTop === null ? null : baselinePhase(interfaceReference.textTop);
      assert(familyReferences.every(sample => sample?.label === "Baseline reference" && sample.textTop !== null) && interfaceReferencePhase !== null && familyReferences.every(sample => {
        const phase = baselinePhase(sample?.textTop ?? 0);
        const delta = Math.abs(phase - interfaceReferencePhase);
        return Math.min(delta, occupiedBlockGeometry.baseline - delta) < 0.51;
      }), `Expected ${tier} five-letter references to retain one page-wide baseline phase; references=${JSON.stringify(familyReferences)}, families=${JSON.stringify(occupiedBlockGeometry.familyGeometry)}, rows=${JSON.stringify(occupiedBlockGeometry.scrollRows)}, baseline=${occupiedBlockGeometry.baseline}.`);
      assert(occupiedBlockGeometry.textRuns.every(sample => sample.textTop === null || occupiedBlockGeometry.textRuns[0]?.textTop === null || Math.abs(sample.textTop - occupiedBlockGeometry.textRuns[0].textTop) < 0.51), `Expected ${tier} unboxed metric text to share the five-letter baseline; got ${JSON.stringify(occupiedBlockGeometry.textRuns)}.`);
      const nonIndicatorNestedHosts = nestedHostReferenceFamily.filter(sample => !/(badge|status label)/i.test(sample.label));
      assert(nonIndicatorNestedHosts.every(sample => sample.textTop === null || nestedReference?.textTop === null || sharesBaselinePhase(sample.textTop, nestedReference.textTop)), `Expected ${tier} compact legacy host text to retain the page baseline phase while invariant indicators use their approved smaller text; got ${JSON.stringify(occupiedBlockGeometry.nested)}.`);
      assert(sharesExactTextTop(nonIndicatorNestedHosts), `Expected ${tier} measurable non-indicator nested hosts to share one exact component text top; got ${JSON.stringify(nonIndicatorNestedHosts)}.`);
      const status = occupiedBlockGeometry.interfaceRows.find(sample => sample.label === "Status label");
      const expectedIndicatorSize = tier === "os" ? 10 : 12;
      const expectedIndicatorHalfLeading = (expectedIndicatorSize - 16) / 2;
      assert(status && Math.abs(status.height - expectedIndicatorSize) < 0.1 && occupiedBlockGeometry.statusType && Math.abs(occupiedBlockGeometry.statusType.fontSize - expectedIndicatorSize) < 0.01 && Math.abs(occupiedBlockGeometry.statusType.lineHeight - 16) < 0.01 && Math.abs(occupiedBlockGeometry.statusType.marginStart - expectedIndicatorHalfLeading) < 0.01 && Math.abs(occupiedBlockGeometry.statusType.marginEnd - expectedIndicatorHalfLeading) < 0.01, `Expected ${tier} StatusLabel to retain its approved invariant type and symmetric half-leading outside the body-sized control family; got ${JSON.stringify({ status, type: occupiedBlockGeometry.statusType })}.`);
      for (const label of ["Chip", "Tab action", "Color input", "Range control"] as const) {
        const specimen = occupiedBlockGeometry.interfaceRows.find(sample => sample.label === label);
        assert(specimen && Math.abs(specimen.height - interfaceComponents[0].height) <= 0.1, `Expected ${tier} ${label} to resolve through the same rendered single-line height as the text control; control=${interfaceComponents[0].height}, specimen=${JSON.stringify(specimen)}.`);
      }
      assert(occupiedBlockGeometry.statusPadding && Math.abs(occupiedBlockGeometry.statusPadding.start - occupiedBlockGeometry.statusPadding.end) < 0.01, `Expected ${tier} status-label paint to be symmetrically padded in the block direction; got ${JSON.stringify(occupiedBlockGeometry.statusPadding)}.`);
      const tableHeight = interfaceComponents.find(sample => sample.label === "Table cell")?.height ?? 0;
      const controlHeight = interfaceComponents[0].height;
      assert(Math.abs(tableHeight - controlHeight) <= renderedBorderTolerance, `Expected ${tier} table cells to target the same single-line height as controls; controls=${controlHeight}, table=${tableHeight}.`);
      assert(nestedHostReferenceFamily.every(sample => Math.abs(sample.height - controlHeight) <= renderedBorderTolerance), `Expected ${tier} compact legacy hosts to retain the shared single-line height; controls=${controlHeight}, nested=${JSON.stringify(nestedHosts)}.`);
      const allSamples = [...occupiedBlockGeometry.interfaceRows, ...occupiedBlockGeometry.textRuns, ...occupiedBlockGeometry.nested];
      // Side-navigation rows need their keyline, label, indicator and gutter.
      assert(allSamples.every(sample => Math.abs(sample.width - occupiedBlockGeometry.rootSize * (sample.label.startsWith("Side navigation ") ? 10 : 5)) < 0.1), `Expected every ${tier} vertical specimen to retain the shared 5rem width (10rem for side-navigation rows); got ${JSON.stringify(allSamples)}.`);
      assert(occupiedBlockGeometry.scrollRows.every(row => row.overflowX === "auto" && row.clusterPaddingBlock === 0 && Math.abs(row.scrollbarBlockSize - (occupiedBlockGeometry.baseline * 2)) < 0.1 && row.probeStartDelta !== null && Math.abs(row.probeStartDelta) < 0.1), `Expected every ${tier} vertical audit bucket to use an unpadded BF cluster and a baseline-snapped scrollbar without displacing its probes; got ${JSON.stringify(occupiedBlockGeometry.scrollRows)}.`);
      assert(occupiedBlockGeometry.startRule && occupiedBlockGeometry.endRule && occupiedBlockGeometry.startRule.top === 0 && occupiedBlockGeometry.endRule.bottom === 0 && occupiedBlockGeometry.startRule.blockSize === occupiedBlockGeometry.borderWidth && occupiedBlockGeometry.endRule.blockSize === occupiedBlockGeometry.borderWidth, `Expected ${tier} red-start and blue-end rules to use the scalable border token at opposing block edges; got ${JSON.stringify(occupiedBlockGeometry)}.`);
    }
    assert(await page.locator("[data-spacing-keyline-debug]").count() === 0 && await page.locator("[data-spacing-keyline]").count() === 0, "Expected the vertical occupied-block audit to avoid the horizontal inset overlay.");
    assert(await page.locator(".pc-nav").count() === 1 && await page.locator(".pc-header").count() === 1 && await page.locator(".spacing-block-scroll").count() === 3, "Expected the vertical audit to retain shared chrome around three horizontal comparison rows.");
    assert(runtimeErrors.length === 0, `Expected the spacing audit runtime console to remain clean; received ${runtimeErrors.join(" | ")}.`);
    await page.goto(`${origin}/demo/components/side-navigation.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const theme of ["is-light", "is-dark"] as const) {
      const primaryNavigationGeometry = await page.evaluate(activeTheme => {
        document.body.classList.remove("is-light", "is-dark");
        document.body.classList.add(activeTheme);
        const aside = document.querySelector<HTMLElement>("#component-side-navigation-aside");
        const tag = aside?.querySelector<HTMLElement>(".bf-top-navigation-logo-tag");
        const tagIcon = tag?.querySelector<HTMLElement>(".bf-top-navigation-logo-icon");
        const title = aside?.querySelector<HTMLElement>(".bf-top-navigation-logo-title");
        const navigation = aside?.querySelector<HTMLElement>(".bf-side-navigation");
        const plain = aside?.querySelector<HTMLElement>(".bf-side-navigation-item.is-title > .bf-side-navigation-link");
        const disclosure = aside?.querySelector<HTMLElement>(".bf-side-navigation-accordion-button");
        if (!aside || !navigation || !tag || !tagIcon || !title || !plain || !disclosure) throw new Error("Missing branded primary side-navigation fixture.");
        const plainNode = Array.from(plain.childNodes).find(node => node.textContent?.trim()) ?? plain;
        const disclosureNode = Array.from(disclosure.childNodes).find(node => node.textContent?.trim()) ?? disclosure;
        const plainRange = document.createRange();
        plainRange.selectNodeContents(plainNode);
        const disclosureRange = document.createRange();
        disclosureRange.selectNodeContents(disclosureNode);
        const probe = document.createElement("span");
        probe.style.cssText = "position:absolute;visibility:hidden;inline-size:calc(var(--bf-side-navigation-gutter) + var(--bf-side-navigation-icon-size) + var(--bf-side-navigation-icon-gap));block-size:0";
        navigation.append(probe);
        const expectedKeyline = probe.getBoundingClientRect().width;
        probe.remove();
        const asideRect = aside.getBoundingClientRect();
        const tagRect = tag.getBoundingClientRect();
        const iconRect = tagIcon.getBoundingClientRect();
        return {
          asideLeft: asideRect.left,
          navigationLeft: navigation.getBoundingClientRect().left,
          tagLeft: tag.getBoundingClientRect().left,
          tagWidth: tagRect.width,
          tagHeight: tagRect.height,
          tagIconWidth: iconRect.width,
          tagIconHeight: iconRect.height,
          tagBackground: getComputedStyle(tag).backgroundColor,
          title: title.textContent?.trim(),
          expectedKeyline,
          plainStart: plainRange.getBoundingClientRect().left,
          disclosureStart: disclosureRange.getBoundingClientRect().left
        };
      }, theme);
      assert(primaryNavigationGeometry.title === "Baseline Foundry" && primaryNavigationGeometry.tagBackground === "rgb(233, 84, 32)", `Expected ${theme} primary navigation to expose the orange tagged Baseline Foundry brand; got ${JSON.stringify(primaryNavigationGeometry)}.`);
      assert(Math.abs(primaryNavigationGeometry.tagWidth - 22) < 0.51 && Math.abs(primaryNavigationGeometry.tagHeight - 38) < 0.51 && Math.abs(primaryNavigationGeometry.tagIconWidth - 16) < 0.51 && Math.abs(primaryNavigationGeometry.tagIconHeight - 16) < 0.51, `Expected ${theme} Canonical tagged brand to preserve its 38x22px tag and 16px mark anatomy; got ${JSON.stringify(primaryNavigationGeometry)}.`);
      assert(Math.abs(primaryNavigationGeometry.plainStart - primaryNavigationGeometry.disclosureStart) < 0.51 && Math.abs((primaryNavigationGeometry.plainStart - primaryNavigationGeometry.navigationLeft) - primaryNavigationGeometry.expectedKeyline) < 0.51, `Expected ${theme} plain and disclosure SideNavigation rows to share gutter + icon + gap; got ${JSON.stringify(primaryNavigationGeometry)}.`);
    }
    await page.setViewportSize({ width: 800, height: 900 });
    const drawerSpacing = await page.evaluate(() => {
      const drawer = document.querySelector<HTMLElement>("#component-side-navigation-docs .bf-side-navigation-drawer");
      const chrome = drawer?.querySelector<HTMLElement>(":scope > .bf-side-navigation-drawer-chrome");
      const header = chrome?.querySelector<HTMLElement>(".bf-side-navigation-drawer-header");
      const body = drawer?.querySelector<HTMLElement>(":scope > .bf-side-navigation-drawer-body");
      if (!drawer || !chrome || !header || !body) return null;
      const probe = document.createElement("span");
      probe.style.cssText = "position:absolute;visibility:hidden;block-size:var(--bf-section-space-shallow)";
      drawer.append(probe);
      const expectedGap = probe.getBoundingClientRect().height;
      probe.remove();
      return {
        display: getComputedStyle(drawer).display,
        expectedGap,
        gap: body.getBoundingClientRect().top - chrome.getBoundingClientRect().bottom,
        headerMarginEnd: Number.parseFloat(getComputedStyle(header).marginBlockEnd)
      };
    });
    assert(drawerSpacing && drawerSpacing.display === "flex" && drawerSpacing.headerMarginEnd === 0 && Math.abs(drawerSpacing.gap - drawerSpacing.expectedGap) <= 0.1, `Expected the mobile SideNavigation drawer to own its chrome/body relationship through the governed group gap with no child margin; got ${JSON.stringify(drawerSpacing)}.`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${origin}/demo/spec/spacing.html`, { waitUntil: "networkidle" });
    await page.waitForSelector("#spacing-horizontal-panel .spacing-audit-panel-content", { state: "attached" });
    await page.waitForSelector("#spacing-vertical-panel .spacing-audit-panel-content", { state: "attached" });
    const chapterOverlay = page.locator("[data-spacing-keyline-debug]");
    assert(await page.locator(".pc-nav").count() === 1 && await page.locator(".pc-header").count() === 1 && await chapterOverlay.isVisible(), "Expected the spacing overview to retain shared chrome and show the horizontal keylines with the horizontal tab.");
    const chapterPathname = new URL(page.url()).pathname;
    await page.getByRole("tab", { name: "Vertical padding" }).click();
    await page.waitForFunction(() => {
      const panel = document.getElementById("spacing-vertical-panel");
      const overlay = document.querySelector<HTMLElement>("[data-spacing-keyline-debug]");
      return panel?.getAttribute("aria-hidden") === "false" && overlay?.hidden === true;
    });
    assert(await page.locator("#spacing-vertical-panel").getAttribute("aria-hidden") === "false" && !await chapterOverlay.isVisible() && new URL(page.url()).pathname === chapterPathname, "Expected the vertical audit tab to switch in place without navigation or horizontal keylines.");
    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyPageChromeNavigationScroll(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 720 }
    });
    const storageKey = "bf-demo-page-navigation-scroll-top";
    const targetRoute = "/demo/components/notification.html";

    await page.goto(`${origin}/index.html`, { waitUntil: "networkidle" });
    await page.evaluate(key => sessionStorage.removeItem(key), storageKey);
    const targetLink = page.locator(`.pc-nav a[href^='${targetRoute}']`);
    await targetLink.scrollIntoViewIfNeeded();
    const scrollBeforeNavigation = await page.locator(".pc-nav").evaluate(nav => nav.scrollTop);
    assert(scrollBeforeNavigation > 0, "Expected the notification catalog link to require a scrolled navigation position.");

    await Promise.all([
      page.waitForURL(`**${targetRoute}*`),
      targetLink.click()
    ]);
    await page.locator(`.pc-nav a[href^='${targetRoute}'][aria-current='page']`).waitFor({ state: "visible" });
    await page.waitForTimeout(80);

    const readNavigationState = () => page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>(".pc-nav");
      const active = nav?.querySelector<HTMLElement>(".bf-side-navigation-link[aria-current='page']");
      const brand = nav?.querySelector<HTMLElement>(".bf-panel-header.is-navigation-brand");
      const tag = brand?.querySelector<HTMLElement>(".bf-top-navigation-logo-tag");
      const icon = brand?.querySelector<HTMLImageElement>(".bf-top-navigation-logo-icon");
      const title = brand?.querySelector<HTMLElement>(".bf-top-navigation-logo-title");
      const activeLabel = active?.querySelector<HTMLElement>(".bf-side-navigation-label");
      if (!nav || !active || !brand || !tag || !title || !activeLabel) return null;
      const navRect = nav.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const titleRange = document.createRange();
      titleRange.selectNodeContents(title);
      const labelRange = document.createRange();
      labelRange.selectNodeContents(activeLabel);
      return {
        activeVisible: activeRect.top >= navRect.top && activeRect.bottom <= navRect.bottom,
        brandTop: brand.getBoundingClientRect().top,
        brandStart: brand.getBoundingClientRect().left - navRect.left,
        iconLoaded: Boolean(icon?.complete && icon.naturalWidth > 0),
        labelStart: labelRange.getBoundingClientRect().left - navRect.left,
        tagHeight: tag.getBoundingClientRect().height,
        tagStart: tag.getBoundingClientRect().left - navRect.left,
        tagWidth: tag.getBoundingClientRect().width,
        titleStart: titleRange.getBoundingClientRect().left - navRect.left,
        scrollTop: nav.scrollTop
      };
    });

    const navigatedState = await readNavigationState();
    assert(navigatedState?.activeVisible && navigatedState.scrollTop > 0 && navigatedState.brandTop === 0 && navigatedState.iconLoaded && navigatedState.tagWidth === 22 && navigatedState.tagHeight === 38 && navigatedState.tagStart > navigatedState.brandStart && Math.abs(navigatedState.titleStart - navigatedState.labelStart) < 0.51, `Expected page navigation to preserve its scrolled position and align its sticky tagged brand with the SideNavigation label keyline: ${JSON.stringify(navigatedState)}.`);

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(80);
    const reloadedState = await readNavigationState();
    assert(reloadedState?.activeVisible && reloadedState.brandTop === 0 && reloadedState.iconLoaded && reloadedState.tagWidth === 22 && reloadedState.tagHeight === 38 && reloadedState.tagStart > reloadedState.brandStart && Math.abs(reloadedState.titleStart - reloadedState.labelStart) < 0.51 && Math.abs(reloadedState.scrollTop - navigatedState.scrollTop) <= 1, `Expected page navigation scroll and aligned sticky tagged brand to survive reload; before=${JSON.stringify(navigatedState)}, after=${JSON.stringify(reloadedState)}.`);

    await page.evaluate(key => sessionStorage.removeItem(key), storageKey);
    await page.goto(`${origin}/demo/components/data-spotlight.html`, { waitUntil: "networkidle" });
    await page.waitForTimeout(80);
    const directState = await readNavigationState();
    assert(directState?.activeVisible && directState.scrollTop > 0, "Expected a direct deep demo route to scroll its active catalog entry into view without stored state.");
  } finally {
    await browser.close();
  }
}

async function verifySideNavigationAccordionGeometry(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 900 }
    });
    await page.goto(`${origin}/demo/components/side-navigation.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);

    const button = page.locator("#component-side-navigation-aside .bf-side-navigation-accordion-button").first();
    const nestedList = page.locator("#side-navigation-app-machines");
    await button.waitFor({ state: "visible" });

    for (const tier of ["bf-tier-editorial", "bf-tier-documentation", "bf-tier-app", "bf-tier-os"] as const) {
      await page.evaluate(activeTier => {
        document.body.classList.remove("bf-tier-editorial", "bf-tier-documentation", "bf-tier-app", "bf-tier-os");
        document.body.classList.add(activeTier);
        const navigation = document.querySelector<HTMLElement>("#component-side-navigation-aside .bf-side-navigation");
        if (navigation) navigation.style.inlineSize = "10rem";
        const nested = document.querySelector<HTMLElement>("#side-navigation-app-machines");
        if (nested && !nested.querySelector("[data-bf-inline-pressure-probe]")) {
          const item = document.createElement("li");
          item.className = "bf-side-navigation-item";
          item.dataset.bfInlinePressureProbe = "";
          const row = document.createElement("span");
          row.className = "bf-side-navigation-text";
          const label = document.createElement("span");
          label.className = "bf-side-navigation-label";
          label.style.whiteSpace = "nowrap";
          label.textContent = "IntrinsicWidthNavigationDestinationThatCannotBreak";
          row.append(label);
          item.append(row);
          nested.append(item);
        }
        const labels = document.querySelectorAll<HTMLElement>("#component-side-navigation-aside .bf-side-navigation-label");
        const finalLabel = labels.item(labels.length - 1);
        finalLabel.textContent = "A deliberately long navigation destination that must wrap inside its owning row";
      }, tier);

      for (const rootFontSize of [16, 32]) {
        for (const direction of ["ltr", "rtl"] as const) {
        await page.evaluate(({ fontSize, dir }) => {
          document.documentElement.style.fontSize = `${fontSize}px`;
          document.documentElement.dir = dir;
        }, { fontSize: rootFontSize, dir: direction });
        if (await button.getAttribute("aria-expanded") !== "true") await button.click();

        const expanded = await page.evaluate(() => {
          const disclosure = document.querySelector<HTMLElement>("#component-side-navigation-aside .bf-side-navigation-accordion-button");
          const nested = document.querySelector<HTMLElement>("#side-navigation-app-machines");
          const parent = disclosure?.closest<HTMLElement>(".bf-side-navigation-item");
          const rootList = parent?.parentElement;
          const following = parent?.nextElementSibling as HTMLElement | null;
          const longLabel = Array.from(document.querySelectorAll<HTMLElement>("#component-side-navigation-aside .bf-side-navigation-label")).at(-1);
          if (!disclosure || !nested || !parent || !rootList || !following || !longLabel) return null;
          const rootItems = Array.from(rootList.children)
            .filter((item): item is HTMLElement => item instanceof HTMLElement)
            .map(item => item.getBoundingClientRect());
          const transform = getComputedStyle(disclosure, "::before").transform;
          const matrix = new DOMMatrix(transform);
          const navigation = rootList.closest<HTMLElement>(".bf-side-navigation");
          const probe = nested.querySelector<HTMLElement>("[data-bf-inline-pressure-probe]");
          const probeRow = probe?.querySelector<HTMLElement>(".bf-side-navigation-text");
          const labelRow = longLabel.closest<HTMLElement>(".bf-side-navigation-link, .bf-side-navigation-text");
          const labelRect = longLabel.getBoundingClientRect();
          const labelRowRect = labelRow?.getBoundingClientRect();
          const navigationRect = navigation?.getBoundingClientRect();
          const containedRects = [rootList, nested, probe, probeRow]
            .map(element => element?.getBoundingClientRect());
          return {
            ordered: rootItems.every((rect, index) => index === 0 || rootItems[index - 1]!.bottom <= rect.top + 0.5),
            parentContainsNested: parent.getBoundingClientRect().bottom >= nested.getBoundingClientRect().bottom - 0.5,
            nestedClearsFollowing: nested.getBoundingClientRect().bottom <= following.getBoundingClientRect().top + 0.5,
            rootTracks: getComputedStyle(rootList).gridAutoRows,
            labelWrapped: longLabel.getBoundingClientRect().height > Number.parseFloat(getComputedStyle(longLabel).lineHeight) * 1.5,
            labelContained: Boolean(labelRowRect)
              && labelRect.left >= labelRowRect!.left - 0.5
              && labelRect.right <= labelRowRect!.right + 0.5,
            labelOverflow: getComputedStyle(longLabel).overflow,
            labelTextOverflow: getComputedStyle(longLabel).textOverflow,
            labelWhiteSpace: getComputedStyle(longLabel).whiteSpace,
            disclosureTransform: transform,
            disclosureTranslateX: matrix.m41,
            disclosureTranslateY: matrix.m42,
            navigationInlineContained: Boolean(navigation)
              && navigation!.scrollWidth <= navigation!.clientWidth + 1
              && rootList.scrollWidth <= rootList.clientWidth + 1
              && nested.scrollWidth <= nested.clientWidth + 1
              && containedRects.every(rect => Boolean(rect)
                && rect!.left >= navigationRect!.left - 0.5
                && rect!.right <= navigationRect!.right + 0.5),
            inlineMetrics: {
              navigation: navigation && { client: navigation.clientWidth, scroll: navigation.scrollWidth },
              rootList: { client: rootList.clientWidth, scroll: rootList.scrollWidth },
              nested: { client: nested.clientWidth, scroll: nested.scrollWidth },
              probe: probe && { client: probe.clientWidth, scroll: probe.scrollWidth }
            }
          };
        });
        assert(expanded, `Expected ${tier} side-navigation accordion geometry at ${rootFontSize}px root size in ${direction}.`);
        assert(expanded.ordered && expanded.parentContainsNested && expanded.nestedClearsFollowing, `Expected ${tier} expanded navigation content to reserve its full row at ${rootFontSize}px root size in ${direction}; got ${JSON.stringify(expanded)}.`);
        assert(expanded.rootTracks.includes("minmax(") && expanded.rootTracks.includes("auto"), `Expected ${tier} navigation rows to retain a minimum and grow automatically; got ${expanded.rootTracks}.`);
        assert(expanded.labelWrapped && expanded.labelContained && expanded.labelOverflow === "hidden" && expanded.labelTextOverflow === "ellipsis" && expanded.labelWhiteSpace === "normal", `Expected ${tier} long navigation labels to wrap inside an automatically growing row; got ${JSON.stringify(expanded)}.`);
        assert(expanded.navigationInlineContained, `Expected ${tier} nested accordion and unbreakable navigation row to remain within the 10rem navigation rail at ${rootFontSize}px root size in ${direction}; got ${JSON.stringify(expanded)}.`);
        assert(Math.abs(expanded.disclosureTranslateX) <= 0.01 && Math.abs(expanded.disclosureTranslateY) <= 0.01, `Expected ${tier} centred accordion chevron not to receive a downward translation; got ${expanded.disclosureTransform}.`);

        await button.click();
        const collapsed = await page.evaluate(() => {
          const disclosure = document.querySelector<HTMLElement>("#component-side-navigation-aside .bf-side-navigation-accordion-button");
          const nested = document.querySelector<HTMLElement>("#side-navigation-app-machines");
          const parent = disclosure?.closest<HTMLElement>(".bf-side-navigation-item");
          const following = parent?.nextElementSibling as HTMLElement | null;
          if (!disclosure || !nested || !parent || !following) return null;
          const matrix = new DOMMatrix(getComputedStyle(disclosure, "::before").transform);
          return {
            nestedBlockSize: nested.getBoundingClientRect().height,
            parentClearsFollowing: parent.getBoundingClientRect().bottom <= following.getBoundingClientRect().top + 0.5,
            translateX: matrix.m41,
            translateY: matrix.m42
          };
        });
        assert(collapsed?.nestedBlockSize === 0 && collapsed.parentClearsFollowing, `Expected ${tier} collapsed navigation to release nested content at ${rootFontSize}px root size in ${direction}; got ${JSON.stringify(collapsed)}.`);
        assert(Math.abs(collapsed.translateX) <= 0.01 && Math.abs(collapsed.translateY) <= 0.01, `Expected ${tier} centred collapsed chevron to rotate without sinking; got ${JSON.stringify(collapsed)}.`);
        }
      }
    }
  } finally {
    await browser.close();
  }
}

async function verifySideNavigationPanelGeometry(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1440, height: 1000 } });
    await page.goto(`${origin}/demo/components/application-layout.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);

    const expectedTierGeometry = {
      "bf-tier-editorial": { fieldInset: 8, iconGap: 8, iconSize: 16 },
      "bf-tier-documentation": { fieldInset: 8, iconGap: 8, iconSize: 14 },
      "bf-tier-app": { fieldInset: 8, iconGap: 8, iconSize: 14 },
      "bf-tier-os": { fieldInset: 4, iconGap: 4, iconSize: 12 }
    } as const;

    for (const [tier, expected] of Object.entries(expectedTierGeometry)) {
      for (const viewportWidth of [390, 1440]) {
        await page.setViewportSize({ width: viewportWidth, height: 1000 });
        for (const direction of ["ltr", "rtl"] as const) {
          await page.evaluate(({ activeTier, dir }) => {
            document.body.classList.remove("bf-tier-editorial", "bf-tier-documentation", "bf-tier-app", "bf-tier-os");
            document.body.classList.add(activeTier);
            document.documentElement.dir = dir;
            const navigation = document.querySelector<HTMLElement>("#application-layout-navigation");
            navigation?.classList.remove("is-collapsed");
          }, { activeTier: tier, dir: direction });

          const geometry = await page.evaluate(() => {
            const nav = document.querySelector<HTMLElement>("[data-flush-navigation-content] .bf-side-navigation");
            const iconRow = nav?.querySelector<HTMLElement>(".bf-side-navigation-list > .bf-side-navigation-item > .bf-side-navigation-link");
            const icon = iconRow?.querySelector<HTMLElement>(".bf-side-navigation-icon");
            const iconLabel = iconRow?.querySelector<HTMLElement>(".bf-side-navigation-label");
            const headerLabel = nav?.querySelector<HTMLElement>(".bf-side-navigation-item.is-title .bf-side-navigation-label");
            const groupHeader = nav?.querySelector<HTMLElement>("[data-icon-navigation-heading]");
            const nestedLabel = nav?.querySelector<HTMLElement>(".bf-side-navigation-list .bf-side-navigation-list .bf-side-navigation-label");
            const active = nav?.querySelector<HTMLElement>(".bf-side-navigation-link[aria-current='page']");
            const switcher = nav?.querySelector<HTMLElement>("[data-side-navigation-context-switcher]");
            const selectBoundary = switcher?.querySelector<HTMLElement>(".bf-field-boundary");
            const select = switcher?.querySelector<HTMLSelectElement>("select");
            if (!nav || !iconRow || !icon || !iconLabel || !headerLabel || !groupHeader || !nestedLabel || !active || !switcher || !selectBoundary || !select) return null;

            const navRect = nav.getBoundingClientRect();
            const direction = getComputedStyle(nav).direction;
            const iconRect = icon.getBoundingClientRect();
            const iconLabelRange = document.createRange();
            iconLabelRange.selectNodeContents(iconLabel);
            const iconLabelRect = iconLabelRange.getBoundingClientRect();
            const headerRange = document.createRange();
            headerRange.selectNodeContents(headerLabel);
            const headerRect = headerRange.getBoundingClientRect();
            const groupHeaderRange = document.createRange();
            groupHeaderRange.selectNodeContents(groupHeader);
            const groupHeaderRect = groupHeaderRange.getBoundingClientRect();
            const groupHeaderBox = groupHeader.getBoundingClientRect();
            const nestedLabelRange = document.createRange();
            nestedLabelRange.selectNodeContents(nestedLabel);
            const nestedLabelRect = nestedLabelRange.getBoundingClientRect();
            const activeRect = active.getBoundingClientRect();
            const selectRect = select.getBoundingClientRect();
            const switcherRect = switcher.getBoundingClientRect();
            const activeStyles = getComputedStyle(active);
            const activePaint = getComputedStyle(active, "::after");
            const selectStyles = getComputedStyle(select);
            const fieldInsetProbe = document.createElement("span");
            fieldInsetProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-component-inline-inset-field);block-size:0";
            const gapProbe = document.createElement("span");
            gapProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-side-navigation-icon-gap);block-size:0";
            const gutterProbe = document.createElement("span");
            gutterProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-side-navigation-gutter);block-size:0";
            const iconSizeProbe = document.createElement("span");
            iconSizeProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-side-navigation-icon-size);block-size:0";
            const baselineProbe = document.createElement("span");
            baselineProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-baseline);block-size:0";
            const controlCompensationProbe = document.createElement("span");
            controlCompensationProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-interface-row-compensation-block-end);block-size:0";
            nav.append(fieldInsetProbe, gapProbe, gutterProbe, iconSizeProbe, baselineProbe, controlCompensationProbe);
            const expectedFieldInset = fieldInsetProbe.getBoundingClientRect().width;
            const expectedGap = gapProbe.getBoundingClientRect().width;
            const expectedGutter = gutterProbe.getBoundingClientRect().width;
            const expectedIconSize = iconSizeProbe.getBoundingClientRect().width;
            const baseline = baselineProbe.getBoundingClientRect().width;
            const expectedControlCompensation = controlCompensationProbe.getBoundingClientRect().width;
            fieldInsetProbe.remove();
            gapProbe.remove();
            gutterProbe.remove();
            iconSizeProbe.remove();
            baselineProbe.remove();
            controlCompensationProbe.remove();
            return {
              activeBoxShadow: activeStyles.boxShadow,
              activeEndGutter: direction === "rtl" ? activeRect.left - navRect.left : navRect.right - activeRect.right,
              activePaintBackground: activePaint.backgroundColor,
              activePaintBorderInlineStartStyle: activePaint.borderInlineStartStyle,
              activePaintBorderInlineStartWidth: Number.parseFloat(activePaint.borderInlineStartWidth),
              activePaintInsetInlineStart: Number.parseFloat(activePaint.insetInlineStart),
              activePaintPointerEvents: activePaint.pointerEvents,
              activePaintWidth: Number.parseFloat(activePaint.inlineSize),
              activeRowStart: direction === "rtl" ? navRect.right - activeRect.right : activeRect.left - navRect.left,
              baseline,
              contextSwitcherHeight: switcherRect.height,
              contextSwitcherToHeading: groupHeaderBox.top - switcherRect.bottom,
              expectedControlCompensation,
              expectedFieldInset,
              expectedGap,
              expectedGutter,
              expectedIconSize,
              groupHeaderStart: direction === "rtl" ? navRect.right - groupHeaderRect.right : groupHeaderRect.left - navRect.left,
              headerStart: direction === "rtl" ? navRect.right - headerRect.right : headerRect.left - navRect.left,
              iconGap: direction === "rtl" ? iconRect.left - iconLabelRect.right : iconLabelRect.left - iconRect.right,
              iconHeight: iconRect.height,
              iconStart: direction === "rtl" ? navRect.right - iconRect.right : iconRect.left - navRect.left,
              iconWidth: iconRect.width,
              labelStart: direction === "rtl" ? navRect.right - iconLabelRect.right : iconLabelRect.left - navRect.left,
              nestedLabelStart: direction === "rtl" ? navRect.right - nestedLabelRect.right : nestedLabelRect.left - navRect.left,
              rowPaddingInlineEnd: Number.parseFloat(activeStyles.paddingInlineEnd),
              rowPaddingInlineStart: Number.parseFloat(activeStyles.paddingInlineStart),
              selectEndGutter: direction === "rtl" ? selectRect.left - navRect.left : navRect.right - selectRect.right,
              selectPaddingInlineStart: Number.parseFloat(selectStyles.paddingInlineStart),
              selectMarginBlockEnd: Number.parseFloat(getComputedStyle(selectBoundary).marginBlockEnd),
              selectStart: direction === "rtl" ? navRect.right - selectRect.right : selectRect.left - navRect.left,
              switcherPaddingInlineEnd: Number.parseFloat(getComputedStyle(switcher).paddingInlineEnd),
              switcherPaddingInlineStart: Number.parseFloat(getComputedStyle(switcher).paddingInlineStart)
            };
          });

          assert(geometry, `Expected ${tier}/${viewportWidth}/${direction} SideNavigation panel geometry.`);
          const expectedKeyline = geometry.expectedGutter + geometry.expectedIconSize + geometry.expectedGap;
          assert(Math.abs(geometry.expectedIconSize - expected.iconSize) < 0.1 && Math.abs(geometry.expectedGap - expected.iconGap) < 0.1 && Math.abs(geometry.expectedFieldInset - expected.fieldInset) < 0.1, `Expected ${tier} icon, gap and field values at ${viewportWidth}px/${direction}; got ${JSON.stringify(geometry)}.`);
          assert(Math.abs(geometry.iconWidth - expected.iconSize) < 0.1 && Math.abs(geometry.iconHeight - expected.iconSize) < 0.1 && Math.abs(geometry.iconStart - geometry.expectedGutter) < 0.51 && Math.abs(geometry.iconGap - expected.iconGap) < 0.51, `Expected ${tier} icon slot to equal its tier icon and begin at the start gutter; got ${JSON.stringify(geometry)}.`);
          assert([geometry.labelStart, geometry.headerStart, geometry.groupHeaderStart, geometry.nestedLabelStart, geometry.selectStart].every(value => Math.abs(value - expectedKeyline) < 0.51), `Expected ${tier} rows, Header, GroupHeader, nested rows and ContextSwitcher to share the label keyline at ${viewportWidth}px/${direction}; got ${JSON.stringify(geometry)}.`);
          assert(Math.abs(geometry.rowPaddingInlineStart - expectedKeyline) < 0.1 && Math.abs(geometry.rowPaddingInlineEnd - geometry.expectedGutter) < 0.1 && Math.abs(geometry.switcherPaddingInlineStart - expectedKeyline) < 0.1 && Math.abs(geometry.switcherPaddingInlineEnd - geometry.expectedGutter) < 0.1, `Expected ${tier} SideNavigation to own page-margin gutters on both edges; got ${JSON.stringify(geometry)}.`);
          assert(Math.abs(geometry.selectPaddingInlineStart - expected.fieldInset) < 0.1 && geometry.selectEndGutter >= geometry.expectedGutter - 0.51, `Expected ${tier} ContextSwitcher to retain its tier field inset inside the label-keyline box; got ${JSON.stringify(geometry)}.`);
          const contextSwitcherPhase = ((geometry.contextSwitcherHeight % geometry.baseline) + geometry.baseline) % geometry.baseline;
          assert(Math.abs(geometry.selectMarginBlockEnd - geometry.expectedControlCompensation) < 0.1 && Math.min(contextSwitcherPhase, geometry.baseline - contextSwitcherPhase) < 0.1 && Math.abs(geometry.contextSwitcherToHeading) < 0.1, `Expected ${tier} ContextSwitcher to retain control compensation, close on the baseline grid and hand off directly to the following heading; got ${JSON.stringify(geometry)}.`);
          assert(geometry.activeRowStart === 0 && geometry.activeEndGutter === 0 && geometry.activeBoxShadow === "none" && geometry.activePaintInsetInlineStart === 0 && geometry.activePaintPointerEvents === "none" && geometry.activePaintWidth > 0 && geometry.activePaintWidth <= geometry.expectedGutter, `Expected ${tier} selected paint to stay out of flow inside the start gutter; got ${JSON.stringify(geometry)}.`);

          await page.emulateMedia({ forcedColors: "active" });
          const forcedPaint = await page.locator("[data-flush-navigation-content] .bf-side-navigation-link[aria-current='page']").evaluate(element => {
            const styles = getComputedStyle(element, "::after");
            return {
              background: styles.backgroundColor,
              borderStyle: styles.borderInlineStartStyle,
              borderWidth: Number.parseFloat(styles.borderInlineStartWidth),
              pointerEvents: styles.pointerEvents,
              width: Number.parseFloat(styles.inlineSize)
            };
          });
          assert(forcedPaint.background === "rgba(255, 255, 255, 0)" && forcedPaint.borderStyle === "solid" && forcedPaint.borderWidth > 0 && forcedPaint.width === forcedPaint.borderWidth && forcedPaint.pointerEvents === "none", `Expected ${tier} selected gutter paint to become a one-sided system-color border in forced colors; got ${JSON.stringify(forcedPaint)}.`);
          await page.emulateMedia({ forcedColors: "none" });
        }
      }
    }
  } finally {
    await browser.close();
  }
}

async function verifyPageChromeHierarchyAndKeylines(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 720 }
    });

    await page.goto(`${origin}/examples/grid/app-panels.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const chrome = await page.evaluate(() => {
      const bodyStyles = getComputedStyle(document.body);
      const breadcrumbs = Array.from(document.querySelectorAll<HTMLElement>(".pc-breadcrumbs .bf-breadcrumbs-item"));
      const sequence = Array.from(document.querySelectorAll<HTMLElement>("a.pc-sequence-link"));
      const footer = document.querySelector<HTMLElement>(".pc-footer");
      const header = document.querySelector<HTMLElement>(".pc-header");
      const bar = document.querySelector<HTMLElement>(".pc-bar");
      const brandTitle = document.querySelector<HTMLElement>(".pc-nav .bf-top-navigation-logo-title");
      const currentCrumb = document.querySelector<HTMLElement>(".pc-breadcrumbs [aria-current='page']");
      const brandRange = document.createRange();
      if (brandTitle) brandRange.selectNodeContents(brandTitle);
      const brandRect = brandTitle ? brandRange.getBoundingClientRect() : null;
      const crumbRange = document.createRange();
      if (currentCrumb) crumbRange.selectNodeContents(currentCrumb);
      const crumbRect = currentCrumb ? crumbRange.getBoundingClientRect() : null;
      return {
        bodyFontSize: bodyStyles.fontSize,
        bodyLineHeight: bodyStyles.lineHeight,
        brandBlockSize: brandTitle?.getBoundingClientRect().height ?? null,
        brandText: brandRect ? { top: brandRect.top, bottom: brandRect.bottom } : null,
        crumbText: crumbRect ? { top: crumbRect.top, bottom: crumbRect.bottom } : null,
        headerHeight: header?.getBoundingClientRect().height ?? null,
        barHeight: bar?.getBoundingClientRect().height ?? null,
        breadcrumbType: breadcrumbs.map(item => ({
          fontSize: getComputedStyle(item).fontSize,
          lineHeight: getComputedStyle(item).lineHeight
        })),
        footerBottomDelta: footer ? window.innerHeight - footer.getBoundingClientRect().bottom : null,
        footerHeight: footer?.getBoundingClientRect().height ?? null,
        reservedFooterSpace: Number.parseFloat(bodyStyles.paddingBlockEnd),
        baseline: Number.parseFloat(bodyStyles.getPropertyValue("--bf-baseline")) * Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
        sequence: sequence.map(link => ({
          accessibleName: link.getAttribute("aria-label"),
          background: getComputedStyle(link).backgroundColor,
          color: getComputedStyle(link).color,
          iconImage: getComputedStyle(link.querySelector(".bf-icon") as Element).backgroundImage,
          canonicalBase: link.classList.contains("is-base") && link.classList.contains("is-icon"),
          decoration: getComputedStyle(link).textDecorationLine,
          iconCount: link.querySelectorAll(".bf-icon").length,
          nestedTheme: Boolean(link.closest(".pc-sequence")?.classList.contains("bf-theme")),
          text: link.textContent?.trim() ?? ""
        }))
      };
    });
    assert(chrome.breadcrumbType.length === 2 && chrome.breadcrumbType.every(type => type.fontSize === chrome.bodyFontSize && type.lineHeight === chrome.bodyLineHeight), `Expected page-chrome breadcrumbs to use body typography: ${JSON.stringify(chrome)}.`);
    assert(chrome.sequence.length === 2 && chrome.sequence.every(link => link.accessibleName && link.iconCount === 1 && link.text === "" && link.canonicalBase && !link.nestedTheme && link.background === "rgba(0, 0, 0, 0)" && link.color === "rgb(0, 0, 0)" && link.iconImage.includes("stroke='%23000'") && link.decoration === "none"), `Expected canonical light-tone base/icon link-buttons to inherit the page tone and expose accessible names: ${JSON.stringify(chrome.sequence)}.`);
    assert(chrome.brandText && chrome.crumbText && Math.abs(chrome.brandText.top - chrome.crumbText.top) <= 0.1 && Math.abs(chrome.brandText.bottom - chrome.crumbText.bottom) <= 0.1, `Expected the tagged brand title and breadcrumb to share one fixed header text line: ${JSON.stringify(chrome)}.`);
    assert(chrome.brandBlockSize !== null && chrome.headerHeight !== null && chrome.barHeight !== null && Math.abs(chrome.headerHeight - chrome.brandBlockSize) <= 0.1 && Math.abs(chrome.barHeight - chrome.brandBlockSize) <= 0.1, `Expected the header rule to paint in-box while the bar occupies exactly the derived tagged-brand block: ${JSON.stringify(chrome)}.`);
    assert(chrome.footerBottomDelta !== null && Math.abs(chrome.footerBottomDelta) <= 0.1 && chrome.footerHeight !== null && Math.abs(chrome.reservedFooterSpace - chrome.footerHeight - chrome.baseline) <= 0.1, `Expected fixed bottom controls to reserve their measured height plus one baseline of unobscured scroll clearance: ${JSON.stringify(chrome)}.`);

    const toneControl = page.locator("label:has([data-page-chrome-tone-toggle])");
    await toneControl.click();
    const darkSequence = await page.locator("a.pc-sequence-link").evaluateAll(links => links.map(link => ({
      color: getComputedStyle(link).color,
      iconImage: getComputedStyle(link.querySelector(".bf-icon") as Element).backgroundImage
    })));
    assert(darkSequence.length === 2 && darkSequence.every(link => link.color === "rgb(255, 255, 255)" && link.iconImage.includes("stroke='%23fff'")), `Expected adjacent-page buttons to update with the live dark page tone: ${JSON.stringify(darkSequence)}.`);
    await toneControl.click();

    const nextLink = page.locator("a.pc-sequence-link.is-next");
    await nextLink.hover();
    assert(await nextLink.evaluate(link => getComputedStyle(link).textDecorationLine === "none"), "Expected the element-qualified adjacent-page anchor state to remain non-underlined on hover.");

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(50);
    const finalClearance = await page.evaluate(() => {
      const footer = document.querySelector<HTMLElement>(".pc-footer");
      const content = document.querySelector<HTMLElement>(".pc-content, main");
      return footer && content ? footer.getBoundingClientRect().top - content.getBoundingClientRect().bottom : null;
    });
    assert(finalClearance !== null && finalClearance >= -1, `Expected reserved bottom-bar space to keep final page content visible; clearance=${finalClearance}.`);

    await page.goto(`${origin}/demo/spec/typographic-specimen.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      const geometry = await page.evaluate(() => {
        const breadcrumb = document.querySelector<HTMLElement>(".pc-breadcrumbs");
        const fixed = Array.from(document.querySelectorAll<HTMLElement>("main .bf-fixed-width"));
        const host = document.querySelector<HTMLElement>("main section");
        const navigation = document.querySelector<HTMLElement>(".pc-nav .bf-side-navigation");
        // The temporary spacing-review group is debugging navigation, not part
        // of the catalog's measured phase budget; it shifts later groups
        // uniformly, so relative phase is unchanged.
        const navigationGroups = Array.from(document.querySelectorAll<HTMLElement>(".pc-nav .bf-side-navigation-group:not([data-page-chrome-temporary])"));
        const firstRenderedGroup = document.querySelector<HTMLElement>(".pc-nav .bf-side-navigation-group");
        const firstHeader = navigationGroups[0]?.querySelector<HTMLElement>(":scope > .bf-side-navigation-group-header");
        const firstHeading = navigationGroups[0]?.querySelector<HTMLElement>(".bf-side-navigation-heading");
        const firstList = navigationGroups[0]?.querySelector<HTMLElement>(":scope > .bf-side-navigation-list");
        const firstLink = navigationGroups[0]?.querySelector<HTMLElement>(".bf-side-navigation-link");
        const secondHeader = navigationGroups[1]?.querySelector<HTMLElement>(":scope > .bf-side-navigation-group-header");
        const secondRule = secondHeader?.querySelector<HTMLElement>(":scope > hr");
        if (!breadcrumb || fixed.length === 0 || !host || !navigation || !firstHeader || !firstHeading || !firstList || !firstLink || !secondHeader || !secondRule) return null;

        const plain = document.createElement("hr");
        host.append(plain);
        const plainStyles = getComputedStyle(plain);
        const rules = {
          plain: {
            background: plainStyles.backgroundColor,
            blockSize: plainStyles.blockSize,
            border: plainStyles.border,
            marginBlockEnd: plainStyles.marginBlockEnd
          }
        };
        plain.remove();

        const navigationRect = navigation.getBoundingClientRect();
        const firstHeaderRect = firstHeader.getBoundingClientRect();
        const headingRect = firstHeading.getBoundingClientRect();
        const firstListRect = firstList.getBoundingClientRect();
        const firstGroupRect = navigationGroups[0].getBoundingClientRect();
        const secondGroupRect = navigationGroups[1].getBoundingClientRect();
        const secondRuleRect = secondRule.getBoundingClientRect();
        const secondRuleStyles = getComputedStyle(secondRule);
        const baseline = Number.parseFloat(getComputedStyle(navigation).getPropertyValue("--bf-baseline")) * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        const navigationItems = navigationGroups.flatMap(group =>
          Array.from(group.querySelectorAll<HTMLElement>(":scope > .bf-side-navigation-list > .bf-side-navigation-item"))
        );
        const linkRange = document.createRange();
        linkRange.selectNodeContents(firstLink);
        const labelKeylineProbe = document.createElement("span");
        labelKeylineProbe.style.cssText = "display:block;inline-size:var(--bf-side-navigation-label-keyline);position:absolute;visibility:hidden";
        const gutterProbe = document.createElement("span");
        gutterProbe.style.cssText = "display:block;inline-size:var(--bf-side-navigation-gutter);position:absolute;visibility:hidden";
        const groupGapProbe = document.createElement("span");
        groupGapProbe.style.cssText = "display:block;inline-size:var(--bf-section-space-shallow);position:absolute;visibility:hidden";
        const itemGapProbe = document.createElement("span");
        itemGapProbe.style.cssText = "display:block;inline-size:var(--bf-field-gap);position:absolute;visibility:hidden";
        navigation.append(labelKeylineProbe, gutterProbe, groupGapProbe, itemGapProbe);
        const labelKeyline = labelKeylineProbe.getBoundingClientRect().width;
        const gutter = gutterProbe.getBoundingClientRect().width;
        const groupGapTarget = groupGapProbe.getBoundingClientRect().width;
        const headingListGapTarget = itemGapProbe.getBoundingClientRect().width;
        labelKeylineProbe.remove();
        gutterProbe.remove();
        groupGapProbe.remove();
        itemGapProbe.remove();

        return {
          breadcrumbX: breadcrumb.getBoundingClientRect().left,
          fixed: fixed.map(region => ({
            paddingInlineStart: Number.parseFloat(getComputedStyle(region).paddingInlineStart),
            x: region.getBoundingClientRect().left
          })),
          rules,
          navigation: {
            gutter,
            labelKeyline,
            groupGap: secondGroupRect.top - firstGroupRect.bottom,
            groupGapTarget,
            headingListGap: firstListRect.top - firstHeaderRect.bottom,
            headingListGapTarget,
            headingTextInset: headingRect.left + Number.parseFloat(getComputedStyle(firstHeading).paddingInlineStart) - navigationRect.left,
            linkTextInset: linkRange.getBoundingClientRect().left - navigationRect.left,
            ruleInset: secondRuleRect.left - navigationRect.left,
            ruleEndSpread: navigationRect.right - secondRuleRect.right,
            ruleOccupiedBlock: secondRuleRect.height + Number.parseFloat(secondRuleStyles.marginBlockEnd),
            ruleOccupiedBlockTarget: headingListGapTarget,
            baseline,
            groupTops: navigationGroups.map(group => group.getBoundingClientRect().top),
            itemTracks: navigationItems.map(item => {
              const rect = item.getBoundingClientRect();
              return { top: rect.top, height: rect.height };
            }),
            headerGaps: navigationGroups.map(group => Number.parseFloat(getComputedStyle(group.querySelector<HTMLElement>(":scope > .bf-side-navigation-group-header")!).rowGap)),
            rulesPerGroup: navigationGroups.map((group, index) => ({ index, first: group === firstRenderedGroup, count: group.querySelectorAll(":scope > .bf-side-navigation-group-header > hr").length }))
          }
        };
      });
      assert(geometry && geometry.fixed.every(region => region.paddingInlineStart === 0), `Expected ${tier} specimen fixed-width regions to avoid a second gutter: ${JSON.stringify(geometry)}.`);
      if (tier === "editorial" || tier === "documentation") {
        assert(geometry.fixed.every(region => Math.abs(region.x - geometry.breadcrumbX) <= 1), `Expected uncapped ${tier} specimen regions to share the page keyline: ${JSON.stringify(geometry)}.`);
      }
      assert(geometry.rules.plain.blockSize === "1px" && geometry.rules.plain.marginBlockEnd !== "0px", `Expected ${tier} bare semantic hr to carry the generic rule geometry and trailing compensation: ${JSON.stringify(geometry.rules)}.`);
      assert(Math.abs(geometry.navigation.headingTextInset - geometry.navigation.labelKeyline) <= 0.1 && Math.abs(geometry.navigation.linkTextInset - geometry.navigation.labelKeyline) <= 0.1, `Expected ${tier} page-navigation headings and plain commands to land on the panel label keyline: ${JSON.stringify(geometry.navigation)}.`);
      assert(Math.abs(geometry.navigation.groupGap - geometry.navigation.groupGapTarget) <= 0.1, `Expected ${tier} page-navigation groups to use the governed group gap: ${JSON.stringify(geometry.navigation)}.`);
      assert(Math.abs(geometry.navigation.headingListGap - geometry.navigation.headingListGapTarget) <= 0.1, `Expected ${tier} page-navigation group headers to use the governed item gap before their lists: ${JSON.stringify(geometry.navigation)}.`);
      assert(geometry.navigation.headerGaps.every(gap => gap === 0), `Expected ${tier} page-navigation rules and headings to remain a tight zero-gap header unit: ${JSON.stringify(geometry.navigation)}.`);
      assert(Math.abs(geometry.navigation.ruleInset - geometry.navigation.labelKeyline) <= 0.1 && Math.abs(geometry.navigation.ruleEndSpread - geometry.navigation.gutter) <= 0.1, `Expected ${tier} page-navigation rules to run from the label keyline to the end gutter: ${JSON.stringify(geometry.navigation)}.`);
      assert(Math.abs(geometry.navigation.ruleOccupiedBlock - geometry.navigation.ruleOccupiedBlockTarget) <= 0.1, `Expected ${tier} page-navigation rules to preserve the governed item-gap occupied block: ${JSON.stringify(geometry.navigation)}.`);
      const phaseDistance = (a: number, b: number, baseline: number) => {
        const delta = Math.abs((((a - b) % baseline) + baseline) % baseline);
        return Math.min(delta, baseline - delta);
      };
      const navigationPhaseTolerance = 0.25;
      assert(geometry.navigation.itemTracks.every(item => phaseDistance(item.height, 0, geometry.navigation.baseline) <= navigationPhaseTolerance) && geometry.navigation.itemTracks.every(item => phaseDistance(item.top, geometry.navigation.itemTracks[0].top, geometry.navigation.baseline) <= navigationPhaseTolerance), `Expected ${tier} side-navigation item tracks to absorb rasterised border remainder and preserve one repeated baseline phase: ${JSON.stringify(geometry.navigation)}.`);
      assert(geometry.navigation.groupTops.every(top => phaseDistance(top, geometry.navigation.groupTops[0], geometry.navigation.baseline) <= navigationPhaseTolerance), `Expected ${tier} compensated rules and group spacing not to shift later side-navigation groups off phase: ${JSON.stringify(geometry.navigation)}.`);
      assert(geometry.navigation.rulesPerGroup.every(group => group.count === (group.first ? 0 : 1)), `Expected ${tier} page-navigation groups after the first to begin with exactly one real rule: ${JSON.stringify(geometry.navigation.rulesPerGroup)}.`);
    }

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyExamplePreferencesBeforePaint(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 900 }
    });

    await page.goto(`${origin}/index.html`, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      localStorage.setItem("baseline-foundry:living-spec-tier", "app");
      localStorage.setItem("baseline-foundry:living-spec-tone", "dark");
    });

    await page.route("**/demo/example-page.js", route => route.abort());
    await page.goto(`${origin}/examples/grid/breakpoints.html`, { waitUntil: "load" });

    const preRuntimeState = await page.evaluate(() => ({
      background: getComputedStyle(document.body).backgroundColor,
      colorScheme: document.documentElement.style.colorScheme,
      firstElementIsInitializer: document.body.firstElementChild?.getAttribute("src") === "../../demo/example-page-init.js",
      ready: document.body.dataset.examplePreferencesReady,
      tier: document.body.dataset.bfTier,
      tone: document.body.classList.contains("is-dark") ? "dark" : "light"
    }));

    assert(preRuntimeState.firstElementIsInitializer, "Expected the synchronous example preference initializer to be the first body element.");
    assert(preRuntimeState.ready === "true", "Expected example preferences to be resolved before the deferred page runtime.");
    assert(preRuntimeState.tier === "app" && preRuntimeState.tone === "dark", `Expected saved app/dark preferences before runtime; got ${preRuntimeState.tier}/${preRuntimeState.tone}.`);
    assert(preRuntimeState.colorScheme === "dark" && preRuntimeState.background === "rgb(32, 32, 32)", `Expected the first styled example state to use the saved dark App surface; got ${preRuntimeState.colorScheme}/${preRuntimeState.background}.`);
  } finally {
    await browser.close();
  }
}

async function verifyExampleMainClearsPageNavigation(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 900 }
    });

    await page.goto(`${origin}/examples/grid/app-panels.html`, { waitUntil: "networkidle" });
    const geometry = await page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>(".pc-nav");
      const main = document.querySelector<HTMLElement>("main[data-example-grid-target]");
      const heading = main?.querySelector<HTMLElement>("h1");
      if (!nav || !main || !heading) {
        return null;
      }

      const navRect = nav.getBoundingClientRect();
      const mainRect = main.getBoundingClientRect();
      const headingRect = heading.getBoundingClientRect();
      return {
        headingVisible: headingRect.width > 0 && headingRect.height > 0,
        mainStartsAfterNavigation: mainRect.left >= navRect.right - 1,
        mainWidth: mainRect.width,
        navRight: navRect.right
      };
    });

    assert(geometry?.headingVisible, "Expected App panels to render visible main-area content.");
    assert(geometry.mainStartsAfterNavigation && geometry.mainWidth > 600, `Expected App panels main content to clear the fixed navigation; nav right=${geometry.navRight}, main width=${geometry.mainWidth}.`);
  } finally {
    await browser.close();
  }
}

async function verifyPinnedAsideResize(origin: string): Promise<void> {
  const storageKey = "demo:application-shell-aside";
  const route = "/demo/components/application-shell.html";
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1800, height: 1200 }
    });

    await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await waitForFonts(page);
  await disableDemoChromeHitTesting(page);
    await page.evaluate(key => localStorage.removeItem(key), storageKey);
    await page.reload({ waitUntil: "networkidle" });
    await waitForFonts(page);
  await disableDemoChromeHitTesting(page);

    const handle = page.locator(".bf-application-aside-resize-handle");
    const aside = page.locator(".bf-aside.is-pinned");
    const application = page.locator(".bf-application");
    await handle.waitFor({ state: "visible" });
    await aside.waitFor({ state: "visible" });
    await handle.scrollIntoViewIfNeeded();

    const idleDivider = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>(".bf-aside.is-pinned");
      const handle = panel?.querySelector<HTMLElement>(".bf-application-aside-resize-handle");
      if (!panel || !handle) return null;
      const handleRect = handle.getBoundingClientRect();
      const panelStyle = getComputedStyle(panel);
      const panelOverlayStyle = getComputedStyle(panel, "::after");
      const dividerStyle = getComputedStyle(handle, "::after");
      const dividerWidth = Number.parseFloat(dividerStyle.width);
      return {
        background: dividerStyle.backgroundColor,
        borderWidth: Number.parseFloat(panelStyle.borderInlineStartWidth),
        overlayPointerEvents: panelOverlayStyle.pointerEvents,
        overlayShadow: panelOverlayStyle.boxShadow,
        dividerWidth,
        handleWidth: handleRect.width
      };
    });
    assert(idleDivider, "Expected the pinned-aside divider to be measurable.");
    assert(idleDivider.background === "rgba(0, 0, 0, 0)" && idleDivider.borderWidth === 0 && idleDivider.overlayPointerEvents === "none" && idleDivider.overlayShadow !== "none" && idleDivider.dividerWidth === 2 && idleDivider.handleWidth >= 24, `Expected the idle resize affordance to preserve its hit target above the pointer-transparent aside overlay; got ${JSON.stringify(idleDivider)}.`);

    await handle.hover();
    await page.waitForTimeout(160);
    const activeDivider = await handle.evaluate(element => {
      const style = getComputedStyle(element, "::after");
      return { background: style.backgroundColor, width: Number.parseFloat(style.width) };
    });
    assert(activeDivider.background !== "rgba(0, 0, 0, 0)" && activeDivider.width === 2, `Expected the active resize affordance to reveal its two-pixel interaction rail only on hover; got ${JSON.stringify(activeDivider)}.`);

    const initialWidth = await readAsideWidth(page);
    const ariaValueNow = Number.parseFloat(await handle.getAttribute("aria-valuenow") ?? "");
    assert(Number.isFinite(ariaValueNow), "Expected resize handle to expose aria-valuenow.");
    assert(Math.abs(initialWidth - ariaValueNow) <= 2, `Expected handle aria-valuenow (${ariaValueNow}) to track the current aside width (${initialWidth}).`);

    const handleBox = await handle.boundingBox();
    assert(handleBox, "Expected resize handle to have a measurable bounding box.");

    await page.mouse.move(handleBox.x + (handleBox.width / 2), handleBox.y + (handleBox.height / 2));
    await page.mouse.down();
    await page.mouse.move(handleBox.x - 96, handleBox.y + (handleBox.height / 2), { steps: 12 });
    await page.mouse.up();

    const resizedWidth = await readAsideWidth(page);
    assert(resizedWidth >= initialWidth + 60, `Expected pointer dragging to widen the aside. Initial ${initialWidth}px, resized ${resizedWidth}px.`);
    const isResizingClassApplied = await application.evaluate(element => element.classList.contains("is-resizing-aside"));
    assert(!isResizingClassApplied, "Expected the resizing class to be removed after pointer drag completes.");

    await page.reload({ waitUntil: "networkidle" });
    await waitForFonts(page);
    await disableDemoChromeHitTesting(page);
    const persistedWidth = await readAsideWidth(page);
    assert(Math.abs(persistedWidth - resizedWidth) <= 2, `Expected resized aside width to persist after reload. Resized ${resizedWidth}px, reloaded ${persistedWidth}px.`);

    const minWidth = Number.parseFloat(await handle.getAttribute("aria-valuemin") ?? "");
    const maxWidth = Number.parseFloat(await handle.getAttribute("aria-valuemax") ?? "");
    assert(Number.isFinite(minWidth) && Number.isFinite(maxWidth), "Expected resize handle to expose aria-valuemin and aria-valuemax.");

    await handle.scrollIntoViewIfNeeded();
    await handle.focus();
    await page.keyboard.press("Home");
    const homeWidth = await readAsideWidth(page);
    assert(Math.abs(homeWidth - minWidth) <= 2, `Expected Home to clamp the aside to its minimum width. Min ${minWidth}px, got ${homeWidth}px.`);

    await handle.scrollIntoViewIfNeeded();
    await handle.focus();
    await page.keyboard.press("End");
    const endWidth = await readAsideWidth(page);
    assert(Math.abs(endWidth - maxWidth) <= 2, `Expected End to clamp the aside to its maximum width. Max ${maxWidth}px, got ${endWidth}px.`);

    await handle.dblclick();
    await page.reload({ waitUntil: "networkidle" });
    await waitForFonts(page);
  await disableDemoChromeHitTesting(page);
    const resetWidth = await readAsideWidth(page);
    assert(Math.abs(resetWidth - initialWidth) <= 2, `Expected double-click reset to restore the default aside width. Default ${initialWidth}px, got ${resetWidth}px.`);
  } finally {
    await browser.close();
  }
}

async function verifyDrawerOverlay(origin: string): Promise<void> {
  const route = "/demo/components/drawer-panel.html";
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 900 }
    });

    await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await waitForFonts(page);
  await disableDemoChromeHitTesting(page);

    const application = page.locator(".bf-application");
    const drawer = page.locator("#drawer-panel-demo");
    const overlay = page.locator(".bf-application-overlay");
    const toggle = page.locator("[data-panel-drawer-toggle]");

    await application.waitFor({ state: "visible" });
    await drawer.waitFor({ state: "visible" });

    const openGeometry = await page.evaluate(() => {
      const app = document.querySelector(".bf-application");
      const aside = document.querySelector<HTMLElement>("#drawer-panel-demo");
      if (!(app instanceof HTMLElement) || !(aside instanceof HTMLElement)) {
        return null;
      }

      const appRect = app.getBoundingClientRect();
      const asideRect = aside.getBoundingClientRect();
      const asideStyle = getComputedStyle(aside);
      const asidePaint = getComputedStyle(aside, "::after");
      return {
        appTop: appRect.top,
        appBottom: appRect.bottom,
        appRight: appRect.right,
        asideTop: asideRect.top,
        asideBottom: asideRect.bottom,
        asideRight: asideRect.right,
        asideWidth: asideRect.width,
        asideHeight: asideRect.height,
        borderInlineStartWidth: Number.parseFloat(asideStyle.borderInlineStartWidth),
        rootShadow: asideStyle.boxShadow,
        overlayShadow: asidePaint.boxShadow,
        overlayPointerEvents: asidePaint.pointerEvents
      };
    });

    assert(openGeometry, "Expected drawer geometry to be measurable.");
    assert(openGeometry.asideHeight >= openGeometry.appBottom - openGeometry.appTop - 2, `Expected open drawer to span the application height. App ${openGeometry.appBottom - openGeometry.appTop}px, drawer ${openGeometry.asideHeight}px.`);
    assert(Math.abs(openGeometry.asideTop - openGeometry.appTop) <= 2, `Expected open drawer to attach to the top edge of the application. App top ${openGeometry.appTop}px, drawer top ${openGeometry.asideTop}px.`);
    assert(Math.abs(openGeometry.asideBottom - openGeometry.appBottom) <= 2, `Expected open drawer to attach to the bottom edge of the application. App bottom ${openGeometry.appBottom}px, drawer bottom ${openGeometry.asideBottom}px.`);
    assert(Math.abs(openGeometry.asideRight - openGeometry.appRight) <= 2, `Expected open drawer to attach to the right edge of the application. App right ${openGeometry.appRight}px, drawer right ${openGeometry.asideRight}px.`);
    assert(openGeometry.asideWidth >= 320, `Expected open drawer to have a substantial visible width. Got ${openGeometry.asideWidth}px.`);
    assert(openGeometry.borderInlineStartWidth === 0 && openGeometry.rootShadow === "none" && openGeometry.overlayShadow !== "none" && openGeometry.overlayPointerEvents === "none", `Expected the open drawer edge and elevation to share its pointer-transparent overlay without layout paint; got ${JSON.stringify(openGeometry)}.`);

    await toggle.click();
    await page.waitForTimeout(220);
    const closedState = await page.evaluate(() => {
      const app = document.querySelector(".bf-application");
      const aside = document.querySelector<HTMLElement>("#drawer-panel-demo");
      const overlayElement = document.querySelector<HTMLElement>(".bf-application-overlay");
      if (!(app instanceof HTMLElement) || !(aside instanceof HTMLElement) || !(overlayElement instanceof HTMLElement)) {
        return null;
      }

      return {
        appOpen: app.classList.contains("is-drawer-expanded"),
        drawerOpen: aside.classList.contains("is-open"),
        ariaHidden: aside.getAttribute("aria-hidden"),
        overlayHidden: overlayElement.getAttribute("aria-hidden")
      };
    });

    assert(closedState, "Expected closed drawer state to be measurable.");
    assert(!closedState.appOpen, "Expected drawer toggle to remove the application open class.");
    assert(!closedState.drawerOpen, "Expected drawer toggle to remove the drawer open class.");
    assert(closedState.ariaHidden === "true", `Expected closed drawer aria-hidden to be true, got ${closedState.ariaHidden}.`);
    assert(closedState.overlayHidden === "true", `Expected closed overlay aria-hidden to be true, got ${closedState.overlayHidden}.`);

    await toggle.click();
    await page.waitForTimeout(220);
    const reopenedState = await page.evaluate(() => {
      const app = document.querySelector(".bf-application");
      const aside = document.querySelector<HTMLElement>("#drawer-panel-demo");
      if (!(app instanceof HTMLElement) || !(aside instanceof HTMLElement)) {
        return null;
      }

      const asideRect = aside.getBoundingClientRect();
      return {
        appOpen: app.classList.contains("is-drawer-expanded"),
        drawerOpen: aside.classList.contains("is-open"),
        ariaHidden: aside.getAttribute("aria-hidden"),
        asideHeight: asideRect.height
      };
    });

    assert(reopenedState, "Expected reopened drawer state to be measurable.");
    assert(reopenedState.appOpen, "Expected drawer toggle to restore the application open class.");
    assert(reopenedState.drawerOpen, "Expected drawer toggle to restore the drawer open class.");
    assert(reopenedState.ariaHidden === "false", `Expected reopened drawer aria-hidden to be false, got ${reopenedState.ariaHidden}.`);
    assert(reopenedState.asideHeight >= 200, `Expected reopened drawer to remain visibly tall. Got ${reopenedState.asideHeight}px.`);

    const overlayBox = await overlay.boundingBox();
    assert(overlayBox, "Expected overlay to expose a measurable bounding box.");
    await page.mouse.click(
      Math.max(overlayBox.x + 24, 240),
      overlayBox.y + (overlayBox.height / 2)
    );
    await page.waitForTimeout(220);
    const overlayCloseState = await page.evaluate(() => {
      const app = document.querySelector(".bf-application");
      const aside = document.querySelector<HTMLElement>("#drawer-panel-demo");
      if (!(app instanceof HTMLElement) || !(aside instanceof HTMLElement)) {
        return null;
      }

      return {
        appOpen: app.classList.contains("is-drawer-expanded"),
        drawerOpen: aside.classList.contains("is-open")
      };
    });

    assert(overlayCloseState, "Expected overlay-close drawer state to be measurable.");
    assert(!overlayCloseState.appOpen && !overlayCloseState.drawerOpen, "Expected clicking the overlay to close the drawer.");
  } finally {
    await browser.close();
  }
}

async function verifyApplicationLayout(origin: string): Promise<void> {
  const route = "/demo/components/application-layout.html";
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 960 }
    });

    for (const boundary of [
      { width: 640, persistent: false, columns: 1, label: "at a narrow pattern allocation" },
      { width: 767, persistent: false, columns: 2, label: "below 48rem after the drawer releases space" },
      { width: 768, persistent: true, columns: 2, allocation: 624, label: "at the first persistent-navigation viewport after the approved grid-gutter inset" },
      { width: 775, persistent: true, columns: 2, allocation: 631, label: "above the intrinsic split threshold after the approved grid-gutter inset" }
    ] as const) {
      await page.setViewportSize({ width: boundary.width, height: 960 });
      await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
      const state = await page.evaluate(() => {
        const application = document.querySelector<HTMLElement>(".bf-application");
        const navigation = document.querySelector<HTMLElement>("#application-layout-navigation");
        const drawer = navigation?.querySelector<HTMLElement>(".bf-navigation-drawer");
        const overlay = navigation?.querySelector<HTMLElement>(".bf-navigation-overlay");
        for (const aside of application?.querySelectorAll(":scope > .bf-aside") ?? []) aside.remove();
        const content = application?.querySelector<HTMLElement>(".bf-main .bf-panel-content");
        if (!application || !navigation || !drawer || !overlay || !content) return null;

        const fixture = document.createElement("div");
        fixture.innerHTML = `
          <section class="bf-basic-section">
            <div class="bf-basic-section-layout">
              <div class="bf-basic-section-header">Header</div>
              <div class="bf-basic-section-content">Content</div>
            </div>
          </section>
          <section class="bf-tiered-list">
            <div class="bf-tiered-list-header">
              <div>Title</div>
              <div>Description</div>
            </div>
          </section>
        `;
        content.append(fixture);
        const basicLayout = fixture.querySelector<HTMLElement>(".bf-basic-section-layout");
        const tieredHeader = fixture.querySelector<HTMLElement>(".bf-tiered-list-header");
        return {
          areas: getComputedStyle(application).gridTemplateAreas,
          basicAllocation: basicLayout?.getBoundingClientRect().width ?? 0,
          basicColumns: basicLayout ? getComputedStyle(basicLayout).gridTemplateColumns.split(/\s+/).filter(Boolean).length : 0,
          drawerHidden: drawer.getAttribute("aria-hidden"),
          drawerPosition: getComputedStyle(drawer).position,
          overlayDisplay: getComputedStyle(overlay).display,
          tieredHeaderColumns: tieredHeader ? getComputedStyle(tieredHeader).gridTemplateColumns.split(/\s+/).filter(Boolean).length : 0
        };
      });
      assert(state, `Expected application navigation state ${boundary.label}.`);
      assert(state.areas.includes('"navigation main') === boundary.persistent, `Expected application navigation persistence to switch ${boundary.label}; got ${JSON.stringify(state)}.`);
      assert(state.drawerHidden === (boundary.persistent ? "false" : "true"), `Expected application navigation accessibility state to switch ${boundary.label}; got ${JSON.stringify(state)}.`);
      assert(state.drawerPosition === (boundary.persistent ? "relative" : "fixed"), `Expected application navigation drawer positioning to retain an overlay anchor while switching ${boundary.label}; got ${JSON.stringify(state)}.`);
      assert((state.overlayDisplay === "none") === boundary.persistent, `Expected application navigation overlay lifecycle to switch ${boundary.label}; got ${JSON.stringify(state)}.`);
      if ("allocation" in boundary) {
        assert(state.basicAllocation === boundary.allocation, `Expected the root-owned App panel inset to leave a ${boundary.allocation}px basic-section allocation ${boundary.label}; got ${JSON.stringify(state)}.`);
      }
      assert(state.basicColumns === boundary.columns, `Expected application basic-section to use ${boundary.columns} column(s) ${boundary.label}; got ${JSON.stringify(state)}.`);
      assert(state.tieredHeaderColumns === boundary.columns, `Expected application tiered-list header to use ${boundary.columns} column(s) ${boundary.label}; got ${JSON.stringify(state)}.`);
    }

    const thresholdCases = await page.evaluate(() => [619, 620, 621].map(width => {
      const fixture = document.createElement("section");
      fixture.className = "bf-basic-section";
      fixture.style.cssText = `inline-size:${width}px;position:fixed;visibility:hidden`;
      fixture.innerHTML = `<div class="bf-basic-section-layout"><div class="bf-basic-section-header">Header</div><div class="bf-basic-section-content">Content</div></div>`;
      document.body.append(fixture);
      const layout = fixture.querySelector<HTMLElement>(".bf-basic-section-layout");
      const result = {
        allocation: layout?.getBoundingClientRect().width ?? 0,
        columns: layout ? getComputedStyle(layout).gridTemplateColumns.split(/\s+/).filter(Boolean).length : 0,
        width
      };
      fixture.remove();
      return result;
    }));
    assert(thresholdCases[0].allocation === 619 && thresholdCases[0].columns === 1 && thresholdCases[1].allocation === 620 && thresholdCases[1].columns === 2 && thresholdCases[2].allocation === 621 && thresholdCases[2].columns === 2, `Expected the intrinsic 620px BasicSection split to hold immediately below, at, and above its sourced threshold; got ${JSON.stringify(thresholdCases)}.`);

    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await page.locator("[data-page-chrome-tier-select]").selectOption("editorial");
    await page.waitForFunction(() => document.querySelector<HTMLLinkElement>("link[data-bundle-tier]")?.dataset.bundleTier === "editorial");
    await disableDemoChromeHitTesting(page);

    const viewportFillState = await page.evaluate(() => {
      const application = document.querySelector<HTMLElement>(".bf-application");
      if (!(application instanceof HTMLElement)) {
        return null;
      }

      document.body.classList.remove("bf-tier-app");
      document.body.classList.add("bf-tier-editorial");
      application.removeAttribute("style");
      application.classList.add("is-fill");
      document.body.replaceChildren(application);
      const rect = application.getBoundingClientRect();
      return {
        blockSize: getComputedStyle(application).blockSize,
        gridGapInline: getComputedStyle(application).getPropertyValue("--bf-grid-gap-inline").trim(),
        height: rect.height,
        bottom: rect.bottom
      };
    });

    assert(viewportFillState, "Expected full-viewport application state to be measurable.");
    assert(viewportFillState.blockSize === "960px", `Expected the full-viewport application modifier to resolve against the dynamic viewport. Got block-size=${viewportFillState.blockSize}.`);
    assert(viewportFillState.gridGapInline === "1.5rem", `Expected application gutters to remain 1.5rem under editorial typography. Got --bf-grid-gap-inline=${viewportFillState.gridGapInline}.`);
    assert(Math.abs(viewportFillState.height - 960) <= 1, `Expected the full-viewport application modifier to occupy the viewport height. Got height=${viewportFillState.height}px.`);
    assert(Math.abs(viewportFillState.bottom - 960) <= 1, `Expected the full-viewport application modifier to reach the viewport bottom edge. Got bottom=${viewportFillState.bottom}px.`);

    const panelFooterState = await page.evaluate(async () => {
      const content = document.querySelector<HTMLElement>(".bf-main .bf-panel-content");
      const mainFooter = document.querySelector<HTMLElement>("[data-application-layout-main-footer]");
      if (!content || !mainFooter) return null;

      const pressure = document.createElement("div");
      pressure.style.blockSize = "1200px";
      pressure.style.flex = "0 0 auto";
      pressure.setAttribute("aria-hidden", "true");
      content.append(pressure);

      const beforeTop = mainFooter.getBoundingClientRect().top;
      content.scrollTop = 200;
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

      return {
        beforeTop,
        afterTop: mainFooter.getBoundingClientRect().top,
        mainMinBlockSize: getComputedStyle(mainFooter).minBlockSize,
        mainPaddingBlockStart: getComputedStyle(mainFooter).paddingBlockStart,
        scrollTop: content.scrollTop
      };
    });

    assert(panelFooterState, "Expected both application panel footers to be measurable.");
    assert(panelFooterState.scrollTop > 0, "Expected the main panel content to scroll under pressure.");
    assert(Math.abs(panelFooterState.afterTop - panelFooterState.beforeTop) <= 1, `Expected the main panel footer to stay fixed while panel content scrolls. Got before=${panelFooterState.beforeTop}px, after=${panelFooterState.afterTop}px.`);
    assert(Number.parseFloat(panelFooterState.mainMinBlockSize) > 0, `Expected the main panel footer to expose a minimum block size. Got ${panelFooterState.mainMinBlockSize}.`);
    assert(panelFooterState.mainPaddingBlockStart === "0px", `Expected panel footer content to rely on child control nudges instead of container start padding. Got ${panelFooterState.mainPaddingBlockStart}.`);

    const responsiveBrandState = await page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>(".bf-navigation-bar.is-responsive");
      const compactBrand = bar?.querySelector<HTMLElement>(".bf-top-navigation-logo.is-canonical-tagged");
      const drawerBrand = document.querySelector<HTMLElement>(".bf-navigation-drawer .bf-top-navigation-logo.is-canonical-tagged");
      const tag = compactBrand?.querySelector<HTMLElement>(".bf-top-navigation-logo-tag");
      if (!bar || !compactBrand || !drawerBrand || !tag) {
        return null;
      }

      return {
        barDisplay: getComputedStyle(bar).display,
        compactVisible: compactBrand.checkVisibility(),
        drawerVisible: drawerBrand.checkVisibility(),
        tagHeight: tag.getBoundingClientRect().height,
        tagWidth: tag.getBoundingClientRect().width,
        visibleHomeLinks: Array.from(document.querySelectorAll<HTMLElement>("a[aria-label='MAAS control plane home']"))
          .filter(link => getComputedStyle(link).visibility !== "hidden" && link.getBoundingClientRect().width > 0).length
      };
    });

    assert(responsiveBrandState, "Expected the responsive application brand to be measurable.");
    assert(responsiveBrandState.barDisplay !== "none" && responsiveBrandState.compactVisible && !responsiveBrandState.drawerVisible, `Expected collapsed desktop navigation to expose only its compact brand. Got ${JSON.stringify(responsiveBrandState)}.`);
    assert(responsiveBrandState.visibleHomeLinks === 1, `Expected exactly one visible application-home link while collapsed. Got ${responsiveBrandState.visibleHomeLinks}.`);
    assert(Math.abs(responsiveBrandState.tagWidth - 22) <= 1 && Math.abs(responsiveBrandState.tagHeight - 38) <= 1, `Expected the compact Canonical tag to retain 22x38px geometry. Got ${responsiveBrandState.tagWidth}x${responsiveBrandState.tagHeight}px.`);

    const navigation = page.locator("#application-layout-navigation");
    const menuToggle = page.locator("[data-application-layout-toggle]").first();
    const pinToggle = page.locator("[data-application-layout-pin]");

    await navigation.waitFor({ state: "visible" });
    await menuToggle.waitFor({ state: "visible" });

    const collapsedWidth = await navigation.evaluate(element => element.getBoundingClientRect().width);
    assert(collapsedWidth <= 96, `Expected collapsed application navigation to stay narrow. Got ${collapsedWidth}px.`);

    const collapsedGeometry = await navigation.evaluate(element => {
      const links = Array.from(element.querySelectorAll<HTMLElement>(".bf-side-navigation-list > .bf-side-navigation-item > .bf-side-navigation-link"));
      const referenceBlockSize = links[0]?.getBoundingClientRect().height ?? 0;
      return links.map(link => {
        const linkRect = link.getBoundingClientRect();
        const icon = link.querySelector<HTMLElement>(".bf-side-navigation-icon");
        const iconRect = icon?.getBoundingClientRect();
        return {
          blockSize: linkRect.height,
          referenceBlockSize,
          iconCenterDelta: iconRect ? Math.abs(((iconRect.top + iconRect.bottom) / 2) - ((linkRect.top + linkRect.bottom) / 2)) : null,
          iconTransform: icon ? getComputedStyle(icon).transform : null
        };
      });
    });
    assert(collapsedGeometry.length > 0, "Expected collapsed application navigation rows to be measurable.");
    collapsedGeometry.forEach((row, index) => {
      assert(row.referenceBlockSize > 0 && (row.blockSize === 0 || Math.abs(row.blockSize - row.referenceBlockSize) <= 1), `Expected visible collapsed navigation row ${index + 1} to retain the shared single-line navigation height. Got row=${row.blockSize}px, reference=${row.referenceBlockSize}px.`);
      if (row.iconCenterDelta !== null) {
        assert(row.iconCenterDelta <= 1, `Expected collapsed navigation icon ${index + 1} to remain centred in its compact row. Got delta=${row.iconCenterDelta}px.`);
        assert(row.iconTransform === "none", `Expected collapsed navigation icon ${index + 1} to reset the expanded optical offset. Got transform=${row.iconTransform}.`);
      }
    });
    assert(await page.getByRole("link", { name: "Dashboard", exact: true }).count() === 1, "Expected the visually collapsed Dashboard label to remain the link accessible name.");

    await menuToggle.click({ force: true });
    await page.waitForTimeout(180);

    const expandedState = await page.evaluate(() => {
      const applicationElement = document.querySelector<HTMLElement>(".bf-application");
      const navigationElement = document.querySelector<HTMLElement>("#application-layout-navigation");
      const drawerElement = navigationElement?.querySelector<HTMLElement>(".bf-navigation-drawer");
      const panelElement = drawerElement?.querySelector<HTMLElement>(".bf-panel");
      const toggleElement = document.querySelector<HTMLElement>("[data-application-layout-toggle]");
      const responsiveBar = document.querySelector<HTMLElement>(".bf-navigation-bar.is-responsive");
      if (!(applicationElement instanceof HTMLElement) || !(navigationElement instanceof HTMLElement) ||
          !(drawerElement instanceof HTMLElement) || !(panelElement instanceof HTMLElement) ||
          !(toggleElement instanceof HTMLElement) || !(responsiveBar instanceof HTMLElement)) {
        return null;
      }

      return {
        applicationBottom: applicationElement.getBoundingClientRect().bottom,
        applicationRows: getComputedStyle(applicationElement).gridTemplateRows,
        applicationAreas: getComputedStyle(applicationElement).gridTemplateAreas,
        collapsed: navigationElement.classList.contains("is-collapsed"),
        drawerBlockSize: getComputedStyle(drawerElement).blockSize,
        drawerBottom: drawerElement.getBoundingClientRect().bottom,
        navigationBlockSize: getComputedStyle(navigationElement).blockSize,
        navigationGridArea: getComputedStyle(navigationElement).gridArea,
        navigationBottom: navigationElement.getBoundingClientRect().bottom,
        panelBottom: panelElement.getBoundingClientRect().bottom,
        responsiveBarDisplay: getComputedStyle(responsiveBar).display,
        responsiveBarPosition: getComputedStyle(responsiveBar).position,
        responsiveBarVisibility: getComputedStyle(responsiveBar).visibility,
        visibleHomeLinks: Array.from(document.querySelectorAll<HTMLElement>("a[aria-label='MAAS control plane home']"))
          .filter(link => getComputedStyle(link).visibility !== "hidden" && link.getBoundingClientRect().width > 0).length,
        width: navigationElement.getBoundingClientRect().width,
        expanded: toggleElement.getAttribute("aria-expanded")
      };
    });

    assert(expandedState, "Expected expanded application layout state to be measurable.");
    assert(!expandedState.collapsed, "Expected application navigation toggle to expand the navigation.");
    assert(expandedState.width >= 220, `Expected expanded application navigation to be visibly wide. Got ${expandedState.width}px.`);
    assert(expandedState.expanded === "true", `Expected application navigation toggle to expose aria-expanded=true, got ${expandedState.expanded}.`);
    assert(expandedState.responsiveBarDisplay !== "none" && expandedState.responsiveBarPosition === "absolute" && expandedState.responsiveBarVisibility === "hidden" && expandedState.visibleHomeLinks === 1, `Expected wide expanded navigation to collapse the compact bar out of layout and expose exactly one drawer brand. Got ${JSON.stringify(expandedState)}.`);
    assert(Math.abs(expandedState.drawerBottom - expandedState.navigationBottom) <= 1, `Expected desktop navigation drawer to reach the navigation bottom. Got drawer=${expandedState.drawerBottom}px, navigation=${expandedState.navigationBottom}px.`);
    assert(Math.abs(expandedState.panelBottom - expandedState.navigationBottom) <= 1, `Expected desktop navigation panel to reach the navigation bottom. Got panel=${expandedState.panelBottom}px, navigation=${expandedState.navigationBottom}px.`);
    assert(Math.abs(expandedState.navigationBottom - expandedState.applicationBottom) <= 1, `Expected desktop navigation to reach the application bottom. Got ${JSON.stringify(expandedState)}.`);

    const alignedFooterState = await page.evaluate(() => {
      const mainFooter = document.querySelector<HTMLElement>("[data-application-layout-main-footer]");
      const navigationFooter = document.querySelector<HTMLElement>("[data-application-layout-navigation-footer]");
      const navigationList = document.querySelector<HTMLElement>('[data-baseline-label="application layout nav list one"]');
      if (!mainFooter || !navigationFooter || !navigationList) return null;
      const mainFooterStyles = getComputedStyle(mainFooter);
      const navigationFooterStyles = getComputedStyle(navigationFooter);
      const navigationListStyles = getComputedStyle(navigationList);
      return {
        mainBottom: mainFooter.getBoundingClientRect().bottom,
        navigationBottom: navigationFooter.getBoundingClientRect().bottom,
        mainMinBlockSize: mainFooterStyles.minBlockSize,
        mainPaddingBlockStart: mainFooterStyles.paddingBlockStart,
        navigationMinBlockSize: navigationFooterStyles.minBlockSize,
        navigationPaddingBlockStart: navigationFooterStyles.paddingBlockStart,
        navigationListMarginBottom: navigationListStyles.marginBottom,
        navigationListPaddingBottom: navigationListStyles.paddingBottom
      };
    });
    assert(alignedFooterState, "Expected expanded navigation and main panel footers to be measurable.");
    assert(Math.abs(alignedFooterState.mainBottom - alignedFooterState.navigationBottom) <= 1, `Expected navigation and main panel footers to share the bottom edge. Got main=${alignedFooterState.mainBottom}px, navigation=${alignedFooterState.navigationBottom}px.`);
    assert(alignedFooterState.mainMinBlockSize === alignedFooterState.navigationMinBlockSize, `Expected both panel footers to share the same minimum block size. Got main=${alignedFooterState.mainMinBlockSize}, navigation=${alignedFooterState.navigationMinBlockSize}.`);
    assert(alignedFooterState.mainPaddingBlockStart === "0px" && alignedFooterState.navigationPaddingBlockStart === "0px", `Expected both panel footers to remove container start padding. Got main=${alignedFooterState.mainPaddingBlockStart}, navigation=${alignedFooterState.navigationPaddingBlockStart}.`);
    assert(alignedFooterState.navigationListPaddingBottom === "0px", `Expected side-navigation list groups to remove block-end padding. Got ${alignedFooterState.navigationListPaddingBottom}.`);
    assert(alignedFooterState.navigationListMarginBottom === "0px", `Expected side-navigation list groups not to add block-end margin. Got ${alignedFooterState.navigationListMarginBottom}.`);

    const navigationBrandState = await page.evaluate(() => {
      const header = document.querySelector<HTMLElement>("[data-navigation-brand-header]");
      const panel = header?.closest<HTMLElement>(".bf-panel");
      const logo = header?.querySelector<HTMLElement>(".bf-top-navigation-logo.is-canonical-tagged");
      const tag = header?.querySelector<HTMLElement>(".bf-top-navigation-logo-tag");
      const title = header?.querySelector<HTMLElement>(".bf-top-navigation-logo-title");
      if (!header || !panel || !logo || !tag || !title) return null;
      const headerRect = header.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const logoRect = logo.getBoundingClientRect();
      const tagRect = tag.getBoundingClientRect();
      const headerStyles = getComputedStyle(header);
      const panelStyles = getComputedStyle(panel);
      return {
        headerLeft: headerRect.left,
        headerTop: headerRect.top,
        logoWidth: logoRect.width,
        panelWidth: panelRect.width,
        panelLeft: panelRect.left,
        panelTop: panelRect.top,
        panelPaddingBlockStart: Number.parseFloat(panelStyles.paddingBlockStart),
        paddingBlockStart: headerStyles.paddingBlockStart,
        paddingInlineStart: headerStyles.paddingInlineStart,
        tagHeight: tagRect.height,
        tagLeft: tagRect.left,
        tagTop: tagRect.top,
        tagWidth: tagRect.width,
        titleTransform: getComputedStyle(title).transform,
        titleVisible: title.getBoundingClientRect().width > 0
      };
    });

    assert(navigationBrandState, "Expected the application navigation brand to be measurable.");
    assert(navigationBrandState.paddingBlockStart === "0px" && Number.parseFloat(navigationBrandState.paddingInlineStart) > 0, `Expected the navigation-brand header to remove block padding and retain the panel inline inset. Got block=${navigationBrandState.paddingBlockStart}, inline=${navigationBrandState.paddingInlineStart}.`);
    assert(Math.abs(navigationBrandState.headerTop - navigationBrandState.panelTop - navigationBrandState.panelPaddingBlockStart) <= 1 && Math.abs(navigationBrandState.tagTop - navigationBrandState.panelTop) <= 1, `Expected the header to begin at the root-owned surface inset while the Canonical tag extends to the panel edge. Got ${JSON.stringify(navigationBrandState)}.`);
    assert(Math.abs(navigationBrandState.headerLeft - navigationBrandState.panelLeft) <= 1 && Math.abs((navigationBrandState.tagLeft - navigationBrandState.panelLeft) - Number.parseFloat(navigationBrandState.paddingInlineStart)) <= 1, `Expected the Canonical tag to share the panel content inset. Got panel=${navigationBrandState.panelLeft}px, tag=${navigationBrandState.tagLeft}px, inset=${navigationBrandState.paddingInlineStart}.`);
    assert(Math.abs(navigationBrandState.tagWidth - 22) <= 1 && Math.abs(navigationBrandState.tagHeight - 38) <= 1, `Expected the Canonical tag to retain 22x38px geometry. Got ${navigationBrandState.tagWidth}x${navigationBrandState.tagHeight}px.`);
    assert(navigationBrandState.titleTransform === "none", `Expected the navigation-brand title to use the fixed brand-line centre without a second optical transform. Got ${navigationBrandState.titleTransform}.`);
    assert(Math.abs(navigationBrandState.logoWidth - (navigationBrandState.panelWidth - Number.parseFloat(navigationBrandState.paddingInlineStart))) <= 1.5 && navigationBrandState.titleVisible, `Expected the drawer brand and title to occupy the panel width after its live grid-gutter inset. Got ${JSON.stringify(navigationBrandState)}.`);

    const wrappedAlignmentState = await page.evaluate(() => {
      const link = document.querySelector<HTMLElement>("[data-wrapped-navigation-link]");
      const icon = link?.querySelector<HTMLElement>(".bf-side-navigation-icon");
      const label = link?.querySelector<HTMLElement>(".bf-side-navigation-label");
      if (!link || !icon || !label) return null;

      const labelRange = document.createRange();
      labelRange.selectNodeContents(label);
      const lineRects = Array.from(labelRange.getClientRects()).filter(rect => rect.width > 0 && rect.height > 0);
      const iconRect = icon.getBoundingClientRect();

      return {
        alignItems: getComputedStyle(link).alignItems,
        iconBottom: iconRect.bottom,
        iconCenter: (iconRect.top + iconRect.bottom) / 2,
        iconTop: iconRect.top,
        transform: getComputedStyle(icon).transform,
        lines: lineRects.map(rect => ({ bottom: rect.bottom, top: rect.top }))
      };
    });

    assert(wrappedAlignmentState, "Expected the wrapped icon-navigation fixture to be measurable.");
    assert(wrappedAlignmentState.lines.length >= 2, `Expected the icon-navigation pressure label to wrap. Got ${wrappedAlignmentState.lines.length} line(s).`);
    assert(wrappedAlignmentState.alignItems === "baseline", `Expected expanded icon-navigation rows to use baseline alignment. Got ${wrappedAlignmentState.alignItems}.`);
    const firstLine = wrappedAlignmentState.lines[0];
    const secondLine = wrappedAlignmentState.lines[1];
    assert(wrappedAlignmentState.transform === "matrix(1, 0, 0, 1, 0, 3)", `Expected expanded icon-navigation to consume the 3px optical transform. Got ${wrappedAlignmentState.transform}.`);
    assert(wrappedAlignmentState.iconCenter >= firstLine.top - 1 && wrappedAlignmentState.iconCenter <= firstLine.bottom + 1, `Expected the navigation icon center to occupy the first label line. Got iconCenter=${wrappedAlignmentState.iconCenter}px, firstLine=${firstLine.top}-${firstLine.bottom}px.`);
    assert(wrappedAlignmentState.iconBottom <= secondLine.top + 1, `Expected the navigation icon to stay above the second label line. Got iconBottom=${wrappedAlignmentState.iconBottom}px, secondLineTop=${secondLine.top}px.`);

    const navigationCompositionState = await page.evaluate(() => {
      const content = document.querySelector<HTMLElement>("[data-flush-navigation-content]");
      const activeLink = content?.querySelector<HTMLElement>(".bf-side-navigation-link[aria-current='page']");
      const topLevelLink = content?.querySelector<HTMLElement>(".bf-side-navigation-list > .bf-side-navigation-item > .bf-side-navigation-link");
      const activeLabel = activeLink?.querySelector<HTMLElement>(".bf-side-navigation-label");
      const iconLink = content?.querySelector<HTMLElement>(".bf-side-navigation-list > .bf-side-navigation-item > .bf-side-navigation-link");
      const iconLabel = iconLink?.querySelector<HTMLElement>(".bf-side-navigation-label");
      const icon = iconLink?.querySelector<HTMLElement>(".bf-side-navigation-icon");
      const heading = content?.querySelector<HTMLElement>("[data-icon-navigation-heading]");
      const nestedLabel = content?.querySelector<HTMLElement>(".bf-side-navigation-list .bf-side-navigation-list .bf-side-navigation-label");
      const contextSwitcher = content?.querySelector<HTMLSelectElement>("[data-side-navigation-context-switcher] > .bf-field-boundary > select");
      const defaultContent = document.querySelector<HTMLElement>(".bf-main .bf-panel-content");
      const defaultPanel = defaultContent?.closest<HTMLElement>(".bf-panel");
      if (!content || !activeLink || !topLevelLink || !activeLabel || !iconLink || !iconLabel || !icon || !heading || !nestedLabel || !contextSwitcher || !defaultContent || !defaultPanel) {
        return null;
      }

      const baselineProbe = document.createElement("span");
      baselineProbe.style.cssText = "display:block;position:absolute;inline-size:var(--bf-baseline);block-size:0;visibility:hidden";
      content.append(baselineProbe);
      const iconGapProbe = document.createElement("span");
      iconGapProbe.style.cssText = "display:block;position:absolute;inline-size:var(--bf-leading-mark-gap);block-size:0;visibility:hidden";
      content.append(iconGapProbe);
      const gutterProbe = document.createElement("span");
      gutterProbe.style.cssText = "display:block;position:absolute;inline-size:var(--bf-side-navigation-gutter);block-size:0;visibility:hidden";
      topLevelLink.append(gutterProbe);
      const iconSizeProbe = document.createElement("span");
      iconSizeProbe.style.cssText = "display:block;position:absolute;inline-size:var(--bf-side-navigation-icon-size);block-size:0;visibility:hidden";
      topLevelLink.append(iconSizeProbe);
      const fieldInsetProbe = document.createElement("span");
      fieldInsetProbe.style.cssText = "display:block;position:absolute;inline-size:var(--bf-component-inline-inset-field);block-size:0;visibility:hidden";
      content.append(fieldInsetProbe);

      const contentRect = content.getBoundingClientRect();
      const activeRect = activeLink.getBoundingClientRect();
      const activeLabelRect = activeLabel.getBoundingClientRect();
      const contentStyles = getComputedStyle(content);
      const activeStyles = getComputedStyle(activeLink);
      const topLevelStyles = getComputedStyle(topLevelLink);
      const selectedPaintStyles = getComputedStyle(activeLink, "::after");
      const switcherStyles = getComputedStyle(contextSwitcher);
      const defaultContentStyles = getComputedStyle(defaultContent);
      const defaultPanelStyles = getComputedStyle(defaultPanel);
      const baselinePx = baselineProbe.getBoundingClientRect().width;
      const expectedIconGap = iconGapProbe.getBoundingClientRect().width;
      const expectedGutter = gutterProbe.getBoundingClientRect().width;
      const expectedIconSize = iconSizeProbe.getBoundingClientRect().width;
      const expectedFieldInset = fieldInsetProbe.getBoundingClientRect().width;
      baselineProbe.remove();
      iconGapProbe.remove();
      gutterProbe.remove();
      iconSizeProbe.remove();
      fieldInsetProbe.remove();

      return {
        activeBackground: activeStyles.backgroundColor,
        activeBoxShadow: activeStyles.boxShadow,
        activePaintInlineSize: Number.parseFloat(selectedPaintStyles.inlineSize),
        activePaintInsetInlineStart: Number.parseFloat(selectedPaintStyles.insetInlineStart),
        activePaintPointerEvents: selectedPaintStyles.pointerEvents,
        activeLeft: activeRect.left,
        activeRight: activeRect.right,
        contentLeft: contentRect.left,
        contentRight: contentRect.right,
        contentPaddingBlockEnd: contentStyles.paddingBlockEnd,
        contentPaddingBlockStart: contentStyles.paddingBlockStart,
        contentPaddingInlineEnd: contentStyles.paddingInlineEnd,
        contentPaddingInlineStart: contentStyles.paddingInlineStart,
        defaultPaddingInlineStart: defaultContentStyles.paddingInlineStart,
        defaultPanelPaddingInlineStart: defaultPanelStyles.paddingInlineStart,
        headingTextInset: heading.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(heading).paddingInlineStart) - contentRect.left,
        iconGap: iconLabel.getBoundingClientRect().left - icon.getBoundingClientRect().right,
        expectedIconGap,
        expectedGutter,
        expectedIconSize,
        expectedFieldInset,
        iconLabelInset: iconLabel.getBoundingClientRect().left - contentRect.left,
        labelInset: activeLabelRect.left - contentRect.left,
        nestedLabelInset: nestedLabel.getBoundingClientRect().left - contentRect.left,
        contextSwitcherInset: contextSwitcher.getBoundingClientRect().left - contentRect.left,
        contextSwitcherPaddingInlineStart: Number.parseFloat(switcherStyles.paddingInlineStart),
        rowPaddingInlineEnd: Number.parseFloat(activeStyles.paddingInlineEnd),
        nestedPaddingInlineStart: Number.parseFloat(activeStyles.paddingInlineStart),
        topLevelPaddingInlineStart: Number.parseFloat(topLevelStyles.paddingInlineStart),
        baselinePx
      };
    });

    assert(navigationCompositionState, "Expected flush side-navigation composition to be measurable.");
    assert(navigationCompositionState.contentPaddingBlockStart === "0px" && navigationCompositionState.contentPaddingBlockEnd === "0px", `Expected flush navigation content to remove block padding. Got ${navigationCompositionState.contentPaddingBlockStart}/${navigationCompositionState.contentPaddingBlockEnd}.`);
    assert(navigationCompositionState.contentPaddingInlineStart === "0px" && navigationCompositionState.contentPaddingInlineEnd === "0px", `Expected flush navigation content to remove inline padding. Got ${navigationCompositionState.contentPaddingInlineStart}/${navigationCompositionState.contentPaddingInlineEnd}.`);
    assert(Math.abs(navigationCompositionState.activeLeft - navigationCompositionState.contentLeft) <= 1, `Expected active navigation background to reach the content start edge. Got active=${navigationCompositionState.activeLeft}, content=${navigationCompositionState.contentLeft}.`);
    assert(Math.abs(navigationCompositionState.activeRight - navigationCompositionState.contentRight) <= 1, `Expected active navigation background to reach the content end edge. Got active=${navigationCompositionState.activeRight}, content=${navigationCompositionState.contentRight}.`);
    assert(navigationCompositionState.activeBackground !== "rgba(0, 0, 0, 0)", `Expected active navigation row to retain a visible background. Got ${navigationCompositionState.activeBackground}.`);
    assert(navigationCompositionState.activeBoxShadow === "none" && navigationCompositionState.activePaintPointerEvents === "none" && navigationCompositionState.activePaintInlineSize > 0 && navigationCompositionState.activePaintInsetInlineStart === 0, `Expected active navigation paint to occupy the start gutter without affecting layout: ${JSON.stringify(navigationCompositionState)}.`);
    assert(Math.abs(navigationCompositionState.labelInset - (navigationCompositionState.expectedGutter + navigationCompositionState.expectedIconSize + navigationCompositionState.expectedIconGap)) <= 1, `Expected the SideNavigation label keyline to equal gutter + icon + gap. Got ${JSON.stringify(navigationCompositionState)}.`);
    assert(Math.abs(navigationCompositionState.iconGap - navigationCompositionState.expectedIconGap) <= 1, `Expected icon-navigation labels to use the shared Canonical mark gap. Got ${navigationCompositionState.iconGap}px versus ${navigationCompositionState.expectedIconGap}px.`);
    assert(Math.abs(navigationCompositionState.headingTextInset - navigationCompositionState.iconLabelInset) <= 1, `Expected icon-navigation headings and labels to share an inline start. Got heading=${navigationCompositionState.headingTextInset}px, label=${navigationCompositionState.iconLabelInset}px.`);
    assert(Math.abs(navigationCompositionState.nestedPaddingInlineStart - navigationCompositionState.topLevelPaddingInlineStart) <= 0.1 && Math.abs(navigationCompositionState.nestedLabelInset - navigationCompositionState.iconLabelInset) <= 1, `Expected nested SideNavigation labels to retain their parent keyline. Got ${JSON.stringify(navigationCompositionState)}.`);
    assert(Math.abs(navigationCompositionState.contextSwitcherInset - navigationCompositionState.iconLabelInset) <= 1 && Math.abs(navigationCompositionState.contextSwitcherPaddingInlineStart - navigationCompositionState.expectedFieldInset) <= 0.1, `Expected the ContextSwitcher box to begin on the label keyline and retain the field inset. Got ${JSON.stringify(navigationCompositionState)}.`);
    assert(Math.abs(navigationCompositionState.rowPaddingInlineEnd - navigationCompositionState.expectedGutter) <= 0.1, `Expected SideNavigation rows to retain the grid-margin end gutter. Got ${JSON.stringify(navigationCompositionState)}.`);
    assert(navigationCompositionState.defaultPaddingInlineStart === "0px" && Number.parseFloat(navigationCompositionState.defaultPanelPaddingInlineStart) > 0, `Expected ordinary panel content to rely on the root-owned surface inset. Got ${JSON.stringify(navigationCompositionState)}.`);

    await pinToggle.evaluate(element => {
      if (element instanceof HTMLElement) {
        element.click();
      }
    });
    await page.waitForTimeout(120);

    const pinnedState = await page.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#application-layout-navigation");
      const pinElement = document.querySelector<HTMLElement>("[data-application-layout-pin]");
      if (!(navigationElement instanceof HTMLElement) || !(pinElement instanceof HTMLElement)) {
        return null;
      }

      return {
        pinned: navigationElement.classList.contains("is-pinned"),
        pressed: pinElement.getAttribute("aria-pressed")
      };
    });

    assert(pinnedState, "Expected pinned application layout state to be measurable.");
    assert(pinnedState.pinned, "Expected pin control to apply the pinned navigation state.");
    assert(pinnedState.pressed === "true", `Expected pin control aria-pressed=true after toggling, got ${pinnedState.pressed}.`);

    const mobilePage = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 390, height: 960 }
    });

    await mobilePage.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await waitForFonts(mobilePage);

    const mobileToggle = mobilePage.locator("[data-application-layout-toggle]").first();
    const mobileCollapsedBrandState = await mobilePage.evaluate(() => {
      const compactBrand = document.querySelector<HTMLElement>(".bf-navigation-bar.is-responsive .bf-top-navigation-logo");
      const drawerBrand = document.querySelector<HTMLElement>(".bf-navigation-drawer .bf-top-navigation-logo");
      const application = document.querySelector<HTMLElement>(".bf-application");
      const bar = document.querySelector<HTMLElement>(".bf-navigation-bar.is-responsive");
      const compactRect = compactBrand?.getBoundingClientRect();
      const drawerRect = drawerBrand?.getBoundingClientRect();
      const drawer = drawerBrand?.closest<HTMLElement>(".bf-navigation-drawer");
      return {
        barAtApplicationStart: Boolean(application && bar && Math.abs(bar.getBoundingClientRect().top - application.getBoundingClientRect().top) <= 1),
        compactVisible: Boolean(compactBrand && compactRect && getComputedStyle(compactBrand).visibility === "visible" && compactRect.width > 0 && compactRect.right > 0 && compactRect.left < innerWidth),
        drawerVisible: Boolean(drawerBrand && drawerRect && drawer && getComputedStyle(drawerBrand).visibility === "visible" && getComputedStyle(drawer).visibility === "visible" && drawerRect.width > 0 && drawerRect.right > 0 && drawerRect.left < innerWidth),
        visibleHomeLinks: Array.from(document.querySelectorAll<HTMLElement>("a[aria-label='MAAS control plane home']"))
          .filter(link => {
            const rect = link.getBoundingClientRect();
            const ownerDrawer = link.closest<HTMLElement>(".bf-navigation-drawer");
            return getComputedStyle(link).visibility === "visible" && (!ownerDrawer || getComputedStyle(ownerDrawer).visibility === "visible") && rect.width > 0 && rect.right > 0 && rect.left < innerWidth;
          }).length
      };
    });
    assert(mobileCollapsedBrandState.barAtApplicationStart && mobileCollapsedBrandState.compactVisible && !mobileCollapsedBrandState.drawerVisible && mobileCollapsedBrandState.visibleHomeLinks === 1, `Expected narrow collapsed navigation to expose one compact brand in the application-start row. Got ${JSON.stringify(mobileCollapsedBrandState)}.`);

    const readApplicationChromeState = () => mobilePage.evaluate(() => {
      const sharedNavigation = document.querySelector<HTMLElement>(".pc-nav");
      const sharedHeader = document.querySelector<HTMLElement>(".pc-header");
      const sharedFooter = document.querySelector<HTMLElement>(".pc-footer");
      const sharedToggle = sharedNavigation?.querySelector<HTMLElement>(":scope > .bf-side-navigation > .bf-side-navigation-toggle");
      const sharedControls = {
        baseline: document.querySelector<HTMLElement>("[data-page-chrome-baseline-toggle]"),
        pages: sharedToggle,
        tier: document.querySelector<HTMLElement>("[data-page-chrome-tier-select]"),
        tone: document.querySelector<HTMLElement>("[data-page-chrome-tone-toggle]"),
        version: document.querySelector<HTMLElement>("[data-page-chrome-version-select]")
      };
      const drawerBrand = document.querySelector<HTMLElement>(".bf-navigation-drawer .bf-top-navigation-link");
      const pin = document.querySelector<HTMLElement>("[data-application-layout-pin]");
      const close = document.querySelector<HTMLElement>("[data-application-layout-close]");
      if (!sharedNavigation || !sharedHeader || !sharedFooter || !sharedToggle || !drawerBrand || !pin || !close) return null;

      const headerRect = sharedHeader.getBoundingClientRect();
      const footerRect = sharedFooter.getBoundingClientRect();
      const hitStates = Object.fromEntries(Object.entries({ brand: drawerBrand, close, pin, sharedToggle }).map(([name, target]) => {
        const rect = target.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + (rect.width / 2), rect.top + (rect.height / 2));
        const label = target.closest("label");
        return [name, { area: rect.width * rect.height, targetHit: Boolean(hit && (target.contains(hit) || label?.contains(hit))) }];
      })) as Record<string, { area: number; targetHit: boolean }>;
      const focusableSelector = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
      const renderedDescendantCounts = Object.fromEntries(Object.entries({ footer: sharedFooter, header: sharedHeader, navigation: sharedNavigation }).map(([name, owner]) => [name, Array.from(owner.querySelectorAll<HTMLElement>(focusableSelector)).filter(element => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility === "visible" && rect.width > 0 && rect.height > 0;
      }).length])) as Record<string, number>;
      const sharedControlHits = Object.fromEntries(Object.entries(sharedControls).map(([name, target]) => {
        if (!target) return [name, false];
        const rect = target.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + (rect.width / 2), rect.top + (rect.height / 2));
        return [name, Boolean(hit && (target.contains(hit) || target.closest("label")?.contains(hit)))];
      })) as Record<string, boolean>;
      return {
        brand: hitStates.brand,
        close: hitStates.close,
        footerBoxRetained: footerRect.width > 0 && footerRect.height > 0,
        footerVisibility: getComputedStyle(sharedFooter).visibility,
        headerBoxRetained: headerRect.width > 0 && headerRect.height > 0,
        headerVisibility: getComputedStyle(sharedHeader).visibility,
        navigationDisplay: getComputedStyle(sharedNavigation).display,
        pin: hitStates.pin,
        renderedDescendants: renderedDescendantCounts,
        sharedControlHits,
        sharedToggle: hitStates.sharedToggle
      };
    });

    const closedChromeState = await readApplicationChromeState();
    assert(closedChromeState?.navigationDisplay !== "none" && closedChromeState.headerVisibility === "visible" && closedChromeState.footerVisibility === "visible" && Object.values(closedChromeState.sharedControlHits).every(Boolean), `Expected collapsed mobile ApplicationLayout to retain hit-testable Pages and all four shared footer controls; got ${JSON.stringify(closedChromeState)}.`);
    await mobileToggle.click();
    await mobilePage.waitForTimeout(180);

    const mobileOpenState = await mobilePage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#application-layout-navigation");
      const overlayElement = document.querySelector<HTMLElement>(".bf-navigation-overlay");
      const drawerElement = document.querySelector<HTMLElement>(".bf-navigation-drawer");
      const responsiveBar = document.querySelector<HTMLElement>(".bf-navigation-bar.is-responsive");
      const compactBrand = responsiveBar?.querySelector<HTMLElement>(".bf-top-navigation-logo");
      const drawerBrand = drawerElement?.querySelector<HTMLElement>(".bf-top-navigation-logo");
      if (!(navigationElement instanceof HTMLElement) || !(overlayElement instanceof HTMLElement) || !(drawerElement instanceof HTMLElement) ||
          !(responsiveBar instanceof HTMLElement) || !(compactBrand instanceof HTMLElement) || !(drawerBrand instanceof HTMLElement)) {
        return null;
      }
      const compactRect = compactBrand.getBoundingClientRect();
      const drawerBrandRect = drawerBrand.getBoundingClientRect();

      return {
        collapsed: navigationElement.classList.contains("is-collapsed"),
        overlayHidden: overlayElement.getAttribute("aria-hidden"),
        drawerHidden: drawerElement.getAttribute("aria-hidden"),
        drawerLeft: drawerElement.getBoundingClientRect().left,
        responsiveBarDisplay: getComputedStyle(responsiveBar).display,
        compactBrandVisible: getComputedStyle(compactBrand).visibility === "visible" && compactRect.width > 0 && compactRect.right > 0 && compactRect.left < innerWidth,
        drawerBrandVisible: getComputedStyle(drawerBrand).visibility === "visible" && getComputedStyle(drawerElement).visibility === "visible" && drawerBrandRect.width > 0 && drawerBrandRect.right > 0 && drawerBrandRect.left < innerWidth,
        visibleHomeLinks: Array.from(document.querySelectorAll<HTMLElement>("a[aria-label='MAAS control plane home']"))
          .filter(link => {
            const rect = link.getBoundingClientRect();
            const ownerDrawer = link.closest<HTMLElement>(".bf-navigation-drawer");
            return getComputedStyle(link).visibility === "visible" && (!ownerDrawer || getComputedStyle(ownerDrawer).visibility === "visible") && rect.width > 0 && rect.right > 0 && rect.left < innerWidth;
          }).length
      };
    });

    assert(mobileOpenState, "Expected mobile application layout state to be measurable.");
    assert(!mobileOpenState.collapsed, "Expected mobile application layout toggle to open the drawer.");
    assert(mobileOpenState.overlayHidden === "false", `Expected mobile navigation overlay to be visible, got aria-hidden=${mobileOpenState.overlayHidden}.`);
    assert(mobileOpenState.drawerHidden === "false", `Expected mobile navigation drawer to be visible, got aria-hidden=${mobileOpenState.drawerHidden}.`);
    assert(mobileOpenState.drawerLeft >= -2, `Expected mobile navigation drawer to be aligned to the viewport edge, got left=${mobileOpenState.drawerLeft}.`);
    assert(mobileOpenState.responsiveBarDisplay !== "none" && !mobileOpenState.compactBrandVisible && mobileOpenState.drawerBrandVisible && mobileOpenState.visibleHomeLinks === 1, `Expected narrow expanded navigation to retain its bar controls while exposing only the drawer brand. Got ${JSON.stringify(mobileOpenState)}.`);

    const openChromeState = await readApplicationChromeState();
    assert(openChromeState?.navigationDisplay === "none" && openChromeState.headerVisibility === "hidden" && openChromeState.footerVisibility === "hidden" && openChromeState.headerBoxRetained && openChromeState.footerBoxRetained && Object.values(openChromeState.renderedDescendants).every(count => count === 0), `Expected expanded mobile ApplicationLayout to suppress every rendered shared-rail/header/footer descendant while retaining the header/footer boxes; got ${JSON.stringify(openChromeState)}.`);
    assert(openChromeState.brand.targetHit && openChromeState.pin.targetHit && openChromeState.close.targetHit, `Expected the real ApplicationLayout brand, Pin and Close controls to own their visible pointer coordinates; got ${JSON.stringify(openChromeState)}.`);

    const mobilePin = mobilePage.locator("[data-application-layout-pin]");
    const mobileClose = mobilePage.locator("[data-application-layout-close]");
    const mobileNavigation = mobilePage.locator("#application-layout-navigation");
    const runApplicationFocusCycle = async (direction: "Tab" | "Shift+Tab", anchorSelector: string) => {
      const anchor = mobilePage.locator(anchorSelector);
      await anchor.focus();
      const renderedFocusStops = await mobilePage.evaluate(() => {
        const focusableSelector = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
        return Array.from(document.querySelectorAll<HTMLElement>(focusableSelector)).filter(element => {
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return style.display !== "none" && style.visibility === "visible" && rect.width > 0 && rect.height > 0;
        }).length;
      });
      const sharedOwners = new Set<string>();
      const sharedControls = new Set<string>();
      const hitSharedControls = new Set<string>();
      let returnedToAnchor = false;
      for (let index = 0; index < renderedFocusStops + 2; index += 1) {
        await mobilePage.keyboard.press(direction);
        const state = await mobilePage.evaluate(selector => {
          const active = document.activeElement;
          const expectedAnchor = document.querySelector(selector);
          const owner = active?.closest<HTMLElement>(".pc-nav, .pc-header, .pc-footer");
          const sharedControl = active?.matches(".pc-nav .bf-side-navigation-toggle:not(.is-in-drawer)") ? "pages"
            : active?.matches("[data-page-chrome-tone-toggle]") ? "tone"
            : active?.matches("[data-page-chrome-baseline-toggle]") ? "baseline"
            : active?.matches("[data-page-chrome-version-select]") ? "version"
            : active?.matches("[data-page-chrome-tier-select]") ? "tier"
            : null;
          const activeRect = active?.getBoundingClientRect();
          const activeHit = activeRect ? document.elementFromPoint(activeRect.left + (activeRect.width / 2), activeRect.top + (activeRect.height / 2)) : null;
          return {
            controlHit: Boolean(active && activeHit && (active.contains(activeHit) || active.closest("label")?.contains(activeHit))),
            owner: owner?.classList.contains("pc-nav") ? "navigation" : owner?.classList.contains("pc-header") ? "header" : owner?.classList.contains("pc-footer") ? "footer" : null,
            returned: active === expectedAnchor,
            sharedControl
          };
        }, anchorSelector);
        if (state.owner) sharedOwners.add(state.owner);
        if (state.sharedControl) sharedControls.add(state.sharedControl);
        if (state.sharedControl && state.controlHit) hitSharedControls.add(state.sharedControl);
        if (state.returned) {
          returnedToAnchor = true;
          break;
        }
      }
      return { hitSharedControls: [...hitSharedControls], renderedFocusStops, returnedToAnchor, sharedControls: [...sharedControls], sharedOwners: [...sharedOwners] };
    };

    for (const direction of ["Tab", "Shift+Tab"] as const) {
      const openCycle = await runApplicationFocusCycle(direction, "[data-application-layout-close]");
      assert(openCycle.returnedToAnchor && openCycle.sharedOwners.length === 0 && openCycle.sharedControls.length === 0, `Expected one full ${direction} cycle from the real Close control through the expanded mobile ApplicationLayout to exclude hidden shared chrome; got ${JSON.stringify(openCycle)}.`);
    }

    await mobilePin.click();
    assert(await mobilePin.getAttribute("aria-pressed") === "true" && await mobileNavigation.evaluate(element => element.classList.contains("is-pinned")), "Expected the unobscured mobile Pin control to apply the real product pinned state.");
    const pinnedChromeState = await readApplicationChromeState();
    assert(pinnedChromeState?.navigationDisplay === "none" && pinnedChromeState.pin.targetHit && pinnedChromeState.close.targetHit, `Expected the still-expanded pinned mobile drawer to retain ownership of Pin/Close coordinates; got ${JSON.stringify(pinnedChromeState)}.`);
    await mobilePin.click();
    assert(await mobilePin.getAttribute("aria-pressed") === "false", "Expected the real mobile Pin control to remove the product pinned state on its second pointer activation.");

    await mobileClose.click();
    await mobilePage.waitForFunction(() => document.querySelector("#application-layout-navigation")?.classList.contains("is-collapsed"));
    assert(await mobileToggle.evaluate(node => document.activeElement === node), "Expected the real mobile Close control to restore focus to the ApplicationLayout opener.");
    const pointerClosedChromeState = await readApplicationChromeState();
    assert(pointerClosedChromeState?.navigationDisplay !== "none" && pointerClosedChromeState.headerVisibility === "visible" && pointerClosedChromeState.footerVisibility === "visible", `Expected pointer-closing ApplicationLayout to restore shared review chrome; got ${JSON.stringify(pointerClosedChromeState)}.`);

    for (const direction of ["Tab", "Shift+Tab"] as const) {
      const restoredCycle = await runApplicationFocusCycle(direction, "[data-application-layout-toggle]");
      assert(restoredCycle.returnedToAnchor && ["navigation", "header", "footer"].every(owner => restoredCycle.sharedOwners.includes(owner)) && ["pages", "tone", "baseline", "version", "tier"].every(control => restoredCycle.sharedControls.includes(control) && restoredCycle.hitSharedControls.includes(control)), `Expected one full ${direction} cycle after pointer Close to restore keyboard reach and focused-coordinate hits for Pages and all four shared footer controls; got ${JSON.stringify(restoredCycle)}.`);
    }

    const sharedPagesToggle = mobilePage.locator(".pc-nav > .bf-side-navigation > .bf-side-navigation-toggle");
    await sharedPagesToggle.scrollIntoViewIfNeeded();
    await sharedPagesToggle.click();
    await mobilePage.waitForFunction(() => document.querySelector(".pc-nav > .bf-side-navigation")?.classList.contains("is-drawer-expanded"));
    await mobilePage.keyboard.press("Escape");
    assert(await sharedPagesToggle.getAttribute("aria-expanded") === "false" && await sharedPagesToggle.evaluate(node => document.activeElement === node), "Expected restored Pages to open by real pointer and close by Escape with focus restored after ApplicationLayout Close.");

    await mobileToggle.click();
    await mobilePage.waitForFunction(() => !document.querySelector("#application-layout-navigation")?.classList.contains("is-collapsed"));

    const adversarialCatalogState = await mobilePage.evaluate(() => {
      const sharedRoot = document.querySelector<HTMLElement>(".pc-nav > .bf-side-navigation");
      const sharedDrawer = sharedRoot?.querySelector<HTMLElement>(".bf-side-navigation-drawer");
      const sharedNavigation = document.querySelector<HTMLElement>(".pc-nav");
      if (!sharedRoot || !sharedDrawer || !sharedNavigation) return null;
      sharedRoot.classList.add("is-drawer-expanded");
      sharedDrawer.setAttribute("aria-hidden", "false");
      const drawerVisibility = getComputedStyle(sharedDrawer).visibility;
      const navigationDisplay = getComputedStyle(sharedNavigation).display;
      const renderedSharedDescendants = Array.from(sharedNavigation.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])")).filter(element => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility === "visible" && rect.width > 0 && rect.height > 0;
      }).length;
      sharedRoot.classList.remove("is-drawer-expanded");
      sharedDrawer.setAttribute("aria-hidden", "true");
      return { drawerVisibility, navigationDisplay, renderedSharedDescendants };
    });
    assert(adversarialCatalogState?.drawerVisibility === "visible" && adversarialCatalogState.navigationDisplay === "none" && adversarialCatalogState.renderedSharedDescendants === 0, `Expected the ApplicationLayout drawer to suppress even an adversarial pre-expanded shared catalog whose drawer restores descendant visibility; got ${JSON.stringify(adversarialCatalogState)}.`);

    await mobilePage.keyboard.press("Escape");
    await mobilePage.waitForTimeout(180);

    const mobileClosedState = await mobilePage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#application-layout-navigation");
      const overlayElement = document.querySelector<HTMLElement>(".bf-navigation-overlay");
      const compactBrand = document.querySelector<HTMLElement>(".bf-navigation-bar.is-responsive .bf-top-navigation-logo");
      const drawerBrand = document.querySelector<HTMLElement>(".bf-navigation-drawer .bf-top-navigation-logo");
      if (!(navigationElement instanceof HTMLElement) || !(overlayElement instanceof HTMLElement) || !compactBrand || !drawerBrand) {
        return null;
      }
      const compactRect = compactBrand.getBoundingClientRect();
      const drawerBrandRect = drawerBrand.getBoundingClientRect();
      const drawer = drawerBrand.closest<HTMLElement>(".bf-navigation-drawer");

      return {
        collapsed: navigationElement.classList.contains("is-collapsed"),
        overlayHidden: overlayElement.getAttribute("aria-hidden"),
        compactBrandVisible: getComputedStyle(compactBrand).visibility === "visible" && compactRect.width > 0 && compactRect.right > 0 && compactRect.left < innerWidth,
        drawerBrandVisible: Boolean(drawer && getComputedStyle(drawerBrand).visibility === "visible" && getComputedStyle(drawer).visibility === "visible" && drawerBrandRect.width > 0 && drawerBrandRect.right > 0 && drawerBrandRect.left < innerWidth),
        visibleHomeLinks: Array.from(document.querySelectorAll<HTMLElement>("a[aria-label='MAAS control plane home']"))
          .filter(link => {
            const rect = link.getBoundingClientRect();
            const ownerDrawer = link.closest<HTMLElement>(".bf-navigation-drawer");
            return getComputedStyle(link).visibility === "visible" && (!ownerDrawer || getComputedStyle(ownerDrawer).visibility === "visible") && rect.width > 0 && rect.right > 0 && rect.left < innerWidth;
          }).length
      };
    });

    assert(mobileClosedState, "Expected mobile closed application layout state to be measurable.");
    assert(mobileClosedState.collapsed, "Expected Escape to collapse the mobile navigation drawer.");
    assert(mobileClosedState.overlayHidden === "true", `Expected mobile navigation overlay to hide after Escape, got aria-hidden=${mobileClosedState.overlayHidden}.`);
    assert(mobileClosedState.compactBrandVisible && !mobileClosedState.drawerBrandVisible && mobileClosedState.visibleHomeLinks === 1, `Expected Escape to restore exactly one compact application brand. Got ${JSON.stringify(mobileClosedState)}.`);

    assert(await mobileToggle.evaluate(node => document.activeElement === node), "Expected Escape from the reopened mobile ApplicationLayout to restore focus to its real opener.");
    const escapeClosedChromeState = await readApplicationChromeState();
    assert(escapeClosedChromeState?.navigationDisplay !== "none" && escapeClosedChromeState.headerVisibility === "visible" && escapeClosedChromeState.footerVisibility === "visible", `Expected Escape to restore shared review chrome; got ${JSON.stringify(escapeClosedChromeState)}.`);
    for (const direction of ["Tab", "Shift+Tab"] as const) {
      const restoredCycle = await runApplicationFocusCycle(direction, "[data-application-layout-toggle]");
      assert(restoredCycle.returnedToAnchor && ["pages", "tone", "baseline", "version", "tier"].every(control => restoredCycle.sharedControls.includes(control) && restoredCycle.hitSharedControls.includes(control)), `Expected one full ${direction} cycle after Escape to restore keyboard reach and focused-coordinate hits for Pages and all four shared footer controls; got ${JSON.stringify(restoredCycle)}.`);
    }
    await sharedPagesToggle.scrollIntoViewIfNeeded();
    await sharedPagesToggle.click();
    await mobilePage.waitForFunction(() => document.querySelector(".pc-nav > .bf-side-navigation")?.classList.contains("is-drawer-expanded"));
    await mobilePage.keyboard.press("Escape");
    assert(await sharedPagesToggle.getAttribute("aria-expanded") === "false" && await sharedPagesToggle.evaluate(node => document.activeElement === node), "Expected restored Pages to open by real pointer and close by Escape with focus restored after ApplicationLayout Escape.");

    await mobilePage.close();

    const boundaryPage = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 767, height: 960 } });
    for (const boundary of [
      { width: 767, hidden: true },
      { width: 768, hidden: false },
      { width: 1035, hidden: false },
      { width: 1036, hidden: false }
    ] as const) {
      await boundaryPage.setViewportSize({ width: boundary.width, height: 960 });
      await boundaryPage.goto(`${origin}${route}`, { waitUntil: "networkidle" });
      await boundaryPage.locator("[data-application-layout-toggle]").first().click();
      await boundaryPage.waitForTimeout(180);
      const state = await boundaryPage.evaluate(() => {
        const navigation = document.querySelector<HTMLElement>("#application-layout-navigation");
        const sharedNavigation = document.querySelector<HTMLElement>(".pc-nav");
        const sharedHeader = document.querySelector<HTMLElement>(".pc-header");
        const sharedFooter = document.querySelector<HTMLElement>(".pc-footer");
        if (!navigation || !sharedNavigation || !sharedHeader || !sharedFooter) return null;
        return {
          navigationCollapsed: navigation.classList.contains("is-collapsed"),
          navigationDisplay: getComputedStyle(sharedNavigation).display,
          headerVisibility: getComputedStyle(sharedHeader).visibility,
          footerVisibility: getComputedStyle(sharedFooter).visibility
        };
      });
      assert(state && !state.navigationCollapsed, `Expected ApplicationLayout navigation to expand at ${boundary.width}px.`);
      assert((state.navigationDisplay === "none") === boundary.hidden && (state.headerVisibility === "hidden") === boundary.hidden && (state.footerVisibility === "hidden") === boundary.hidden, `Expected shared chrome suppression to follow the exact product mobile boundary at ${boundary.width}px; got ${JSON.stringify(state)}.`);

      if (boundary.width === 768) {
        await boundaryPage.locator("[data-application-layout-pin]").evaluate(element => (element as HTMLElement).click());
        const pinnedDesktop = await boundaryPage.evaluate(() => ({
          pinned: document.querySelector("#application-layout-navigation")?.classList.contains("is-pinned"),
          sharedNavigationDisplay: getComputedStyle(document.querySelector(".pc-nav") as Element).display,
          sharedHeaderVisibility: getComputedStyle(document.querySelector(".pc-header") as Element).visibility,
          sharedFooterVisibility: getComputedStyle(document.querySelector(".pc-footer") as Element).visibility
        }));
        assert(pinnedDesktop.pinned && pinnedDesktop.sharedNavigationDisplay !== "none" && pinnedDesktop.sharedHeaderVisibility === "visible" && pinnedDesktop.sharedFooterVisibility === "visible", `Expected pinned desktop ApplicationLayout at the exact 48rem boundary to retain shared review chrome; got ${JSON.stringify(pinnedDesktop)}.`);
      }
    }
    await boundaryPage.close();

    const matrixPage = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 390, height: 844 } });
    await matrixPage.goto(`${origin}${route}?bundle=before`, { waitUntil: "networkidle" });
    for (const version of ["before", "after"] as const) {
      await matrixPage.locator("[data-page-chrome-version-select]").selectOption(version);
      for (const tier of ["editorial", "documentation", "app", "os"] as const) {
        await matrixPage.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await matrixPage.waitForFunction(({ expectedTier, expectedVersion }) => {
          const link = document.querySelector<HTMLLinkElement>("link[data-bundle-version]");
          return link?.dataset.bundleTier === expectedTier && link.dataset.bundleVersion === expectedVersion;
        }, { expectedTier: tier, expectedVersion: version });
        await matrixPage.locator("[data-application-layout-toggle]").first().click();
        await matrixPage.waitForFunction(() => !document.querySelector("#application-layout-navigation")?.classList.contains("is-collapsed"));
        await matrixPage.waitForFunction(() => {
          const drawer = document.querySelector("#application-layout-navigation .bf-navigation-drawer");
          if (!drawer || drawer.getAnimations().some(animation => animation.playState === "running")) return false;
          return [
            drawer.querySelector(".bf-top-navigation-link"),
            drawer.querySelector("[data-application-layout-pin]"),
            drawer.querySelector("[data-application-layout-close]")
          ].every(target => {
            if (!(target instanceof HTMLElement)) return false;
            const rect = target.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.left + (rect.width / 2), rect.top + (rect.height / 2));
            return rect.width > 0 && rect.height > 0 && Boolean(hit && target.contains(hit));
          });
        });
        const matrixState = await matrixPage.evaluate(() => {
          const targets = {
            brand: document.querySelector<HTMLElement>(".bf-navigation-drawer .bf-top-navigation-link"),
            close: document.querySelector<HTMLElement>("[data-application-layout-close]"),
            pin: document.querySelector<HTMLElement>("[data-application-layout-pin]")
          };
          const hits = Object.fromEntries(Object.entries(targets).map(([name, target]) => {
            const rect = target?.getBoundingClientRect();
            if (!target || !rect) return [name, false];
            const hit = document.elementFromPoint(rect.left + (rect.width / 2), rect.top + (rect.height / 2));
            return [name, Boolean(hit && target.contains(hit))];
          })) as Record<string, boolean>;
          return {
            brandHit: hits.brand,
            closeHit: hits.close,
            footerVisibility: getComputedStyle(document.querySelector(".pc-footer") as Element).visibility,
            headerVisibility: getComputedStyle(document.querySelector(".pc-header") as Element).visibility,
            navigationDisplay: getComputedStyle(document.querySelector(".pc-nav") as Element).display,
            pinHit: hits.pin
          };
        });
        assert(matrixState.navigationDisplay === "none" && matrixState.headerVisibility === "hidden" && matrixState.footerVisibility === "hidden" && matrixState.brandHit && matrixState.pinHit && matrixState.closeHit, `Expected ${version}/${tier}/390px expanded ApplicationLayout brand, Pin and Close to own their pointer coordinates with shared chrome suppressed; got ${JSON.stringify(matrixState)}.`);
        await matrixPage.locator("[data-application-layout-close]").click();
        await matrixPage.waitForFunction(() => document.querySelector("#application-layout-navigation")?.classList.contains("is-collapsed"));
      }
    }
    await matrixPage.close();
  } finally {
    await browser.close();
  }
}

async function verifyTopNavigation(origin: string): Promise<void> {
  const route = "/demo/components/top-navigation.html";
  const browser = await openBrowser();

  try {
    const desktopPage = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 960 }
    });

    await desktopPage.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await waitForFonts(desktopPage);
    await disableDemoChromeHitTesting(desktopPage);

    /* The shared demo shell now contributes the public page gutter. At 1280px
       the specimen's allocated content width is below the desktop navigation
       contract even though the outer viewport has crossed the media query. */
    for (const width of [1440, 2560]) {
      await desktopPage.setViewportSize({ width, height: 960 });

      for (const tier of ["editorial", "documentation", "app", "os"] as const) {
        await desktopPage.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await desktopPage.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
        const taggedGeometry = await desktopPage.evaluate(() => {
        const navigation = document.querySelector<HTMLElement>("#top-navigation-default");
        const row = navigation?.querySelector<HTMLElement>(".bf-top-navigation-row");
        const banner = navigation?.querySelector<HTMLElement>(".bf-top-navigation-banner");
        const primaryNavigation = navigation?.querySelector<HTMLElement>(".bf-top-navigation-nav");
        const contentGrid = document.querySelector<HTMLElement>("[data-baseline-label='top navigation content grid']");
        const active = navigation?.querySelector<HTMLElement>(".bf-top-navigation-item.is-selected > .bf-top-navigation-link");
        const logoLink = navigation?.querySelector<HTMLElement>(".bf-top-navigation-logo.is-canonical-tagged > .bf-top-navigation-link");
        const tag = navigation?.querySelector<HTMLElement>(".bf-top-navigation-logo-tag");
        const icon = navigation?.querySelector<SVGSVGElement>(".bf-top-navigation-logo-icon");
        const title = navigation?.querySelector<HTMLElement>(".bf-top-navigation-logo-title");
        const dropdownToggle = navigation?.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
        const searchToggle = navigation?.querySelector<HTMLElement>(".bf-top-navigation-search-toggle");
        const plainNavigationLink = navigation?.querySelector<HTMLElement>(".bf-top-navigation-item.is-selected > .bf-top-navigation-link");
        if (!navigation || !row || !banner || !primaryNavigation || !contentGrid || !active || !logoLink || !tag || !icon || !title || !dropdownToggle || !searchToggle || !plainNavigationLink) return null;

        const navigationRect = navigation.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        const bannerRect = banner.getBoundingClientRect();
        const primaryNavigationRect = primaryNavigation.getBoundingClientRect();
        const contentGridRect = contentGrid.getBoundingClientRect();
        const activeRect = active.getBoundingClientRect();
        const tagRect = tag.getBoundingClientRect();
        const iconRect = icon.getBoundingClientRect();
        const titleRect = title.getBoundingClientRect();
        const rowStyles = getComputedStyle(row);
        const contentGridStyles = getComputedStyle(contentGrid);
        const tagStyles = getComputedStyle(tag);
        const iconStyles = getComputedStyle(icon);
        const titleStyles = getComputedStyle(title);
        const activeIndicatorStyles = getComputedStyle(active, "::before");
        const navigationBoundaryStyles = getComputedStyle(navigation, "::after");
        const dropdownIconStyles = getComputedStyle(dropdownToggle, "::after");
        const searchIconStyles = getComputedStyle(searchToggle, "::after");
        const viewBox = icon.viewBox.baseVal;
        const graphicBox = icon.getBBox();
        const graphicScale = iconRect.width / viewBox.width;
        const titleFirstLineCentre = titleRect.top
          + Number.parseFloat(titleStyles.paddingBlockStart)
          + (Number.parseFloat(titleStyles.lineHeight) / 2);
        const iconCentre = iconRect.top + (iconRect.height / 2);
        const tagCentre = tagRect.top + (tagRect.height / 2);
        const graphicInlineCentre = iconRect.left
          + ((graphicBox.x + (graphicBox.width / 2) - viewBox.x) * graphicScale);
        const contentGutter = Number.parseFloat(contentGridStyles.columnGap);
        const contentTrack = (contentGridRect.width - (contentGutter * 7)) / 8;
        return {
          tier: document.body.dataset.bfTier,
          barThicknessToken: getComputedStyle(navigation).getPropertyValue("--bf-bar-thickness").trim(),
          activeIndicatorBlockSize: Number.parseFloat(activeIndicatorStyles.blockSize),
          activeIndicatorInlineSize: Number.parseFloat(activeIndicatorStyles.inlineSize),
          activeIndicatorPosition: activeIndicatorStyles.position,
          activeIndicatorPointerEvents: activeIndicatorStyles.pointerEvents,
          navigationBoundaryBoxShadow: navigationBoundaryStyles.boxShadow,
          navigationBoundaryPosition: navigationBoundaryStyles.position,
          navigationBoundaryPointerEvents: navigationBoundaryStyles.pointerEvents,
          dropdownIconSize: Number.parseFloat(dropdownIconStyles.inlineSize),
          searchIconSize: Number.parseFloat(searchIconStyles.inlineSize),
          endSlotSize: Number.parseFloat(getComputedStyle(dropdownToggle).paddingInlineEnd) - Number.parseFloat(getComputedStyle(plainNavigationLink).paddingInlineEnd),
          rowLeft: rowRect.left,
          rowWidth: rowRect.width,
          contentGridLeft: contentGridRect.left,
          contentGridWidth: contentGridRect.width,
          bannerLeft: bannerRect.left,
          bannerWidth: bannerRect.width,
          primaryNavigationLeft: primaryNavigationRect.left,
          thirdContentColumnStart: contentGridRect.left + (2 * (contentTrack + contentGutter)),
          navigationBottom: navigationRect.bottom,
          rowBottom: rowRect.bottom,
          activeBottom: activeRect.bottom,
          rowPaddingStart: Number.parseFloat(rowStyles.paddingBlockStart),
          rowPaddingEnd: Number.parseFloat(rowStyles.paddingBlockEnd),
          tagTopOffset: tagRect.top - navigationRect.top,
          tagWidth: tagRect.width,
          tagHeight: tagRect.height,
          tagAspect: tagRect.height / tagRect.width,
          tagRowEndResidual: rowRect.bottom - tagRect.bottom,
          tagBackground: tagStyles.backgroundColor,
          logoDisplay: getComputedStyle(logoLink).display,
          iconWidth: iconRect.width,
          iconHeight: iconRect.height,
          iconAspect: iconRect.width / iconRect.height,
          sourceAspect: viewBox.width / viewBox.height,
          iconBottomInset: tagRect.bottom - iconRect.bottom,
          iconTagCentreDelta: iconCentre - tagCentre,
          iconTitleFirstLineCentreDelta: Math.abs(iconCentre - titleFirstLineCentre),
          graphicInlineCentreDelta: Math.abs(graphicInlineCentre - (tagRect.left + (tagRect.width / 2))),
          iconOpticalOffsetInline: new DOMMatrixReadOnly(iconStyles.transform).m41
        };
        });
        assert(taggedGeometry, `Expected tagged top-navigation geometry for ${tier} at ${width}px.`);
        assert(taggedGeometry.tier === tier, `Expected tagged top-navigation fixture to use ${tier}, got ${taggedGeometry.tier}.`);
        assert(taggedGeometry.barThicknessToken === "0.1875rem", `Expected ${tier} to expose the shared 0.1875rem emphasis bar, got ${taggedGeometry.barThicknessToken}.`);
        assert(Math.abs(taggedGeometry.activeIndicatorBlockSize - 3) <= 0.1 && taggedGeometry.activeIndicatorInlineSize > 0, `Expected ${tier} desktop top-navigation highlight to paint a 3px block-end bar, got ${JSON.stringify(taggedGeometry)}.`);
        assert(taggedGeometry.activeIndicatorPosition === "absolute" && taggedGeometry.activeIndicatorPointerEvents === "none", `Expected ${tier} desktop selection paint to stay out of layout and pointer routing.`);
        assert(taggedGeometry.navigationBoundaryBoxShadow !== "none" && taggedGeometry.navigationBoundaryPosition === "absolute" && taggedGeometry.navigationBoundaryPointerEvents === "none", `Expected ${tier} navigation boundary to use the automatic out-of-flow paint overlay.`);
        const expectedStandardIconSize = tier === "editorial" ? 16 : tier === "os" ? 12 : 14;
        const expectedEndSlotSize = tier === "editorial" ? 24 : tier === "os" ? 16 : 22;
        assert(Math.abs(taggedGeometry.dropdownIconSize - expectedStandardIconSize) <= 0.1 && Math.abs(taggedGeometry.searchIconSize - expectedStandardIconSize) <= 0.1, `Expected ${tier} top-navigation glyphs to follow the ${expectedStandardIconSize}px tier icon size, got dropdown=${taggedGeometry.dropdownIconSize}px search=${taggedGeometry.searchIconSize}px.`);
        assert(Math.abs(taggedGeometry.endSlotSize - expectedEndSlotSize) <= 0.1, `Expected ${tier} dropdown end slot to combine its icon and mark gap (${expectedEndSlotSize}px), got ${taggedGeometry.endSlotSize}px.`);
        assert(Math.abs(taggedGeometry.rowLeft - taggedGeometry.contentGridLeft) <= 0.1 && Math.abs(taggedGeometry.rowWidth - taggedGeometry.contentGridWidth) <= 0.1, `Expected ${tier} navigation and content grids to share bounds at ${width}px.`);
        assert(Math.abs(taggedGeometry.bannerLeft - taggedGeometry.contentGridLeft) <= 0.1, `Expected ${tier} banner to begin at content column one at ${width}px.`);
        assert(Math.abs(taggedGeometry.primaryNavigationLeft - taggedGeometry.thirdContentColumnStart) <= 0.1, `Expected ${tier} primary navigation to begin at content column three at ${width}px; nav=${taggedGeometry.primaryNavigationLeft}, column=${taggedGeometry.thirdContentColumnStart}.`);
        assert(taggedGeometry.bannerWidth > 0 && taggedGeometry.primaryNavigationLeft > taggedGeometry.bannerLeft + taggedGeometry.bannerWidth, `Expected ${tier} banner to occupy the first two tracks before the navigation gutter at ${width}px.`);
        assert(taggedGeometry.rowPaddingStart === 0 && taggedGeometry.rowPaddingEnd === 0, `Expected ${tier} top-navigation row to have zero block padding.`);
        assert(Math.abs(taggedGeometry.navigationBottom - taggedGeometry.rowBottom) <= 0.1, `Expected ${tier} navigation and row bottom edges to coincide.`);
        assert(Math.abs(taggedGeometry.rowBottom - taggedGeometry.activeBottom) <= 0.1, `Expected ${tier} active navigation highlight to meet the row boundary.`);
        assert(Math.abs(taggedGeometry.tagTopOffset) <= 0.1, `Expected ${tier} tagged brand block to attach to the navigation top edge.`);
        assert(taggedGeometry.tagBackground === "rgb(233, 84, 32)", `Expected ${tier} tagged brand block to use Ubuntu orange, got ${taggedGeometry.tagBackground}.`);
        assert(taggedGeometry.logoDisplay === "flex", `Expected ${tier} tagged logo to preserve the text-relative flex composition.`);
        assert(Math.abs(taggedGeometry.tagWidth - 22) <= 0.1 && Math.abs(taggedGeometry.tagHeight - 38) <= 0.1, `Expected ${tier} tagged brand block to remain 22px by 38px, got ${taggedGeometry.tagWidth}px by ${taggedGeometry.tagHeight}px.`);
        assert(Math.abs(taggedGeometry.tagAspect - (38 / 22)) <= 0.01, `Expected ${tier} tagged brand block to preserve the 38:22 aspect, got ${taggedGeometry.tagAspect}.`);
        assert(Math.abs(taggedGeometry.tagRowEndResidual - 10) <= 0.1, `Expected ${tier} tag to stop 10px before the occupied row boundary, got ${taggedGeometry.tagRowEndResidual}px.`);
        assert(Math.abs(taggedGeometry.iconWidth - 16) <= 0.1 && Math.abs(taggedGeometry.iconHeight - 16) <= 0.1 && Math.abs(taggedGeometry.iconAspect - 1) <= 0.01, `Expected ${tier} Circle of Friends to use a 16px square icon box, got ${taggedGeometry.iconWidth}px by ${taggedGeometry.iconHeight}px.`);
        assert(taggedGeometry.sourceAspect > 1, `Expected ${tier} fixture to retain the original asymmetric Circle of Friends viewBox.`);
        assert(Math.abs(taggedGeometry.iconBottomInset - 6) <= 0.1, `Expected ${tier} Circle of Friends to keep its fixed 6px tag-bottom inset, got ${taggedGeometry.iconBottomInset}px.`);
        assert(Math.abs(taggedGeometry.iconTagCentreDelta - 5) <= 0.1, `Expected ${tier} Circle of Friends to sit 5px below the tag centre while aligning to the title, got ${taggedGeometry.iconTagCentreDelta}px.`);
        assert(taggedGeometry.iconTitleFirstLineCentreDelta <= 0.1, `Expected ${tier} Circle of Friends to align with the first brand-title line, got ${taggedGeometry.iconTitleFirstLineCentreDelta}px.`);
        assert(taggedGeometry.graphicInlineCentreDelta <= 0.25, `Expected ${tier} Circle of Friends drawing to remain optically centred after compensating for its asymmetric source bounds; got ${taggedGeometry.graphicInlineCentreDelta}px.`);
        assert(Math.abs(taggedGeometry.iconOpticalOffsetInline + 0.2) <= 0.01, `Expected ${tier} Circle of Friends to retain the -0.2px source-viewBox correction, got ${taggedGeometry.iconOpticalOffsetInline}px.`);
      }
    }

    await desktopPage.setViewportSize({ width: 1440, height: 960 });
    await desktopPage.emulateMedia({ forcedColors: "active" });
    const forcedDesktopPaint = await desktopPage.evaluate(() => {
      const navigation = document.querySelector<HTMLElement>("#top-navigation-default");
      const active = navigation?.querySelector<HTMLElement>(".bf-top-navigation-item.is-selected > .bf-top-navigation-link");
      if (!navigation || !active) return null;
      const boundary = getComputedStyle(navigation, "::after");
      const selection = getComputedStyle(active, "::before");
      return {
        boundaryWidth: Number.parseFloat(boundary.borderBlockEndWidth),
        boundaryStyle: boundary.borderBlockEndStyle,
        selectionBackground: selection.backgroundColor
      };
    });
    assert(forcedDesktopPaint, "Expected forced-colors top-navigation paint to be measurable.");
    assert(forcedDesktopPaint.boundaryWidth > 0 && forcedDesktopPaint.boundaryStyle === "solid", `Expected forced-colors navigation boundary to become a real out-of-flow system-color border. Got ${JSON.stringify(forcedDesktopPaint)}.`);
    assert(forcedDesktopPaint.selectionBackground !== "rgba(0, 0, 0, 0)", `Expected forced-colors navigation selection to keep its one-sided system-color cue. Got ${JSON.stringify(forcedDesktopPaint)}.`);
    await desktopPage.emulateMedia({ forcedColors: "none" });

    const desktopDropdownToggle = desktopPage.locator(".bf-top-navigation-dropdown-toggle").first();
    await desktopDropdownToggle.waitFor({ state: "visible" });
    await desktopDropdownToggle.click({ force: true });
    await desktopPage.waitForTimeout(180);

    const desktopDropdownState = await desktopPage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#top-navigation-default");
      const dropdownItem = document.querySelector<HTMLElement>(".bf-top-navigation-item.is-dropdown-toggle");
      const dropdownToggle = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
      const dropdownElement = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown");
      const searchElement = document.querySelector<HTMLElement>(".bf-top-navigation-search");

      if (!(navigationElement instanceof HTMLElement) || !(dropdownItem instanceof HTMLElement) || !(dropdownToggle instanceof HTMLElement) || !(dropdownElement instanceof HTMLElement) || !(searchElement instanceof HTMLElement)) {
        return null;
      }

      const dropdownStyles = getComputedStyle(dropdownElement);
      const dropdownPaint = getComputedStyle(dropdownElement, "::after");
      const navigationRect = navigationElement.getBoundingClientRect();
      const dropdownRect = dropdownElement.getBoundingClientRect();
      const contentRect = document.querySelector<HTMLElement>("[data-baseline-label='top navigation content']")?.getBoundingClientRect();
      const probeX = dropdownRect.left + Math.min(8, dropdownRect.width / 2);
      const probeY = Math.min(dropdownRect.bottom - 1, navigationRect.bottom + 4);
      const hit = document.elementFromPoint(probeX, probeY);

      return {
        menuOpen: Array.from(navigationElement.querySelectorAll<HTMLElement>(".bf-top-navigation-menu-toggle")).some(toggle => toggle.getAttribute("aria-expanded") === "true"),
        searchOpen: searchElement.getAttribute("aria-hidden") === "false",
        dropdownActive: dropdownItem.classList.contains("is-active"),
        expanded: dropdownToggle.getAttribute("aria-expanded"),
        hidden: dropdownElement.getAttribute("aria-hidden"),
        display: dropdownStyles.display,
        position: dropdownStyles.position,
        borderTopWidth: Number.parseFloat(dropdownStyles.borderTopWidth),
        paintBoundary: dropdownPaint.boxShadow,
        paintPointerEvents: dropdownPaint.pointerEvents,
        escapesNavigation: dropdownRect.bottom > navigationRect.bottom,
        overlapsFollowingContent: contentRect ? dropdownRect.bottom > contentRect.top : false,
        hitOwnsPopup: Boolean(hit?.closest(".bf-top-navigation-dropdown") === dropdownElement),
        navigationIsolation: getComputedStyle(navigationElement).isolation,
        navigationZIndex: getComputedStyle(navigationElement).zIndex
      };
    });

    assert(desktopDropdownState, "Expected desktop top-navigation dropdown state to be measurable.");
    assert(!desktopDropdownState.menuOpen && !desktopDropdownState.searchOpen, "Expected desktop dropdown toggle to leave the menu and search states closed.");
    assert(desktopDropdownState.dropdownActive, "Expected desktop dropdown toggle to activate its navigation item.");
    assert(desktopDropdownState.expanded === "true", `Expected desktop dropdown toggle aria-expanded=true, got ${desktopDropdownState.expanded}.`);
    assert(desktopDropdownState.hidden === "false", `Expected desktop dropdown aria-hidden=false, got ${desktopDropdownState.hidden}.`);
    assert(desktopDropdownState.display === "block", `Expected desktop dropdown display to become block, got ${desktopDropdownState.display}.`);
    assert(desktopDropdownState.position === "absolute", `Expected desktop dropdown to be absolutely positioned, got ${desktopDropdownState.position}.`);
    assert(desktopDropdownState.borderTopWidth === 0 && desktopDropdownState.paintBoundary !== "none" && desktopDropdownState.paintPointerEvents === "none", `Expected desktop dropdown boundary and elevation to use its pointer-transparent overlay without a layout border, got ${JSON.stringify(desktopDropdownState)}.`);
    assert(desktopDropdownState.escapesNavigation && desktopDropdownState.overlapsFollowingContent && desktopDropdownState.hitOwnsPopup, `Expected the real desktop dropdown to escape the navigation box and remain interactive above following content. Got ${JSON.stringify(desktopDropdownState)}.`);
    assert(desktopDropdownState.navigationIsolation === "isolate" && desktopDropdownState.navigationZIndex === "98", `Expected the pre-existing sticky navigation popup layer to remain the containing stack owner. Got ${JSON.stringify(desktopDropdownState)}.`);

    await desktopPage.emulateMedia({ forcedColors: "active" });
    const forcedDesktopDropdown = await desktopPage.locator(".bf-top-navigation-dropdown[aria-hidden='false']").evaluate(element => {
      const paint = getComputedStyle(element, "::after");
      return {
        blockStartWidth: Number.parseFloat(paint.borderBlockStartWidth),
        outlineStyle: paint.outlineStyle,
        outlineWidth: Number.parseFloat(paint.outlineWidth),
        pointerEvents: paint.pointerEvents,
        shadow: paint.boxShadow
      };
    });
    assert(forcedDesktopDropdown.blockStartWidth === 0 && forcedDesktopDropdown.outlineStyle === "solid" && forcedDesktopDropdown.outlineWidth > 0 && forcedDesktopDropdown.pointerEvents === "none" && forcedDesktopDropdown.shadow === "none", `Expected the desktop dropdown to switch from the mobile one-sided edge to an all-sided system outline. Got ${JSON.stringify(forcedDesktopDropdown)}.`);
    await desktopPage.emulateMedia({ forcedColors: "none" });

    const desktopSearchToggle = desktopPage.locator(".bf-top-navigation-nav .bf-top-navigation-search-toggle").first();
    await desktopSearchToggle.waitFor({ state: "visible" });
    await desktopSearchToggle.click({ force: true });
    await desktopPage.waitForTimeout(180);

    const desktopSearchState = await desktopPage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#top-navigation-default");
      const searchElement = document.querySelector<HTMLElement>(".bf-top-navigation-search");
      const overlayElement = document.querySelector<HTMLElement>(".bf-top-navigation-search-overlay");
      const searchInput = document.querySelector<HTMLInputElement>(".bf-top-navigation-search .bf-search-box-input");
      const pressedButton = document.querySelector<HTMLElement>(".bf-top-navigation-nav .bf-top-navigation-search-toggle");
      const dropdownToggle = document.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
      const dropdownElement = document.querySelector<HTMLElement>(".bf-top-navigation-item.is-dropdown-toggle .bf-top-navigation-dropdown");

      if (!(navigationElement instanceof HTMLElement) || !(searchElement instanceof HTMLElement) || !(overlayElement instanceof HTMLElement) || !(searchInput instanceof HTMLInputElement) || !(pressedButton instanceof HTMLElement) || !(dropdownToggle instanceof HTMLElement) || !(dropdownElement instanceof HTMLElement)) {
        return null;
      }

      return {
        searchOpen: searchElement.getAttribute("aria-hidden") === "false",
        menuOpen: Array.from(navigationElement.querySelectorAll<HTMLElement>(".bf-top-navigation-menu-toggle")).some(toggle => toggle.getAttribute("aria-expanded") === "true"),
        searchHidden: searchElement.getAttribute("aria-hidden"),
        overlayHidden: overlayElement.getAttribute("aria-hidden"),
        activeElementTag: document.activeElement?.tagName ?? null,
        activeElementType: document.activeElement instanceof HTMLInputElement ? document.activeElement.type : null,
        pressed: pressedButton.getAttribute("aria-pressed"),
        dropdownExpanded: dropdownToggle.getAttribute("aria-expanded"),
        dropdownHidden: dropdownElement.getAttribute("aria-hidden")
      };
    });

    assert(desktopSearchState, "Expected desktop top-navigation search state to be measurable.");
    assert(desktopSearchState.searchOpen, "Expected desktop search toggle to open the search state.");
    assert(!desktopSearchState.menuOpen, "Expected desktop search toggle to leave the menu state closed.");
    assert(desktopSearchState.searchHidden === "false", `Expected top-navigation search aria-hidden=false, got ${desktopSearchState.searchHidden}.`);
    assert(desktopSearchState.overlayHidden === "false", `Expected top-navigation overlay aria-hidden=false, got ${desktopSearchState.overlayHidden}.`);
    assert(desktopSearchState.activeElementTag === "INPUT" && desktopSearchState.activeElementType === "search", "Expected desktop search toggle to focus the search input.");
    assert(desktopSearchState.pressed === "true", `Expected desktop search toggle aria-pressed=true, got ${desktopSearchState.pressed}.`);
    assert(desktopSearchState.dropdownExpanded === "false", `Expected desktop search opening to collapse dropdown toggles, got aria-expanded=${desktopSearchState.dropdownExpanded}.`);
    assert(desktopSearchState.dropdownHidden === "true", `Expected desktop search opening to hide dropdown menus, got aria-hidden=${desktopSearchState.dropdownHidden}.`);

    const overlay = desktopPage.locator(".bf-top-navigation-search-overlay");
    const overlayBox = await overlay.boundingBox();
    assert(overlayBox, "Expected top-navigation overlay to expose a measurable bounding box.");
    await desktopPage.mouse.click(overlayBox.x + 32, overlayBox.y + 32);
    await desktopPage.waitForTimeout(180);

    const desktopClosedState = await desktopPage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#top-navigation-default");
      const searchElement = document.querySelector<HTMLElement>(".bf-top-navigation-search");
      const overlayElement = document.querySelector<HTMLElement>(".bf-top-navigation-search-overlay");

      if (!(navigationElement instanceof HTMLElement) || !(searchElement instanceof HTMLElement) || !(overlayElement instanceof HTMLElement)) {
        return null;
      }

      return {
        searchOpen: searchElement.getAttribute("aria-hidden") === "false",
        menuOpen: Array.from(navigationElement.querySelectorAll<HTMLElement>(".bf-top-navigation-menu-toggle")).some(toggle => toggle.getAttribute("aria-expanded") === "true"),
        searchHidden: searchElement.getAttribute("aria-hidden"),
        overlayHidden: overlayElement.getAttribute("aria-hidden")
      };
    });

    assert(desktopClosedState, "Expected desktop top-navigation closed state to be measurable.");
    assert(!desktopClosedState.searchOpen && !desktopClosedState.menuOpen, "Expected overlay click to close desktop top-navigation search state.");
    assert(desktopClosedState.searchHidden === "true", `Expected top-navigation search aria-hidden=true after overlay close, got ${desktopClosedState.searchHidden}.`);
    assert(desktopClosedState.overlayHidden === "true", `Expected top-navigation overlay aria-hidden=true after overlay close, got ${desktopClosedState.overlayHidden}.`);

    const desktopAccountDropdownToggle = desktopPage.locator(".bf-top-navigation-item.is-right-shifted .bf-top-navigation-dropdown-toggle");
    await desktopAccountDropdownToggle.waitFor({ state: "visible" });
    await desktopAccountDropdownToggle.click({ force: true });
    await desktopPage.waitForTimeout(180);

    const desktopAccountDropdownState = await desktopPage.evaluate(() => {
      const dropdownItem = document.querySelector<HTMLElement>(".bf-top-navigation-item.is-right-shifted.is-dropdown-toggle");
      const dropdownToggle = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
      const dropdownElement = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown");

      if (!(dropdownItem instanceof HTMLElement) || !(dropdownToggle instanceof HTMLElement) || !(dropdownElement instanceof HTMLElement)) {
        return null;
      }

      return {
        active: dropdownItem.classList.contains("is-active"),
        expanded: dropdownToggle.getAttribute("aria-expanded"),
        hidden: dropdownElement.getAttribute("aria-hidden")
      };
    });

    assert(desktopAccountDropdownState, "Expected right-aligned desktop dropdown state to be measurable.");
    assert(desktopAccountDropdownState.active, "Expected the right-aligned desktop dropdown to open.");
    assert(desktopAccountDropdownState.expanded === "true", `Expected right-aligned desktop dropdown aria-expanded=true, got ${desktopAccountDropdownState.expanded}.`);
    assert(desktopAccountDropdownState.hidden === "false", `Expected right-aligned desktop dropdown aria-hidden=false, got ${desktopAccountDropdownState.hidden}.`);

    const desktopActionItem = desktopPage.locator(".bf-top-navigation-item.is-right-shifted .bf-top-navigation-dropdown button.bf-top-navigation-dropdown-item").first();
    await desktopActionItem.waitFor({ state: "visible" });
    await desktopActionItem.click({ force: true });
    await desktopPage.waitForTimeout(180);

    const desktopActionCloseState = await desktopPage.evaluate(() => {
      const dropdownItem = document.querySelector<HTMLElement>(".bf-top-navigation-item.is-right-shifted.is-dropdown-toggle");
      const dropdownToggle = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
      const dropdownElement = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown");

      if (!(dropdownItem instanceof HTMLElement) || !(dropdownToggle instanceof HTMLElement) || !(dropdownElement instanceof HTMLElement)) {
        return null;
      }

      return {
        active: dropdownItem.classList.contains("is-active"),
        expanded: dropdownToggle.getAttribute("aria-expanded"),
        hidden: dropdownElement.getAttribute("aria-hidden")
      };
    });

    assert(desktopActionCloseState, "Expected action-item close state to be measurable.");
    assert(!desktopActionCloseState.active, "Expected activating a dropdown action item to close the desktop dropdown menu.");
    assert(desktopActionCloseState.expanded === "false", `Expected action-item activation to reset desktop dropdown aria-expanded=false, got ${desktopActionCloseState.expanded}.`);
    assert(desktopActionCloseState.hidden === "true", `Expected action-item activation to hide desktop dropdown menus, got aria-hidden=${desktopActionCloseState.hidden}.`);

    await desktopAccountDropdownToggle.click({ force: true });
    await desktopPage.waitForTimeout(180);

    await desktopPage.mouse.click(32, 320);
    await desktopPage.waitForTimeout(180);

    const desktopOutsideCloseState = await desktopPage.evaluate(() => {
      const dropdownItem = document.querySelector<HTMLElement>(".bf-top-navigation-item.is-right-shifted.is-dropdown-toggle");
      const dropdownToggle = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
      const dropdownElement = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown");

      if (!(dropdownItem instanceof HTMLElement) || !(dropdownToggle instanceof HTMLElement) || !(dropdownElement instanceof HTMLElement)) {
        return null;
      }

      return {
        active: dropdownItem.classList.contains("is-active"),
        expanded: dropdownToggle.getAttribute("aria-expanded"),
        hidden: dropdownElement.getAttribute("aria-hidden")
      };
    });

    assert(desktopOutsideCloseState, "Expected desktop outside-click dropdown state to be measurable.");
    assert(!desktopOutsideCloseState.active, "Expected outside clicks to close desktop dropdown menus.");
    assert(desktopOutsideCloseState.expanded === "false", `Expected outside clicks to reset desktop dropdown aria-expanded=false, got ${desktopOutsideCloseState.expanded}.`);
    assert(desktopOutsideCloseState.hidden === "true", `Expected outside clicks to hide desktop dropdown menus, got aria-hidden=${desktopOutsideCloseState.hidden}.`);

    await desktopPage.close();

    const mobilePage = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 640, height: 960 }
    });

    await mobilePage.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await waitForFonts(mobilePage);
    await disableDemoChromeHitTesting(mobilePage);

    // Diagram Registry consumes the same mark through an external <img> rather
    // than inline SVG. Exercise that public markup form without a network
    // dependency so square-box sizing and optical translation cannot drift.
    await mobilePage.evaluate(async () => {
      const svg = document.querySelector<SVGSVGElement>("#top-navigation-default .bf-top-navigation-logo-icon");
      if (!svg) return;
      const image = new Image();
      image.className = svg.getAttribute("class") ?? "bf-top-navigation-logo-icon";
      image.alt = "";
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.outerHTML)}`;
      svg.replaceWith(image);
      await image.decode();
    });

    const mobileBrandGeometry = await mobilePage.evaluate(() => {
      const navigation = document.querySelector<HTMLElement>("#top-navigation-default");
      const row = navigation?.querySelector<HTMLElement>(".bf-top-navigation-row");
      const tag = navigation?.querySelector<HTMLElement>(".bf-top-navigation-logo-tag");
      const icon = navigation?.querySelector<HTMLImageElement>("img.bf-top-navigation-logo-icon");
      const title = navigation?.querySelector<HTMLElement>(".bf-top-navigation-logo-title");
      if (!navigation || !row || !tag || !icon || !title) return null;
      const navigationRect = navigation.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const tagRect = tag.getBoundingClientRect();
      const iconRect = icon.getBoundingClientRect();
      const titleRect = title.getBoundingClientRect();
      const titleStyles = getComputedStyle(title);
      const titleFirstLineCentre = titleRect.top
        + Number.parseFloat(titleStyles.paddingBlockStart)
        + (Number.parseFloat(titleStyles.lineHeight) / 2);
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        rowPaddingStart: Number.parseFloat(getComputedStyle(row).paddingBlockStart),
        rowPaddingEnd: Number.parseFloat(getComputedStyle(row).paddingBlockEnd),
        rowBottomDelta: Math.abs(navigationRect.bottom - rowRect.bottom),
        tagTopOffset: tagRect.top - navigationRect.top,
        tagWidth: tagRect.width,
        tagHeight: tagRect.height,
        tagRowEndResidual: rowRect.bottom - tagRect.bottom,
        tagBackground: getComputedStyle(tag).backgroundColor,
        iconElement: icon.tagName,
        iconOpticalOffsetInline: new DOMMatrixReadOnly(getComputedStyle(icon).transform).m41,
        iconWidth: iconRect.width,
        iconHeight: iconRect.height,
        iconBottomInset: tagRect.bottom - iconRect.bottom,
        iconTagCentreDelta: (iconRect.top + iconRect.height / 2) - (tagRect.top + tagRect.height / 2),
        iconTitleFirstLineCentreDelta: Math.abs((iconRect.top + iconRect.height / 2) - titleFirstLineCentre)
      };
    });
    assert(mobileBrandGeometry, "Expected mobile tagged-brand geometry.");
    assert(mobileBrandGeometry.overflow <= 0, `Expected mobile tagged navigation not to overflow, got ${mobileBrandGeometry.overflow}px.`);
    assert(mobileBrandGeometry.rowPaddingStart === 0 && mobileBrandGeometry.rowPaddingEnd === 0, "Expected mobile navigation row to have zero block padding.");
    assert(mobileBrandGeometry.rowBottomDelta <= 0.1 && Math.abs(mobileBrandGeometry.tagTopOffset) <= 0.1, "Expected mobile row and orange tag to attach to the navigation edges.");
    assert(mobileBrandGeometry.tagBackground === "rgb(233, 84, 32)", `Expected mobile tagged brand block to use Ubuntu orange, got ${mobileBrandGeometry.tagBackground}.`);
    assert(mobileBrandGeometry.iconElement === "IMG", `Expected mobile tagged-brand probe to exercise Registry's external image markup, got ${mobileBrandGeometry.iconElement}.`);
    assert(Math.abs(mobileBrandGeometry.tagWidth - 22) <= 0.1 && Math.abs(mobileBrandGeometry.tagHeight - 38) <= 0.1, `Expected mobile tag to remain 22px by 38px, got ${mobileBrandGeometry.tagWidth}px by ${mobileBrandGeometry.tagHeight}px.`);
    assert(Math.abs(mobileBrandGeometry.tagRowEndResidual - 10) <= 0.1, `Expected mobile tag to stop 10px before the occupied row boundary, got ${mobileBrandGeometry.tagRowEndResidual}px.`);
    assert(Math.abs(mobileBrandGeometry.iconWidth - 16) <= 0.1 && Math.abs(mobileBrandGeometry.iconHeight - 16) <= 0.1, `Expected mobile Circle of Friends to use a 16px square icon box, got ${mobileBrandGeometry.iconWidth}px by ${mobileBrandGeometry.iconHeight}px.`);
    assert(Math.abs(mobileBrandGeometry.iconBottomInset - 6) <= 0.1, `Expected mobile Circle of Friends to keep its fixed 6px tag-bottom inset, got ${mobileBrandGeometry.iconBottomInset}px.`);
    assert(Math.abs(mobileBrandGeometry.iconOpticalOffsetInline + 0.2) <= 0.01, `Expected mobile external Circle of Friends image to retain the -0.2px source-bound correction, got ${mobileBrandGeometry.iconOpticalOffsetInline}px.`);
    assert(Math.abs(mobileBrandGeometry.iconTagCentreDelta - 5) <= 0.1, `Expected mobile Circle of Friends to sit 5px below the tag centre, got ${mobileBrandGeometry.iconTagCentreDelta}px.`);
    assert(mobileBrandGeometry.iconTitleFirstLineCentreDelta <= 0.1, `Expected mobile Circle of Friends to align with the first brand-title line, got ${mobileBrandGeometry.iconTitleFirstLineCentreDelta}px.`);

    const mobileMenuToggle = mobilePage.locator(".bf-top-navigation-menu-toggle").first();
    await mobileMenuToggle.waitFor({ state: "visible" });
    await mobileMenuToggle.click({ force: true });
    await mobilePage.waitForTimeout(180);

    const mobileMenuState = await mobilePage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#top-navigation-default");
      const navElement = document.querySelector<HTMLElement>(".bf-top-navigation-nav");
      const menuToggle = document.querySelector<HTMLElement>(".bf-top-navigation-menu-toggle");
      const searchElement = document.querySelector<HTMLElement>(".bf-top-navigation-search");

      if (!(navigationElement instanceof HTMLElement) || !(navElement instanceof HTMLElement) || !(menuToggle instanceof HTMLElement) || !(searchElement instanceof HTMLElement)) {
        return null;
      }

      const navStyles = getComputedStyle(navElement);
      return {
        menuOpen: Array.from(navigationElement.querySelectorAll<HTMLElement>(".bf-top-navigation-menu-toggle")).some(toggle => toggle.getAttribute("aria-expanded") === "true"),
        searchOpen: searchElement.getAttribute("aria-hidden") === "false",
        navHidden: navElement.getAttribute("aria-hidden"),
        navDisplay: navStyles.display,
        expanded: menuToggle.getAttribute("aria-expanded")
      };
    });

    assert(mobileMenuState, "Expected mobile top-navigation menu state to be measurable.");
    assert(mobileMenuState.menuOpen, "Expected mobile menu toggle to open the top-navigation menu state.");
    assert(!mobileMenuState.searchOpen, "Expected mobile menu toggle to leave search closed.");
    assert(mobileMenuState.navHidden === "false", `Expected top-navigation nav aria-hidden=false on mobile open, got ${mobileMenuState.navHidden}.`);
    assert(mobileMenuState.navDisplay === "flex", `Expected top-navigation nav display to become flex on mobile open, got ${mobileMenuState.navDisplay}.`);
    assert(mobileMenuState.expanded === "true", `Expected mobile menu toggle aria-expanded=true, got ${mobileMenuState.expanded}.`);

    const mobileDropdownToggle = mobilePage.locator(".bf-top-navigation-dropdown-toggle").first();
    await mobileDropdownToggle.waitFor({ state: "visible" });
    await mobileDropdownToggle.click({ force: true });
    await mobilePage.waitForTimeout(180);

    const mobileDropdownState = await mobilePage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#top-navigation-default");
      const dropdownItem = document.querySelector<HTMLElement>(".bf-top-navigation-item.is-dropdown-toggle");
      const dropdownToggle = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
      const dropdownElement = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown");
      const searchElement = document.querySelector<HTMLElement>(".bf-top-navigation-search");

      if (!(navigationElement instanceof HTMLElement) || !(dropdownItem instanceof HTMLElement) || !(dropdownToggle instanceof HTMLElement) || !(dropdownElement instanceof HTMLElement) || !(searchElement instanceof HTMLElement)) {
        return null;
      }

      const dropdownStyles = getComputedStyle(dropdownElement);

      return {
        menuOpen: Array.from(navigationElement.querySelectorAll<HTMLElement>(".bf-top-navigation-menu-toggle")).some(toggle => toggle.getAttribute("aria-expanded") === "true"),
        searchOpen: searchElement.getAttribute("aria-hidden") === "false",
        dropdownActive: dropdownItem.classList.contains("is-active"),
        expanded: dropdownToggle.getAttribute("aria-expanded"),
        hidden: dropdownElement.getAttribute("aria-hidden"),
        display: dropdownStyles.display
      };
    });

    assert(mobileDropdownState, "Expected mobile top-navigation dropdown state to be measurable.");
    assert(mobileDropdownState.menuOpen, "Expected mobile dropdown expansion to keep the menu state open.");
    assert(!mobileDropdownState.searchOpen, "Expected mobile dropdown expansion to leave search closed.");
    assert(mobileDropdownState.dropdownActive, "Expected mobile dropdown toggle to activate its navigation item.");
    assert(mobileDropdownState.expanded === "true", `Expected mobile dropdown toggle aria-expanded=true, got ${mobileDropdownState.expanded}.`);
    assert(mobileDropdownState.hidden === "false", `Expected mobile dropdown aria-hidden=false, got ${mobileDropdownState.hidden}.`);
    assert(mobileDropdownState.display === "block", `Expected mobile dropdown display to become block, got ${mobileDropdownState.display}.`);

    await mobilePage.emulateMedia({ forcedColors: "active" });
    const forcedMobilePaint = await mobilePage.evaluate(() => {
      const navigationItem = document.querySelector<HTMLElement>("#top-navigation-default .bf-top-navigation-nav .bf-top-navigation-item");
      const dropdown = document.querySelector<HTMLElement>("#top-navigation-default .bf-top-navigation-dropdown[aria-hidden='false']");
      const dividedItem = dropdown?.querySelector<HTMLElement>("li + li > .bf-top-navigation-dropdown-item");
      if (!navigationItem || !dropdown || !dividedItem) return null;
      const navigationDivider = getComputedStyle(navigationItem, "::before");
      const itemDivider = getComputedStyle(dividedItem, "::before");
      const dropdownPaint = getComputedStyle(dropdown, "::after");
      return {
        navigationDividerBackground: navigationDivider.backgroundColor,
        navigationDividerHeight: Number.parseFloat(navigationDivider.blockSize),
        itemDividerBackground: itemDivider.backgroundColor,
        itemDividerHeight: Number.parseFloat(itemDivider.blockSize),
        dropdownBlockStartStyle: dropdownPaint.borderBlockStartStyle,
        dropdownBlockStartWidth: Number.parseFloat(dropdownPaint.borderBlockStartWidth),
        dropdownPointerEvents: dropdownPaint.pointerEvents
      };
    });
    assert(forcedMobilePaint, "Expected forced-colors mobile navigation separators to be measurable.");
    assert(forcedMobilePaint.navigationDividerBackground !== "rgba(0, 0, 0, 0)" && forcedMobilePaint.navigationDividerHeight > 0, `Expected the mobile navigation divider to retain an out-of-flow system-color cue. Got ${JSON.stringify(forcedMobilePaint)}.`);
    assert(forcedMobilePaint.itemDividerBackground !== "rgba(0, 0, 0, 0)" && forcedMobilePaint.itemDividerHeight > 0, `Expected mobile dropdown item separators to retain out-of-flow system-color cues. Got ${JSON.stringify(forcedMobilePaint)}.`);
    assert(forcedMobilePaint.dropdownBlockStartStyle === "solid" && forcedMobilePaint.dropdownBlockStartWidth > 0 && forcedMobilePaint.dropdownPointerEvents === "none", `Expected the mobile dropdown popup to retain its pointer-transparent one-sided forced-colors boundary. Got ${JSON.stringify(forcedMobilePaint)}.`);
    await mobilePage.emulateMedia({ forcedColors: "none" });

    await mobilePage.keyboard.press("Escape");
    await mobilePage.waitForTimeout(180);

    const mobileClosedState = await mobilePage.evaluate(() => {
      const navigationElement = document.querySelector<HTMLElement>("#top-navigation-default");
      const navElement = document.querySelector<HTMLElement>(".bf-top-navigation-nav");
      const menuToggle = document.querySelector<HTMLElement>(".bf-top-navigation-menu-toggle");
      const dropdownItem = document.querySelector<HTMLElement>(".bf-top-navigation-item.is-dropdown-toggle");
      const dropdownToggle = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown-toggle");
      const dropdownElement = dropdownItem?.querySelector<HTMLElement>(".bf-top-navigation-dropdown");
      const searchElement = document.querySelector<HTMLElement>(".bf-top-navigation-search");

      if (!(navigationElement instanceof HTMLElement) || !(navElement instanceof HTMLElement) || !(menuToggle instanceof HTMLElement) || !(dropdownItem instanceof HTMLElement) || !(dropdownToggle instanceof HTMLElement) || !(dropdownElement instanceof HTMLElement) || !(searchElement instanceof HTMLElement)) {
        return null;
      }

      return {
        menuOpen: Array.from(navigationElement.querySelectorAll<HTMLElement>(".bf-top-navigation-menu-toggle")).some(toggle => toggle.getAttribute("aria-expanded") === "true"),
        searchOpen: searchElement.getAttribute("aria-hidden") === "false",
        navHidden: navElement.getAttribute("aria-hidden"),
        expanded: menuToggle.getAttribute("aria-expanded"),
        dropdownActive: dropdownItem.classList.contains("is-active"),
        dropdownExpanded: dropdownToggle.getAttribute("aria-expanded"),
        dropdownHidden: dropdownElement.getAttribute("aria-hidden")
      };
    });

    assert(mobileClosedState, "Expected mobile top-navigation closed state to be measurable.");
    assert(!mobileClosedState.menuOpen && !mobileClosedState.searchOpen, "Expected Escape to close the mobile top-navigation states.");
    assert(mobileClosedState.navHidden === "true", `Expected top-navigation nav aria-hidden=true after Escape, got ${mobileClosedState.navHidden}.`);
    assert(mobileClosedState.expanded === "false", `Expected mobile menu toggle aria-expanded=false after Escape, got ${mobileClosedState.expanded}.`);
    assert(!mobileClosedState.dropdownActive, "Expected Escape to close active mobile dropdown items.");
    assert(mobileClosedState.dropdownExpanded === "false", `Expected Escape to reset mobile dropdown aria-expanded=false, got ${mobileClosedState.dropdownExpanded}.`);
    assert(mobileClosedState.dropdownHidden === "true", `Expected Escape to hide mobile dropdown menus, got aria-hidden=${mobileClosedState.dropdownHidden}.`);

    await mobilePage.close();
  } finally {
    await browser.close();
  }
}

async function verifyBodySizedUiTypography(origin: string): Promise<void> {
  const demos = [
    { route: "/demo/components/button.html", selector: ".pc-content .bf-button", label: "button" },
    { route: "/demo/components/controls.html", selector: ".pc-content .bf-form-label", label: "form label" },
    { route: "/demo/components/controls.html", selector: ".pc-content .bf-input", label: "input" },
    { route: "/demo/components/chip.html", selector: ".pc-content .bf-chip", label: "chip" },
    { route: "/demo/components/status-label.html", selector: ".pc-content .bf-status-label", label: "status label", indicator: true },
    { route: "/demo/components/badge.html", selector: ".pc-content .bf-badge", label: "badge", indicator: true },
    { route: "/demo/components/breadcrumbs.html", selector: ".pc-content .bf-breadcrumbs-item", label: "breadcrumb" },
    { route: "/demo/components/side-navigation.html", selector: ".pc-content .bf-side-navigation-link", label: "side-navigation link" },
    { route: "/demo/components/tabs.html", selector: ".pc-content .bf-tabs-link", label: "tab" },
    { route: "/demo/components/accordion.html", selector: ".pc-content .bf-accordion-tab", label: "accordion tab" }
  ] as const;
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 960 }
    });

    for (const demo of demos) {
      await page.goto(`${origin}${demo.route}`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      await disableDemoChromeHitTesting(page);

      const tierSelect = page.locator("[data-page-chrome-tier-select]");
      await tierSelect.waitFor({ state: "visible" });

      for (const tier of tiers) {
        await tierSelect.selectOption(tier);
        await page.waitForFunction(
          expectedTier => document.body.dataset.bfTier === expectedTier,
          tier
        );
        await page.waitForTimeout(180);

        const state = await page.evaluate(({ selector }) => {
          const target = document.querySelector(selector);
          const body = document.body;

          if (!(target instanceof HTMLElement) || !(body instanceof HTMLElement)) {
            return null;
          }

          const targetStyles = getComputedStyle(target);
          const bodyStyles = getComputedStyle(body);
          const probe = document.createElement("span");
          probe.style.fontSize = "var(--bf-body-font-size)";
          probe.style.lineHeight = "var(--bf-body-line-height)";
          probe.style.position = "absolute";
          probe.style.visibility = "hidden";
          body.appendChild(probe);
          const probeStyles = getComputedStyle(probe);
          const resolvedBodyFontSize = probeStyles.fontSize;
          const resolvedBodyLineHeight = probeStyles.lineHeight;
          probe.remove();

          return {
            bodyTier: body.dataset.bfTier ?? null,
            bodyFontSize: bodyStyles.fontSize,
            bodyLineHeight: bodyStyles.lineHeight,
            bodyRoleFontSize: bodyStyles.getPropertyValue("--bf-body-font-size").trim(),
            bodyRoleLineHeight: bodyStyles.getPropertyValue("--bf-body-line-height").trim(),
            resolvedBodyFontSize,
            resolvedBodyLineHeight,
            targetFontSize: targetStyles.fontSize,
            targetLineHeight: targetStyles.lineHeight
          };
        }, { selector: demo.selector });

        assert(state, `Expected ${demo.label} typography state to be measurable in ${tier}.`);
        assert(state.bodyTier === tier, `Expected ${demo.label} page to switch to ${tier}, got ${state.bodyTier}.`);
        if ("indicator" in demo) {
          const expectedFontSize = tier === "os" ? "10px" : "12px";
          assert(state.targetFontSize === expectedFontSize && state.targetLineHeight === "16px", `Expected ${demo.label} to use the approved invariant indicator type in ${tier}; got ${state.targetFontSize}/${state.targetLineHeight}.`);
        } else {
          assert(state.targetFontSize === state.resolvedBodyFontSize, `Expected ${demo.label} font-size to match the active body role in ${tier}. Body role ${state.bodyRoleFontSize} (${state.resolvedBodyFontSize}), target ${state.targetFontSize}.`);
          assert(state.targetLineHeight === state.resolvedBodyLineHeight, `Expected ${demo.label} line-height to match the active body role in ${tier}. Body role ${state.bodyRoleLineHeight} (${state.resolvedBodyLineHeight}), target ${state.targetLineHeight}.`);
        }

        if (demo.route.endsWith("/accordion.html")) {
          const keyline = await page.evaluate(() => {
            const tab = document.querySelector<HTMLElement>(".pc-content .bf-accordion-tab");
            const panel = document.querySelector<HTMLElement>(".pc-content .bf-accordion-panel[aria-hidden='false']");
            const paragraph = panel?.querySelector<HTMLElement>("p");
            if (!tab || !panel || !paragraph) return null;
            const tabRange = document.createRange();
            tabRange.selectNodeContents(tab);
            const paragraphRange = document.createRange();
            paragraphRange.selectNodeContents(paragraph);
            const tabText = Array.from(tabRange.getClientRects()).at(-1);
            const paragraphText = Array.from(paragraphRange.getClientRects()).at(0);
            const probe = document.createElement("span");
            probe.style.cssText = "position:absolute;visibility:hidden;inline-size:calc(var(--bf-disclosure-group-inset) + var(--bf-disclosure-icon-inline-size) + var(--bf-disclosure-gap));block-size:1px";
            document.body.appendChild(probe);
            const disclosureOffset = probe.getBoundingClientRect().width;
            probe.remove();
            return {
              delta: Math.abs((paragraphText?.left ?? 0) - (tabText?.left ?? 0)),
              paddingStart: Number.parseFloat(getComputedStyle(panel).paddingInlineStart),
              disclosureOffset
            };
          });
          assert(keyline, `Expected ${tier} accordion label/panel keyline geometry to be measurable.`);
          assert(keyline.delta <= 1 && Math.abs(keyline.paddingStart - keyline.disclosureOffset) <= 0.05, `Expected ${tier} accordion panel copy to share the tab-label keyline from disclosure variables; got ${JSON.stringify(keyline)}.`);
        }
      }
    }

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyInlineIconMetricAlignment(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const tones = ["light", "dark"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 900 }
    });
    await page.goto(`${origin}/demo/components/icon.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);

    const tierSelect = page.locator("[data-page-chrome-tier-select]");
    const toneToggle = page.locator("[data-page-chrome-tone-toggle]");
    const rowSelector = [
      "[data-baseline-label='icon row search']",
      "[data-baseline-label='icon row close']",
      "[data-baseline-label='icon row success grey']",
      "[data-baseline-label='icon row error grey']",
      "[data-baseline-label='icon size default']"
    ].join(", ");

    for (const tone of tones) {
      const wantsDark = tone === "dark";
      if (await toneToggle.isChecked() !== wantsDark) {
        await toneToggle.setChecked(wantsDark, { force: true });
      }
      await page.waitForFunction(expected => document.body.classList.contains("is-dark") === expected, wantsDark);

      for (const tier of tiers) {
        await tierSelect.selectOption(tier);
        await page.waitForFunction(expected => document.body.dataset.bfTier === expected, tier);
        const rows = await page.locator(rowSelector).evaluateAll(hosts => hosts.map(host => {
          const icon = host.querySelector<HTMLElement>(".bf-icon");
          if (!icon) return null;

          const baselineProbe = document.createElement("span");
          baselineProbe.style.cssText = "display:inline-block;inline-size:0;block-size:0;margin:0;padding:0;border:0;line-height:0;vertical-align:baseline";
          host.append(baselineProbe);

          const capProbe = document.createElement("span");
          capProbe.style.cssText = "position:fixed;visibility:hidden;display:block;inline-size:0;block-size:1cap;font:inherit";
          host.append(capProbe);

          const opticalProbe = document.createElement("span");
          opticalProbe.style.cssText = "position:fixed;visibility:hidden;display:block;inline-size:0;block-size:calc(var(--bf-border-width) * 0.5)";
          host.append(opticalProbe);

          const iconRect = icon.getBoundingClientRect();
          const baseline = baselineProbe.getBoundingClientRect().top;
          const capHeight = capProbe.getBoundingClientRect().height;
          const opticalOffset = opticalProbe.getBoundingClientRect().height;
          const actualCenter = iconRect.top + (iconRect.height / 2);
          const expectedCenter = baseline - (capHeight / 2) - opticalOffset;
          const result = {
            label: host.getAttribute("data-baseline-label"),
            actualCenter,
            baseline,
            capHeight,
            delta: actualCenter - expectedCenter,
            iconHeight: iconRect.height,
            opticalOffset,
            verticalAlign: getComputedStyle(icon).verticalAlign
          };

          baselineProbe.remove();
          capProbe.remove();
          opticalProbe.remove();
          return result;
        }));

        assert(rows.length === 5 && rows.every(Boolean), `Expected five default inline-icon metric fixtures in ${tier}/${tone}; got ${JSON.stringify(rows)}.`);
        assert(rows.every(row => row && Math.abs(row.delta) <= 0.51), `Expected ${tier}/${tone} default inline icons to centre on the font cap height within raster tolerance; got ${JSON.stringify(rows)}.`);
        assert(rows.every(row => row && row.verticalAlign !== "bottom"), `Expected ${tier}/${tone} inline icons to use the shared metric baseline shift instead of line-box bottom alignment; got ${JSON.stringify(rows)}.`);
      }
    }

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyInlineListSeparatorSpacing(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const tones = ["light", "dark"] as const;
  const directions = ["ltr", "rtl"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 900 }
    });
    await page.goto(`${origin}/demo/components/inline-list.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);

    const tierSelect = page.locator("[data-page-chrome-tier-select]");
    const toneToggle = page.locator("[data-page-chrome-tone-toggle]");

    for (const tone of tones) {
      const wantsDark = tone === "dark";
      if (await toneToggle.isChecked() !== wantsDark) {
        await toneToggle.setChecked(wantsDark, { force: true });
      }
      await page.waitForFunction(expected => document.body.classList.contains("is-dark") === expected, wantsDark);

      for (const tier of tiers) {
        await tierSelect.selectOption(tier);
        await page.waitForFunction(expected => document.body.dataset.bfTier === expected, tier);

        for (const direction of directions) {
          const geometry = await page.evaluate(dir => {
            const list = document.querySelector<HTMLElement>(".pc-content .bf-inline-list.is-middot");
            const plainList = document.querySelector<HTMLElement>(".pc-content .bf-inline-list:not(.is-middot)");
            if (!list || !plainList) return null;

            const originalDirection = list.getAttribute("dir");
            list.setAttribute("dir", dir);
            const items = Array.from(list.querySelectorAll<HTMLElement>(".bf-inline-list-item"));
            const links = items.map(item => item.querySelector<HTMLElement>("a"));
            if (items.length !== 3 || links.some(link => !link)) {
              if (originalDirection === null) list.removeAttribute("dir");
              else list.setAttribute("dir", originalDirection);
              return null;
            }

            const listStyles = getComputedStyle(list);
            const plainListStyles = getComputedStyle(plainList);
            const result = {
              columnGap: Number.parseFloat(listStyles.columnGap),
              direction: listStyles.direction,
              display: listStyles.display,
              flexWrap: listStyles.flexWrap,
              itemMargins: items.map(item => Number.parseFloat(getComputedStyle(item).marginInlineEnd)),
              plainColumnGap: Number.parseFloat(plainListStyles.columnGap),
              plainDisplay: plainListStyles.display,
              plainFlexWrap: plainListStyles.flexWrap,
              plainItemMargins: Array.from(plainList.querySelectorAll<HTMLElement>(".bf-inline-list-item")).map(item => Number.parseFloat(getComputedStyle(item).marginInlineEnd)),
              rootFontSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
              separatorContents: items.map(item => getComputedStyle(item, "::after").content),
              separatorMargins: items.map(item => Number.parseFloat(getComputedStyle(item, "::after").marginInlineStart)),
              separatorPaddings: items.map(item => Number.parseFloat(getComputedStyle(item, "::after").paddingInlineStart)),
              sharedSpace: listStyles.getPropertyValue("--bf-inline-list-space").trim()
            };

            if (originalDirection === null) list.removeAttribute("dir");
            else list.setAttribute("dir", originalDirection);
            return result;
          }, direction);

          assert(geometry, `Expected ${tier}/${tone}/${direction} middot-list geometry to be measurable.`);
          assert(geometry.display === "flex" && geometry.flexWrap === "wrap" && geometry.plainDisplay === "flex" && geometry.plainFlexWrap === "wrap", `Expected ${tier}/${tone}/${direction} inline lists to remove inline source-whitespace from relationship geometry; got ${JSON.stringify(geometry)}.`);
          assert(geometry.sharedSpace === "0.5rem" && Math.abs(geometry.columnGap - (geometry.rootFontSize * 0.5)) <= 0.01 && Math.abs(geometry.plainColumnGap - geometry.columnGap) <= 0.01, `Expected ${tier}/${tone}/${direction} inline-list parents to own the shared 0.5rem relationship gap; got ${JSON.stringify(geometry)}.`);
          assert(geometry.separatorMargins.every(margin => margin === 0) && geometry.separatorPaddings.slice(0, -1).every(padding => Math.abs(padding - geometry.columnGap) <= 0.01), `Expected ${tier}/${tone}/${direction} middot separators to use owned padding before the dot instead of a relationship margin; got ${JSON.stringify(geometry)}.`);
          assert(geometry.plainItemMargins.every(margin => margin === 0), `Expected ${tier}/${tone}/${direction} plain inline-list items to leave relationship spacing to the parent gap; got ${JSON.stringify(geometry)}.`);
          assert(geometry.itemMargins.every(margin => margin === 0), `Expected ${tier}/${tone}/${direction} middot items not to add a second trailing spacing owner; got ${JSON.stringify(geometry)}.`);
          assert(geometry.separatorContents.slice(0, -1).every(content => content === '"•"') && geometry.separatorContents.at(-1) === "none", `Expected ${tier}/${tone}/${direction} only inter-item positions to paint a middot separator; got ${JSON.stringify(geometry)}.`);
          assert(geometry.direction === direction, `Expected middot-list logical spacing to mirror in ${direction}; got ${JSON.stringify(geometry)}.`);
        }
      }
    }

    await page.setViewportSize({ width: 220, height: 900 });
    for (const tier of tiers) {
      await tierSelect.selectOption(tier);
      await page.waitForFunction(expected => document.body.dataset.bfTier === expected, tier);
      const wrapped = await page.evaluate(() => {
        const list = document.querySelector<HTMLElement>(".pc-content .bf-inline-list.is-middot");
        if (!list) return null;
        const items = Array.from(list.querySelectorAll<HTMLElement>(".bf-inline-list-item"));
        const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        const baseline = Number.parseFloat(getComputedStyle(document.body).getPropertyValue("--bf-baseline")) * rootFontSize;
        const listRect = list.getBoundingClientRect();
        return {
          baseline,
          itemTops: items.map(item => item.getBoundingClientRect().top),
          listHeight: listRect.height,
          overflow: list.scrollWidth - list.clientWidth
        };
      });

      assert(wrapped && new Set(wrapped.itemTops.map(top => Math.round(top))).size > 1, `Expected the narrow ${tier} middot list to exercise wrapping; got ${JSON.stringify(wrapped)}.`);
      assert(wrapped.overflow <= 1, `Expected the narrow ${tier} middot list not to overflow inline; got ${JSON.stringify(wrapped)}.`);
      assert(Math.abs((wrapped.listHeight / wrapped.baseline) - Math.round(wrapped.listHeight / wrapped.baseline)) <= 0.05, `Expected the narrow ${tier} middot list to keep its wrapped block on baseline phase; got ${JSON.stringify(wrapped)}.`);
    }

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyNestedAuxiliaryGeometry(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const tones = ["light", "dark"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 900 }
    });

    const selectTone = async (tone: typeof tones[number]): Promise<void> => {
      const toggle = page.locator("[data-page-chrome-tone-toggle]");
      const wantsDark = tone === "dark";
      if (await toggle.isChecked() !== wantsDark) {
        await toggle.setChecked(wantsDark, { force: true });
      }
      await page.waitForFunction(expectedDark => document.body.classList.contains("is-dark") === expectedDark, wantsDark);
    };

    await page.goto(`${origin}/demo/components/side-navigation.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      await selectTone(tone);
      for (const tier of tiers) {
        await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
        const navigation = await page.evaluate(() => {
          const plainHost = document.querySelector<HTMLElement>(".pc-content .bf-side-navigation-link:not(:has(.is-nested))");
          const nested = Array.from(document.querySelectorAll<HTMLElement>(".pc-content :is(.bf-chip, .bf-status-label).is-nested"));
          if (!plainHost || nested.length === 0) return null;
          const plainHeight = plainHost.getBoundingClientRect().height;
          return nested.map(child => {
            const host = child.closest<HTMLElement>(".bf-side-navigation-link, .bf-side-navigation-text");
            const childStyles = getComputedStyle(child);
            const hostStyles = host ? getComputedStyle(host) : null;
            const childBox = child.getBoundingClientRect();
            const hostBox = host?.getBoundingClientRect();
            return {
              childHeight: childBox.height,
              childKind: child.classList.contains("bf-chip") ? "chip" : "status",
              hostHeight: hostBox?.height ?? 0,
              hostLineHeight: Number.parseFloat(hostStyles?.lineHeight ?? "0"),
              hostClearanceStart: hostBox ? childBox.top - hostBox.top : 0,
              hostClearanceEnd: hostBox ? hostBox.bottom - childBox.bottom : 0,
              marginBlockEnd: Number.parseFloat(childStyles.marginBlockEnd),
              marginBlockStart: Number.parseFloat(childStyles.marginBlockStart),
              paddingBlockEnd: Number.parseFloat(childStyles.paddingBlockEnd),
              paddingBlockStart: Number.parseFloat(childStyles.paddingBlockStart),
              borderBlockEnd: Number.parseFloat(childStyles.borderBlockEndWidth),
              borderBlockStart: Number.parseFloat(childStyles.borderBlockStartWidth),
              strokeBoxShadow: childStyles.boxShadow,
              plainHeight
            };
          });
        });
        assert(navigation?.length === 5, `Expected ${tier}/${tone} side navigation to expose five nested auxiliary fixtures: ${JSON.stringify(navigation)}.`);
        assert(navigation.every(item => Math.abs(item.hostHeight - item.plainHeight) <= 0.1), `Expected ${tier}/${tone} nested auxiliary surfaces not to enlarge side-navigation rows: ${JSON.stringify(navigation)}.`);
        assert(navigation.every(item => item.childKind === "chip"
          ? item.hostClearanceStart > 0.1 && item.hostClearanceEnd > 0.1
          : item.childHeight <= item.hostLineHeight + 0.1), `Expected ${tier}/${tone} governed dense Chips to clear their unchanged row edges and invariant StatusLabels to fit the host body line: ${JSON.stringify(navigation)}.`);
        const indicatorHalfLeading = tier === "os" ? -3 : -2;
        assert(navigation.every(item => {
          const expectedMargin = item.childKind === "status" ? indicatorHalfLeading : 0;
          return Math.abs(item.marginBlockStart - expectedMargin) <= 0.01 && Math.abs(item.marginBlockEnd - expectedMargin) <= 0.01 && Math.abs(item.paddingBlockStart - item.paddingBlockEnd) <= 0.1;
        }), `Expected ${tier}/${tone} nested Chips to keep zero margins and StatusLabel to keep approved symmetric half-leading, with symmetric padding: ${JSON.stringify(navigation)}.`);
        assert(navigation.every(item => item.borderBlockStart === 0 && item.borderBlockEnd === 0 && (item.childKind !== "chip" || item.strokeBoxShadow !== "none")), `Expected ${tier}/${tone} nested Chip boundaries to self-paint without adding block footprint: ${JSON.stringify(navigation)}.`);
      }
    }

    await page.goto(`${origin}/demo/components/tabs.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      await selectTone(tone);
      for (const tier of tiers) {
        await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
        const tabs = await page.evaluate(() => {
          const nestedTab = document.querySelector<HTMLElement>(".bf-tabs-link:has(.bf-badge.is-nested)");
          const plainTab = document.querySelector<HTMLElement>(".bf-tabs-link:not(:has(.bf-badge))");
          const badge = nestedTab?.querySelector<HTMLElement>(".bf-badge.is-nested");
          if (!nestedTab || !plainTab || !badge) return null;
          return {
            badgeHeight: badge.getBoundingClientRect().height,
            nestedHeight: nestedTab.getBoundingClientRect().height,
            nestedLineHeight: Number.parseFloat(getComputedStyle(nestedTab).lineHeight),
            plainHeight: plainTab.getBoundingClientRect().height
          };
        });
        assert(tabs && Math.abs(tabs.nestedHeight - tabs.plainHeight) <= 0.1 && tabs.badgeHeight <= tabs.nestedLineHeight + 0.1, `Expected ${tier}/${tone} nested tab badge to fit without changing the tab row: ${JSON.stringify(tabs)}.`);
      }
    }

    await page.goto(`${origin}/demo/spec/spacing-vertical.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      await selectTone(tone);
      for (const tier of tiers) {
        await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
        const audit = await page.evaluate(() => {
          const activeTab = document.querySelector<HTMLElement>(
            "[aria-label='Tab action'] .bf-tabs-link"
          );
          const plainRow = document.querySelector<HTMLElement>(
            "[aria-label='Plain table cell'] .bf-table tr"
          );
          const nestedRow = document.querySelector<HTMLElement>(
            "[aria-label='Table chip badge'] .bf-table tr"
          );
          const nestedCell = nestedRow?.querySelector<HTMLElement>("td");
          const nestedChip = nestedRow?.querySelector<HTMLElement>(".bf-chip.is-nested");
          const nestedBadge = nestedChip?.querySelector<HTMLElement>(".bf-badge.is-nested");
          const controlTable = document.querySelector<HTMLTableElement>(
            "[aria-label='Table control row fit comparison']"
          );
          const plainTextRow = controlTable?.querySelector<HTMLElement>(
            "[aria-label='Plain text row']"
          );
          const controlRow = controlTable?.querySelector<HTMLElement>(
            "tr[aria-label='Control row']"
          );
          const plainTextCell = plainTextRow?.querySelector<HTMLElement>("td");
          const controlCell = controlRow?.querySelector<HTMLElement>("td");
          const nestedTextInput = controlRow?.querySelector<HTMLElement>("[aria-label='Table text input']");
          const nestedNumberInput = controlRow?.querySelector<HTMLElement>("[aria-label='Table number input']");
          const controlTargets = controlRow
            ? [
                nestedTextInput?.closest<HTMLElement>(".bf-field-boundary") ?? null,
                nestedNumberInput?.closest<HTMLElement>(".bf-field-boundary") ?? null,
                controlRow.querySelector<HTMLElement>(".bf-button"),
                controlRow.querySelector<HTMLElement>(".bf-checkbox-label"),
                controlRow.querySelector<HTMLElement>(".bf-radio-label")
              ]
            : [];
          const standaloneTextInput = document.querySelector<HTMLElement>("[aria-label='Text input'] .bf-input");
          const standaloneNumberInput = document.querySelector<HTMLElement>("[aria-label='Number input'] .bf-input");
          const standaloneTargets = [
            standaloneTextInput?.closest<HTMLElement>(".bf-field-boundary") ?? null,
            standaloneNumberInput?.closest<HTMLElement>(".bf-field-boundary") ?? null,
            document.querySelector<HTMLElement>("[aria-label='Button'] .bf-button"),
            document.querySelector<HTMLElement>("[aria-label='Checkbox'] .bf-checkbox-label"),
            document.querySelector<HTMLElement>("[aria-label='Radio'] .bf-radio-label")
          ];
          const nestedSelectionLabels = controlRow
            ? [
                controlRow.querySelector<HTMLElement>(".bf-checkbox.is-nested > .bf-checkbox-label"),
                controlRow.querySelector<HTMLElement>(".bf-radio.is-nested > .bf-radio-label")
              ]
            : [];
          if (
            !activeTab ||
            !plainRow ||
            !nestedRow ||
            !nestedCell ||
            !nestedChip ||
            !nestedBadge ||
            !plainTextRow ||
            !controlRow ||
            !plainTextCell ||
            !controlCell ||
            controlTargets.some(target => !target) ||
            standaloneTargets.some(target => !target) ||
            nestedSelectionLabels.some(label => !label)
          ) {
            return null;
          }
          const chipRect = nestedChip.getBoundingClientRect();
          const badgeRect = nestedBadge.getBoundingClientRect();
          const badgeStyles = getComputedStyle(nestedBadge);
          const badgePaintHeight = Number.parseFloat(badgeStyles.backgroundSize.split(",")[0]!.trim().split(/\s+/)[1]!);
          const badgePaintTop = badgeRect.top + ((badgeRect.height - badgePaintHeight) / 2);
          const badgePaintBottom = badgePaintTop + badgePaintHeight;
          const activeStyles = getComputedStyle(activeTab, "::after");
          const plainTextCellStyles = getComputedStyle(plainTextCell);
          const controlCellStyles = getComputedStyle(controlCell);
          const rowBorderSize = Number.parseFloat(
            plainTextCellStyles.borderBlockEndWidth
          );
          return {
            activeClass: activeTab.classList.contains("is-active"),
            activeRule: activeStyles.boxShadow,
            selected: activeTab.getAttribute("aria-selected"),
            tabIndex: activeTab.getAttribute("tabindex"),
            rowHeightDelta: Math.abs(
              plainRow.getBoundingClientRect().height -
                nestedRow.getBoundingClientRect().height
            ),
            chipHeight: chipRect.height,
            cellLineHeight: Number.parseFloat(getComputedStyle(nestedCell).lineHeight),
            badgeContained:
              badgePaintTop >= chipRect.top - 0.1 &&
              badgePaintBottom <= chipRect.bottom + 0.1,
            controlRowHeightDelta: Math.abs(
              controlRow.getBoundingClientRect().height -
                plainTextRow.getBoundingClientRect().height
            ),
            controlTargetHeights: controlTargets.map(
              target => target!.getBoundingClientRect().height
            ),
            standaloneTargetHeights: standaloneTargets.map(
              target => target!.getBoundingClientRect().height
            ),
            nestedSelectionMarkCenterDeltas: nestedSelectionLabels.map(label => {
              const labelHeight = label!.getBoundingClientRect().height;
              const markStyles = getComputedStyle(label!, "::before");
              const markStart = Number.parseFloat(markStyles.insetBlockStart);
              const markSize = Number.parseFloat(markStyles.blockSize);
              return Math.abs(markStart + (markSize / 2) - (labelHeight / 2));
            }),
            controlCellLineHeight: Number.parseFloat(controlCellStyles.lineHeight),
            controlCellPaddingBlockStart: Number.parseFloat(
              controlCellStyles.paddingBlockStart
            ),
            controlCellPaddingBlockEnd: Number.parseFloat(
              controlCellStyles.paddingBlockEnd
            ),
            controlCellBorderBlockEnd: Number.parseFloat(
              controlCellStyles.borderBlockEndWidth
            ),
            controlCellOverflow: controlCellStyles.overflow,
            plainCellPaddingBlockStart: Number.parseFloat(
              plainTextCellStyles.paddingBlockStart
            ),
            plainCellPaddingBlockEnd: Number.parseFloat(
              plainTextCellStyles.paddingBlockEnd
            ),
            plainCellBorderBlockEnd: Number.parseFloat(
              plainTextCellStyles.borderBlockEndWidth
            ),
            plainCellOverflow: plainTextCellStyles.overflow,
            rowBorderSize
          };
        });
        assert(
          audit &&
            audit.activeClass &&
            audit.selected === "true" &&
            audit.tabIndex === "0" &&
            audit.activeRule !== "none",
          `Expected ${tier}/${tone} audit tab to paint its active rule before interaction: ${JSON.stringify(audit)}.`
        );
        assert(
          audit &&
            audit.badgeContained &&
            (tier === "os"
              ? audit.chipHeight <= audit.cellLineHeight + 0.1
              : Math.abs(audit.chipHeight - (audit.cellLineHeight + 8)) <= 0.1) &&
            audit.rowHeightDelta <= 0.1,
          `Expected ${tier}/${tone} nested badge to stay inside its governed table Chip without enlarging the row: ${JSON.stringify(audit)}.`
        );
        assert(
          audit &&
            audit.controlRowHeightDelta <= audit.rowBorderSize &&
            audit.nestedSelectionMarkCenterDeltas.every(
              delta => delta <= audit.rowBorderSize
            ) &&
            (tier === "os"
              ? audit.controlTargetHeights.every(height => height <= audit.controlCellLineHeight + audit.rowBorderSize) &&
                Math.abs(audit.controlCellPaddingBlockStart - audit.plainCellPaddingBlockStart) <= audit.rowBorderSize &&
                Math.abs(audit.controlCellPaddingBlockEnd - audit.plainCellPaddingBlockEnd) <= audit.rowBorderSize
              : audit.controlTargetHeights.slice(0, 3).every(height => Math.abs(height - (audit.controlCellLineHeight + 8)) <= 0.1) &&
                audit.controlTargetHeights.slice(3).every(height => height <= audit.controlCellLineHeight + audit.rowBorderSize) &&
                Math.abs(audit.controlCellPaddingBlockStart - (audit.plainCellPaddingBlockStart - 4)) <= 0.01 &&
                Math.abs(audit.controlCellPaddingBlockEnd - (audit.plainCellPaddingBlockEnd - 4)) <= 0.01) &&
            audit.controlCellBorderBlockEnd === audit.plainCellBorderBlockEnd &&
            audit.controlCellOverflow === audit.plainCellOverflow,
          `Expected ${tier}/${tone} explicitly nested controls to fit inside the ordinary table-cell rhythm: ${JSON.stringify(audit)}.`
        );
      }
    }

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyDenseTableEnrollment(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const tones = ["light", "dark"] as const;
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.addInitScript("globalThis.__name = value => value;");
    for (const tier of tiers) {
      for (const tone of tones) {
        await page.setContent(`<!doctype html><html><head>
          <link rel="stylesheet" href="${origin}/demo/demo-fonts.css">
          <link rel="stylesheet" href="${origin}/dist/tiers/${tier}/styles.css">
          </head><body class="bf-theme bf-tier-${tier} is-${tone}">
          <table class="bf-table"><tbody><tr data-case="plain"><td><span data-text>Active</span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="hidden"><td><span data-target>Active</span><input class="bf-input" type="hidden" value="metadata"></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="plain-two"><td><span data-target>First line<br>Second line</span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="button"><td><button class="bf-button" type="button" data-target>Active</button></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="legacy-button"><td><button class="bf-button is-nested" type="button" data-target>Active</button></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="legacy-input"><td><span class="bf-field-boundary"><input class="bf-input is-nested" type="text" value="Active" data-target></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="disabled"><td><button class="bf-button" type="button" disabled data-target>Active</button></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="leading"><td><button class="bf-button is-icon" type="button" data-target><span class="bf-icon is-search" aria-hidden="true"></span><span class="bf-button-label">Active</span></button></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="icon"><td><button class="bf-button is-icon" type="button" aria-label="Search" data-target><span class="bf-icon is-search"></span></button></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="link"><td><button class="bf-button is-link" type="button" data-target>Active</button></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="chip"><td><span class="bf-chip" data-target><span class="bf-chip-value">Active</span></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="click-chip"><td><button class="bf-chip" type="button" data-target><span class="bf-chip-value">Active</span></button></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="dismiss-chip"><td><span class="bf-chip" data-target><span class="bf-chip-value">Active</span><button class="bf-chip-dismiss" type="button" aria-label="Dismiss"></button></span></td></tr></tbody></table>
          <table class="bf-table"><thead><tr data-case="header"><th><span class="bf-chip" data-target><span class="bf-chip-value">Active</span></span></th></tr></thead></table>
          <table class="bf-table"><tbody><tr data-case="neutral"><td><span data-neutral><span class="bf-chip" data-target><span class="bf-chip-value">Active</span></span></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="input"><td><span class="bf-field-boundary"><input class="bf-input" type="text" value="Active" data-target></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="neutral-input"><td><span class="bf-field-boundary"><span data-neutral><input class="bf-input" type="text" value="Active" data-target></span></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="select"><td><span class="bf-field-boundary"><select class="bf-input" data-target><option>Active</option></select></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="textarea"><td><span class="bf-field-boundary"><textarea class="bf-input" rows="2" data-target>First line\nSecond line</textarea></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="reset"><td><span class="bf-theme"><button class="bf-button" type="button" data-target>Active</button></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="reset-plain"><td data-reset-plain-outer><div class="bf-theme"><table class="bf-table"><tbody><tr><td><span data-target>Reset</span></td></tr></tbody></table></div></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr><td><span class="bf-field-boundary" data-reset-owner><span class="bf-theme"><input class="bf-input" type="text" value="Reset" data-target></span></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr><td><span class="bf-field-boundary" data-cell-owner><table class="bf-table"><tbody><tr><td><input class="bf-input" type="text" value="Inner" data-target></td></tr></tbody></table></span></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr data-case="nested-outer"><td data-outer><table class="bf-table"><tbody><tr data-case="nested-inner"><td><span class="bf-chip" data-target><span class="bf-chip-value">Active</span></span></td></tr></tbody></table></td></tr></tbody></table>
          <table class="bf-table"><tbody><tr><td data-product-outer><div class="bf-theme bf-tier-documentation"><table class="bf-table"><tbody><tr data-case="product-plain"><td><span data-target>Active</span></td></tr></tbody></table><table class="bf-table"><tbody><tr data-case="product-inner"><td><span class="bf-chip" data-target><span class="bf-chip-value">Active</span></span></td></tr></tbody></table></div></td></tr></tbody></table>
          <div data-standalone><button class="bf-button" type="button" data-target>Active</button><span class="bf-chip" data-target><span class="bf-chip-value">Active</span></span><span class="bf-field-boundary"><input class="bf-input" type="text" value="Active" data-target></span><span class="bf-field-boundary"><select class="bf-input" data-target><option>Active</option></select></span><span class="bf-field-boundary"><textarea class="bf-input" rows="2" data-target>First line\nSecond line</textarea></span></div>
          </body></html>`, { waitUntil: "networkidle" });
        await page.evaluate("globalThis.__name = value => value");
        await waitForFonts(page);
        const geometry = await page.evaluate(() => {
          const number = (value: string) => Number.parseFloat(value);
          const baseline = (target: HTMLElement): number | null => {
            if (target.matches(".is-icon:not(:has(.bf-button-label))")) return null;
            if (target.matches("input, select, textarea")) {
              const rig = document.createElement("span");
              rig.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
              const clone = target.cloneNode(true) as HTMLElement;
              const style = getComputedStyle(target);
              clone.style.font = style.font;
              clone.style.lineHeight = style.lineHeight;
              clone.style.boxSizing = style.boxSizing;
              clone.style.appearance = style.appearance;
              clone.style.paddingBlock = `${style.paddingBlockStart} ${style.paddingBlockEnd}`;
              clone.style.paddingInline = `${style.paddingInlineStart} ${style.paddingInlineEnd}`;
              clone.style.inlineSize = `${target.getBoundingClientRect().width}px`;
              clone.style.blockSize = `${target.getBoundingClientRect().height}px`;
              const marker = document.createElement("span");
              marker.style.cssText = "display:inline-block;inline-size:0;block-size:0;margin:0;padding:0;border:0;vertical-align:baseline";
              rig.append(clone, marker);
              document.body.append(rig);
              const value = target.getBoundingClientRect().top + marker.getBoundingClientRect().top - clone.getBoundingClientRect().top;
              rig.remove();
              return value;
            }
            const text = [...target.querySelectorAll("*")].flatMap(element => [...element.childNodes])
              .concat([...target.childNodes]).find(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
            if (!text) return null;
            const marker = document.createElement("span");
            marker.style.cssText = "display:inline-block;inline-size:0;block-size:0;margin:0;padding:0;border:0;vertical-align:baseline";
            text.parentNode?.insertBefore(marker, text.nextSibling);
            const value = marker.getBoundingClientRect().top;
            marker.remove();
            return value;
          };
          const read = (row: HTMLElement) => {
            const target = row.querySelector<HTMLElement>("[data-target]");
            const cell = target?.closest<HTMLElement>("td, th");
            if (!target || !cell) throw new Error("Missing density fixture target.");
            const rowBox = row.getBoundingClientRect();
            const box = target.getBoundingClientRect();
            const style = getComputedStyle(target);
            const cellStyle = getComputedStyle(cell);
            const boundary = target.closest<HTMLElement>(".bf-field-boundary");
            const boundaryStyle = boundary ? getComputedStyle(boundary) : null;
            const paintBox = (boundary ?? target).getBoundingClientRect();
            const targetBaseline = baseline(target);
            const selectedProbe = document.createElement("span");
            selectedProbe.style.cssText = `position:absolute;visibility:hidden;block-size:0;inline-size:${style.getPropertyValue("--bf-density-control-block-inset")}`;
            document.body.append(selectedProbe);
            const selected = selectedProbe.getBoundingClientRect().width;
            selectedProbe.remove();
            return {
              row: rowBox.height,
              box: box.height,
              width: box.width,
              baseline: targetBaseline === null ? null : targetBaseline - rowBox.top,
              padding: number(style.paddingBlockStart),
              line: number(style.lineHeight),
              marginStart: number(style.marginBlockStart),
              marginEnd: number(style.marginBlockEnd),
              cellStart: number(cellStyle.paddingBlockStart),
              cellEnd: number(cellStyle.paddingBlockEnd),
              clearanceStart: paintBox.top - cell.getBoundingClientRect().top,
              clearanceEnd: cell.getBoundingClientRect().bottom - paintBox.bottom,
              paintOwner: boundary ? "field-boundary" : "target",
              selected,
              verticalAlign: style.verticalAlign,
              minBlockSize: style.minBlockSize,
              resize: style.resize,
              scrollHeight: target.scrollHeight,
              clientHeight: target.clientHeight,
              rows: target instanceof HTMLTextAreaElement ? target.rows : null,
              contentViewport: box.height - number(style.paddingBlockStart) - number(style.paddingBlockEnd) - number(style.borderBlockStartWidth) - number(style.borderBlockEndWidth),
              boundaryDisplay: boundaryStyle?.display ?? null,
              boundaryMarginStart: boundaryStyle ? number(boundaryStyle.marginBlockStart) : null,
              boundaryMarginEnd: boundaryStyle ? number(boundaryStyle.marginBlockEnd) : null
            };
          };
          const plainRow = document.querySelector<HTMLElement>("[data-case='plain']");
          const plainText = plainRow?.querySelector<HTMLElement>("[data-text]");
          if (!plainRow || !plainText) throw new Error("Missing plain density fixture.");
          const plainMarker = document.createElement("span");
          plainMarker.style.cssText = "display:inline-block;inline-size:0;block-size:0;margin:0;padding:0;border:0;vertical-align:baseline";
          plainText.append(plainMarker);
          const plainBaseline = plainMarker.getBoundingClientRect().top - plainRow.getBoundingClientRect().top;
          plainMarker.remove();
          const cases = Object.fromEntries([...document.querySelectorAll<HTMLElement>("tr[data-case]:not([data-case='plain'])")].map(row => [row.dataset.case, read(row)]));
          const standalone = [...document.querySelectorAll<HTMLElement>("[data-standalone] [data-target]")].map(target => {
            const style = getComputedStyle(target);
            const box = target.getBoundingClientRect();
            const textBaseline = baseline(target);
            return { box: box.height, baselineFromTop: textBaseline === null ? null : textBaseline - box.top, padding: number(style.paddingBlockStart), marginStart: number(style.marginBlockStart), marginEnd: number(style.marginBlockEnd), minBlockSize: style.minBlockSize, resize: style.resize, clientHeight: target.clientHeight, scrollHeight: target.scrollHeight, contentViewport: box.height - number(style.paddingBlockStart) - number(style.paddingBlockEnd) - number(style.borderBlockStartWidth) - number(style.borderBlockEndWidth), rows: target instanceof HTMLTextAreaElement ? target.rows : null };
          });
          const denseTextarea = document.querySelector<HTMLTextAreaElement>("[data-case='textarea'] textarea");
          if (!denseTextarea) throw new Error("Missing dense textarea interaction fixture.");
          const savedValue = denseTextarea.value;
          const savedBlockSize = denseTextarea.style.blockSize;
          const beforeHeight = denseTextarea.getBoundingClientRect().height;
          denseTextarea.value = Array.from({ length: 12 }, (_, index) => `Line ${index + 1}`).join("\n");
          denseTextarea.scrollTop = denseTextarea.scrollHeight;
          const textareaScrolls = denseTextarea.scrollTop > 0 && denseTextarea.scrollHeight > denseTextarea.clientHeight && Math.abs(denseTextarea.getBoundingClientRect().height - beforeHeight) < 0.1;
          denseTextarea.style.blockSize = `${beforeHeight + Number.parseFloat(getComputedStyle(denseTextarea).lineHeight) * 2}px`;
          const resizedHeight = denseTextarea.getBoundingClientRect().height;
          const resizedBoundaryHeight = denseTextarea.closest(".bf-field-boundary")?.getBoundingClientRect().height ?? 0;
          denseTextarea.style.blockSize = savedBlockSize;
          denseTextarea.value = savedValue;
          denseTextarea.scrollTop = 0;
          const textareaInteraction = { scrolls: textareaScrolls, beforeHeight, resizedHeight, resizedBoundaryHeight, rows: denseTextarea.rows };
          const outer = document.querySelector<HTMLElement>("[data-outer]");
          const productOuter = document.querySelector<HTMLElement>("[data-product-outer]");
          const resetPlainOuter = document.querySelector<HTMLElement>("[data-reset-plain-outer]");
          const plainCell = plainRow.querySelector<HTMLElement>("td");
          if (!resetPlainOuter || !plainCell) throw new Error("Missing fresh-product reset reference.");
          const resetPlainOuterStyle = getComputedStyle(resetPlainOuter);
          const plainCellStyle = getComputedStyle(plainCell);
          const stoppedOwners = ["[data-reset-owner]", "[data-cell-owner]"].map(selector => {
            const owner = document.querySelector<HTMLElement>(selector);
            if (!owner) throw new Error("Missing stopped field owner.");
            const style = getComputedStyle(owner);
            return { display: style.display, marginEnd: number(style.marginBlockEnd) };
          });
          const defaultBoundary = document.querySelector<HTMLElement>("[data-standalone] .bf-field-boundary");
          if (!defaultBoundary) throw new Error("Missing default field boundary.");
          return { plain: { row: plainRow.getBoundingClientRect().height, baseline: plainBaseline, cellStart: number(plainCellStyle.paddingBlockStart), cellEnd: number(plainCellStyle.paddingBlockEnd), line: number(getComputedStyle(plainText).lineHeight) }, cases, standalone, stoppedOwners, textareaInteraction, resetPlainOuter: { start: number(resetPlainOuterStyle.paddingBlockStart), end: number(resetPlainOuterStyle.paddingBlockEnd) }, defaultBoundaryMargin: number(getComputedStyle(defaultBoundary).marginBlockEnd), outerPadding: outer ? number(getComputedStyle(outer).paddingBlockStart) : null, productOuterPadding: productOuter ? number(getComputedStyle(productOuter).paddingBlockStart) : null };
        });
        const denseInset = tier === "os" ? 0 : 4;
        const plain = geometry.plain;
        assert(Math.abs(geometry.cases.hidden.row - plain.row) < 0.1, `Expected ${tier}/${tone} hidden metadata to leave the plain table seat unchanged: ${JSON.stringify(geometry.cases.hidden)}.`);
        assert(geometry.stoppedOwners.every(owner => owner.display === "grid" && Math.abs(owner.marginEnd - geometry.defaultBoundaryMargin) < 0.01), `Expected ${tier}/${tone} a descendant input across a product root or cell boundary not to enroll the outer field owner: ${JSON.stringify(geometry.stoppedOwners)}.`);
        const members = ["button", "legacy-button", "legacy-input", "disabled", "leading", "chip", "click-chip", "dismiss-chip", "header", "neutral", "input", "neutral-input", "select", "nested-inner"];
        {
          for (const name of members) {
            const item = geometry.cases[name];
            assert(Math.abs(item.row - plain.row) < 0.1, `Expected ${tier}/${tone} ${name} to preserve the plain table row; got ${JSON.stringify(item)} vs ${JSON.stringify(plain)}.`);
            assert(Math.abs(item.padding - denseInset) < 0.01 && Math.abs(item.selected - denseInset) < 0.01, `Expected ${tier}/${tone} ${name} to bind its existing ${denseInset}px member: ${JSON.stringify(item)}.`);
            assert(item.clearanceStart > 0 && item.clearanceEnd > 0, `Expected ${tier}/${tone} ${name} to retain positive painted clearance: ${JSON.stringify(item)}.`);
            if (item.baseline !== null) assert(Math.abs(item.baseline - plain.baseline) <= (["input", "neutral-input", "legacy-input", "select"].includes(name) ? 0.51 : 0.02), `Expected ${tier}/${tone} ${name} baseline to match the plain row (native inputs allow the observed half-pixel CSS baseline): ${JSON.stringify(item)} vs ${JSON.stringify(plain)}.`);
          }
          const icon = geometry.cases.icon;
          assert(Math.abs(icon.row - plain.row) < 0.1 && Math.abs(icon.box - icon.width) < 0.1 && icon.verticalAlign === "top" && icon.clearanceStart > 0 && icon.clearanceEnd > 0, `Expected ${tier}/${tone} icon-only flow to stay square within the plain row with positive clearance: ${JSON.stringify(icon)}.`);
          assert(Math.abs(geometry.cases.link.row - plain.row) < 0.1 && geometry.cases.reset.row > plain.row, `Expected ${tier}/${tone} link-style Button to follow the plain-text seat while a nested product reset retains default boxed geometry: ${JSON.stringify(geometry.cases)}.`);
          const reset = geometry.cases.reset;
          const resetPlain = geometry.cases["reset-plain"];
          const standaloneButton = geometry.standalone[0];
          const standaloneChip = geometry.standalone[1];
          assert(Math.abs(reset.baseline - resetPlain.baseline) < 0.02 && Math.abs(reset.row - resetPlain.row) < 0.1, `Expected ${tier}/${tone} the reset Button to share the first-line baseline and outer row with a fresh nested-product plain table seat: ${JSON.stringify({ reset, resetPlain })}.`);
          assert(Math.abs(reset.cellStart - plain.cellStart) < 0.01 && Math.abs(reset.cellEnd - plain.cellEnd) < 0.01 && Math.abs(geometry.resetPlainOuter.start - plain.cellStart) < 0.01 && Math.abs(geometry.resetPlainOuter.end - plain.cellEnd) < 0.01, `Expected ${tier}/${tone} both outer reset cells to keep ordinary unseated padding: ${JSON.stringify({ outer: geometry.resetPlainOuter, plain })}.`);
          assert(Math.abs(reset.padding - standaloneButton.padding) < 0.01 && Math.abs(reset.marginStart - standaloneButton.marginStart) < 0.01 && Math.abs(reset.marginEnd - standaloneButton.marginEnd) < 0.01 && Math.abs(reset.box - standaloneButton.box) < 0.1 && reset.clearanceStart > 0 && reset.clearanceEnd > 0, `Expected ${tier}/${tone} the nested product root to preserve standalone Button geometry and painted clearance: ${JSON.stringify({ reset, standaloneButton })}.`);
          assert(standaloneButton.baselineFromTop !== null && standaloneChip.baselineFromTop !== null && Math.abs(standaloneButton.baselineFromTop - plain.baseline) < 0.02 && Math.abs(standaloneChip.baselineFromTop - plain.baseline) < 0.02, `Expected ${tier}/${tone} standalone Button/Chip text baselines from their own occupied-block tops to match the plain table row baseline from row top: ${JSON.stringify({ plain, standaloneButton, standaloneChip })}.`);
          assert(Math.abs(geometry.outerPadding - geometry.cases.reset.cellStart) < 0.01 && Math.abs(geometry.cases["nested-inner"].cellStart - (geometry.cases.reset.cellStart - denseInset)) < 0.01, `Expected ${tier}/${tone} nested cells to select only their nearest owner: ${JSON.stringify(geometry)}.`);
          const neutralInput = geometry.cases["neutral-input"];
          assert(neutralInput.boundaryDisplay === "inline-grid" && neutralInput.boundaryMarginStart === 0 && neutralInput.boundaryMarginEnd === 0 && ["legacy-input", "input", "neutral-input", "select", "textarea"].every(name => geometry.cases[name].paintOwner === "field-boundary"), `Expected ${tier}/${tone} wrapped fields, including neutral descendants, to measure clearance at their painted boundary: ${JSON.stringify(neutralInput)}.`);
          assert(Math.abs(geometry.productOuterPadding - geometry.cases.reset.cellStart) < 0.01 && Math.abs(geometry.cases["product-inner"].row - geometry.cases["product-plain"].row) < 0.1 && geometry.cases["product-inner"].padding === 4, `Expected ${tier}/${tone} a nested product root to reset the outer provider and its own inner table to restart supported density: ${JSON.stringify(geometry)}.`);
          assert(geometry.textareaInteraction.scrolls && geometry.textareaInteraction.rows === 2 && geometry.textareaInteraction.resizedHeight > geometry.textareaInteraction.beforeHeight + 31 && Math.abs(geometry.textareaInteraction.resizedBoundaryHeight - geometry.textareaInteraction.resizedHeight) < 0.1, `Expected ${tier}/${tone} dense textarea to scroll in its configured viewport and its paint owner to follow an authored resize: ${JSON.stringify(geometry.textareaInteraction)}.`);
          const textarea = geometry.cases.textarea;
          const standaloneTextarea = geometry.standalone[4];
          const denseContentViewport = textarea.contentViewport;
          const standaloneContentViewport = standaloneTextarea.contentViewport;
          assert(textarea.padding === denseInset && textarea.row > plain.row && textarea.clearanceStart > 0 && textarea.clearanceEnd > 0 && textarea.resize === "vertical" && textarea.rows === 2 && textarea.scrollHeight >= textarea.clientHeight, `Expected ${tier}/${tone} Textarea to preserve a configured two-line, vertically resizable viewport with dense edges and positive clearance: ${JSON.stringify(textarea)}.`);
          assert(standaloneTextarea.rows === 2 && standaloneTextarea.resize === "vertical" && Math.abs(denseContentViewport - standaloneContentViewport) <= 0.1, `Expected ${tier}/${tone} dense Textarea to preserve the standalone content viewport while only changing its edge seat: ${JSON.stringify({ textarea, standaloneTextarea, denseContentViewport, standaloneContentViewport })}.`);
          const expectedTextareaRow = plain.row + denseContentViewport - plain.line;
          assert(Math.abs(textarea.row - expectedTextareaRow) <= 0.1 && textarea.row >= geometry.cases["plain-two"].row && Math.abs(geometry.cases["plain-two"].baseline - plain.baseline) < 0.02, `Expected ${tier}/${tone} dense Textarea row growth to replace one body line with its preserved native content viewport while the natural two-line plain row keeps its first-line baseline: ${JSON.stringify({ textarea, expectedTextareaRow, literalTwoLine: geometry.cases["plain-two"], plain })}.`);
        }
      }
    }

    await page.goto(`${origin}/demo/spec/buckets/08-density.html?bundle=after`, { waitUntil: "networkidle" });
    await page.locator("[data-page-chrome-tier-select]").selectOption("os");
    await page.waitForFunction(() => document.body.dataset.bfTier === "os" && document.body.dataset.densityOsProposal === "active");
    const osProposal = await page.locator("#density-os-track .density-sample").evaluateAll(samples => samples.map(sample => {
      const target = sample.querySelector<HTMLElement>("[data-target]");
      const row = sample.querySelector<HTMLElement>("[data-host-row]");
      return { caption: sample.querySelector(".density-caption")?.textContent ?? "", row: row?.getBoundingClientRect().height ?? 0, box: target?.getBoundingClientRect().height ?? 0, padding: target ? Number.parseFloat(getComputedStyle(target).paddingBlockStart) : -1 };
    }));
    assert(osProposal.length === 7 && osProposal.slice(1).every(item => Math.abs(item.row - osProposal[0].row) < 0.1 && item.padding === 0), `Expected every visible OS generated-source and demo-override Button/Chip/input to fit the same plain row using the existing 0 inset: ${JSON.stringify(osProposal)}.`);
    await page.goto(`${origin}/demo/spec/buckets/08-density.html?bundle=before`, { waitUntil: "networkidle" });
    await page.locator("[data-page-chrome-tier-select]").selectOption("os");
    await page.waitForFunction(() => document.body.dataset.bfTier === "os");
    assert(await page.locator("body[data-density-os-proposal='active']").count() === 0, "Expected the frozen Before comparison never to activate the bucket-only OS proposal.");
  } finally {
    await browser.close();
  }
}

async function verifyDensityPageGrid(origin: string): Promise<void> {
  // Layout edges must meet the grid. DOM text must share the browser's real
  // BF metric-text phase, measured independently at the body grid origin.
  // An exported native CSS baseline is a separate measurement from glyph paint.
  const flowTolerance = 0.2;
  const nativeBaselineTolerance = 0.51;
  const expectedMainCaptions = [
    "Plain-text table row · reference", "Classed inline body · reference parity",
    "Boxed Button · automatic table seat", "Leading-icon Button · text baseline",
    "Disabled Button · state keeps membership", "Icon-only Button · square flow check",
    "Static Chip · automatic table seat", "Clickable Chip · action keeps membership",
    "Dismissible Chip · legal sibling action", "Header cell Chip · native th host",
    "Neutral wrapper · placement preserved", "Wrapped text input · wrapper owns paint",
    "Neutral-wrapped input · boundary seat preserved", "Native Select · single-line entry",
    "Two-line plain table row · multiline reference", "Textarea · two-line viewport diagnostic",
    "Standalone Button · product default", "Standalone Chip · product default",
    "Standalone input · product default"
  ];
  const expectedOsCaptions = [
    "OS plain-text table row · reference", "OS generated Button", "OS generated Chip",
    "OS generated input", "OS 0-inset proposal · Button", "OS 0-inset proposal · Chip",
    "OS 0-inset proposal · wrapped input"
  ];
  const expectedNavigationCaptions = [
    "Tabs Badge · static indicator",
    "SideNavigation Chip · automatic trailing seat",
    "Ordinary Tabs · plain / Badge indicators",
    "Equal Tabs · plain / Badge indicators",
    "SideNavigation link rows · plain / Chip / Badge-in-Chip",
    "SideNavigation text row · automatic trailing seat"
  ];
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.addInitScript("globalThis.__name = value => value;");
    await page.goto(`${origin}/demo/spec/buckets/08-density.html?bundle=after`, { waitUntil: "networkidle" });
    const readDensityLayout = () => page.evaluate(() => {
      const rect = (element: Element) => {
        const box = element.getBoundingClientRect();
        return [box.left, box.top, box.width, box.height];
      };
      return {
        document: [document.body.scrollWidth, document.body.scrollHeight],
        tracks: [...document.querySelectorAll<HTMLElement>(".density-track")].map(track => ({
          box: rect(track),
          client: [track.clientWidth, track.clientHeight],
          scroll: [track.scrollWidth, track.scrollHeight],
          samples: [...track.querySelectorAll<HTMLElement>(".density-sample")].map(sample => ({
            sample: rect(sample),
            row: sample.querySelector("[data-host-row]") ? rect(sample.querySelector("[data-host-row]")!) : null,
            target: sample.querySelector("[data-target]") ? rect(sample.querySelector("[data-target]")!) : null
          }))
        }))
      };
    });
    const settleDensityLayout = () => page.evaluate(() => new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }));
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const tier of ["editorial", "documentation", "app", "os"]) {
        await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await waitForFonts(page);
        await page.waitForFunction(({ tier, width }) => document.body.dataset.bfTier === tier
          && document.body.dataset.densityMeasuredTier === tier
          && document.body.dataset.densityMeasuredWidth === String(width), { tier, width });
        const baselineToggle = page.locator("[data-page-chrome-baseline-toggle]");
        await baselineToggle.setChecked(false, { force: true });
        await page.waitForFunction(() => !document.body.classList.contains("u-baseline-grid"));
        await settleDensityLayout();
        const guidesOffLayout = await readDensityLayout();
        await baselineToggle.setChecked(true, { force: true });
        await page.waitForFunction(() => document.body.classList.contains("u-baseline-grid"));
        await settleDensityLayout();
        const guidesOnLayout = await readDensityLayout();
        assert(JSON.stringify(guidesOnLayout) === JSON.stringify(guidesOffLayout), `Expected ${tier}/${width} baseline guides to paint without changing document, track, scrollbar, or specimen geometry: off=${JSON.stringify(guidesOffLayout)}, on=${JSON.stringify(guidesOnLayout)}.`);
        const proof = await page.evaluate(() => {
          const grid = getComputedStyle(document.body, "::after");
          const unit = Number.parseFloat(grid.backgroundSize.split(" ").at(-1) ?? "");
          const origin = document.body.getBoundingClientRect().top + window.scrollY + Number.parseFloat(grid.top);
          const phase = (y: number) => y - origin - Math.round((y - origin) / unit) * unit;
          const contentPhase = phase((document.querySelector(".pc-content")?.getBoundingClientRect().top ?? document.body.getBoundingClientRect().top) + window.scrollY);
          const oracle = document.createElement("p");
          oracle.className = "bf-body";
          oracle.style.cssText = `position:absolute;inset-block-start:${grid.top};inset-inline-start:0;visibility:hidden`;
          const oracleMarker = document.createElement("span");
          oracleMarker.style.cssText = "display:inline-block;inline-size:0;block-size:0;padding:0;margin:0;border:0;vertical-align:baseline";
          oracle.append("Active", oracleMarker);
          document.body.append(oracle);
          const metricTextPhase = phase(oracleMarker.getBoundingClientRect().top + window.scrollY);
          oracle.remove();
          const readTrack = (id: string) => {
            const track = document.querySelector<HTMLElement>(id);
            if (!track) throw new Error("Missing density page-grid track.");
            const first = track.querySelector<HTMLElement>(".density-sample");
            const reference = first?.querySelector<HTMLElement>("[data-host-row]");
            const marker = first?.querySelector<HTMLElement>(".bucket-measured-text .bucket-baseline-marker");
            if (!first || !reference || !marker) throw new Error("Missing actual table/text grid reference.");
            const refBaseline = marker.getBoundingClientRect().top + window.scrollY;
            const baselineRule = track.querySelector<HTMLElement>(".bucket-guide-mark.is-baseline.is-line");
            const topRule = track.querySelector<HTMLElement>(".bucket-guide-mark.is-top.is-line");
            const samples = [...track.querySelectorAll<HTMLElement>(".density-sample")];
            const identity = samples.map(sample => {
              const target = sample.querySelector<HTMLElement>("[data-target]");
              const box = target?.getBoundingClientRect();
              const style = target ? getComputedStyle(target) : null;
              return { caption: sample.dataset.baseCaption, kind: sample.dataset.kind, visible: !!box && box.width > 0 && box.height > 0 && style?.display !== "none" && style?.visibility !== "hidden" };
            });
            const peers = samples.map(sample => {
              const target = sample.querySelector<HTMLElement>("[data-target]");
              const row = sample.querySelector<HTMLElement>("[data-host-row]");
              const marker = sample.querySelector<HTMLElement>("[data-target] .bucket-measured-text .bucket-baseline-marker");
              const absolute = marker ? marker.getBoundingClientRect().top + window.scrollY : Number.parseFloat(sample.dataset.absoluteBaseline ?? "");
              const sampleBox = sample.getBoundingClientRect();
              const topTarget = sample.dataset.kind === "plain" ? row : target;
              return { kind: sample.dataset.kind, caption: sample.dataset.baseCaption, baseline: absolute, markerTop: marker?.getBoundingClientRect().top ?? null, phase: phase(absolute), metricPhaseError: phase(absolute - metricTextPhase), contentMetricPhaseError: phase(absolute - metricTextPhase - contentPhase), native: target?.matches("input, select, textarea") ?? false, delta: absolute - refBaseline, row: row?.getBoundingClientRect().height ?? null, rowEnd: row?.getBoundingClientRect().bottom ?? null, top: topTarget?.getBoundingClientRect().top ?? null, sampleLeft: sampleBox.left, sampleRight: sampleBox.right, rig: sample.dataset.externalRig, externalBaseline: sample.dataset.externalBaseline, guideBaseline: sample.dataset.guideBaseline, baselineSource: sample.dataset.baselineSource, context: sample.dataset.contextReference, contextDelta: Number.parseFloat(sample.dataset.contextBaselineDelta ?? ""), outerDelta: Number.parseFloat(sample.dataset.outerBaselineDelta ?? ""), gridDelta: Number.parseFloat(sample.dataset.pageGridDelta ?? ""), value: target instanceof HTMLInputElement ? target.value : target?.textContent?.trim() };
            });
            const guideLines = [...track.querySelectorAll<HTMLElement>(".bucket-guide-mark.is-line")].map(mark => {
              const box = mark.getBoundingClientRect();
              return { kind: ["top", "baseline", "end"].find(kind => mark.classList.contains(`is-${kind}`)), context: mark.dataset.comparisonContext, left: box.left, right: box.right, top: box.top, bottom: box.bottom };
            });
            return { identity, guideLines, referenceBaseline: refBaseline, referencePhase: phase(refBaseline), referenceMetricPhaseError: phase(refBaseline - metricTextPhase), contentReferenceMetricPhaseError: phase(refBaseline - metricTextPhase - contentPhase), contentStartPhase: phase(reference.getBoundingClientRect().top + window.scrollY - contentPhase), contentEndPhase: phase(reference.getBoundingClientRect().bottom + window.scrollY - contentPhase), startPhase: phase(reference.getBoundingClientRect().top + window.scrollY), endPhase: phase(reference.getBoundingClientRect().bottom + window.scrollY), referenceHeight: reference.getBoundingClientRect().height, baselinePaintDelta: baselineRule ? baselineRule.getBoundingClientRect().bottom - marker.getBoundingClientRect().top : null, topPaintDelta: topRule ? topRule.getBoundingClientRect().top - reference.getBoundingClientRect().top : null, peers };
          };
          const deferredIdentity = [...document.querySelectorAll<HTMLElement>("#density-deferred-track .density-sample")].map(sample => {
            const target = sample.querySelector<HTMLElement>("[data-target], [data-static-navigation-host]");
            const box = target?.getBoundingClientRect();
            const style = target ? getComputedStyle(target) : null;
            return { caption: sample.dataset.baseCaption, visible: !!box && box.width > 0 && box.height > 0 && style?.display !== "none" && style?.visibility !== "hidden" };
          });
          return {
            unit,
            metricTextPhase,
            contentPhase,
            deferredIdentity,
            ubuntuLoaded: [...document.fonts].some(face => face.family.replaceAll('"', '') === "Ubuntu Sans" && face.status === "loaded"),
            tracks: [readTrack("#density-track"), readTrack("#density-os-track")]
          };
        });
        assert(proof.ubuntuLoaded && proof.unit > 0, `Expected ${tier}/${width} actual Ubuntu Sans and a measurable page grid.`);
        const mainIdentity = proof.tracks[0].identity;
        const osIdentity = proof.tracks[1].identity;
        assert(JSON.stringify(mainIdentity.map(item => item.caption)) === JSON.stringify(expectedMainCaptions) && mainIdentity.length === 19 && mainIdentity.every(item => item.visible), `Expected ${tier}/${width} every supported table and standalone specimen to remain visible in order: ${JSON.stringify(mainIdentity)}.`);
        assert(JSON.stringify(mainIdentity.map(item => item.kind)) === JSON.stringify(["plain", "plain-inline", ...Array(12).fill("member").map((kind, index) => index === 3 ? "icon" : kind), "multiline-reference", "multiline", "standalone", "standalone", "standalone"]), `Expected ${tier}/${width} supported main comparison identities to remain in order: ${JSON.stringify(mainIdentity)}.`);
        assert(JSON.stringify(osIdentity.map(item => item.caption)) === JSON.stringify(expectedOsCaptions) && osIdentity.length === 7 && osIdentity.every(item => item.visible), `Expected ${tier}/${width} every original OS source/proposal specimen to remain visible in order: ${JSON.stringify(osIdentity)}.`);
        assert(JSON.stringify(osIdentity.map(item => item.kind)) === JSON.stringify(["plain", "os-shipping", "os-shipping", "os-shipping", "os-proposal", "os-proposal", "os-proposal"]), `Expected ${tier}/${width} OS source and proposal identities to remain distinct.`);
        assert(JSON.stringify(proof.deferredIdentity.map(item => item.caption)) === JSON.stringify(expectedNavigationCaptions) && proof.deferredIdentity.length === 6 && proof.deferredIdentity.every(item => item.visible), `Expected ${tier}/${width} the original Tab/Nav specimens and supported comparison twins to remain visible in order: ${JSON.stringify(proof.deferredIdentity)}.`);
        const mainGuideContexts = [
          { name: "table-cell", start: 0, end: 13, reference: 0 },
          { name: "multiline-first-line", start: 14, end: 15, reference: 14 },
          { name: "standalone-default", start: 16, end: 18, reference: 0 }
        ];
        const mainTrack = proof.tracks[0];
        assert(mainTrack.guideLines.length === mainGuideContexts.length * 3, `Expected ${tier}/${width} exactly one top, first-line baseline and end guide per named context, with no specimen omitted: ${JSON.stringify(mainTrack.guideLines)}.`);
        for (const context of mainGuideContexts) {
          const rules = mainTrack.guideLines.filter(rule => rule.context === context.name);
          const reference = mainTrack.peers[context.reference];
          const first = mainTrack.peers[context.start];
          const last = mainTrack.peers[context.end];
          const top = rules.find(rule => rule.kind === "top");
          const baseline = rules.find(rule => rule.kind === "baseline");
          const end = rules.find(rule => rule.kind === "end");
          assert(rules.length === 3 && !!top && !!baseline && !!end && Math.abs(top.left - first.sampleLeft) < 0.02 && Math.abs(top.right - last.sampleRight) < 0.02 && Math.abs(baseline.left - first.sampleLeft) < 0.02 && Math.abs(baseline.right - last.sampleRight) < 0.02 && Math.abs(end.left - first.sampleLeft) < 0.02 && Math.abs(end.right - last.sampleRight) < 0.02, `Expected ${tier}/${width} ${context.name} guides to span only their preserved specimens: ${JSON.stringify({ rules, first, last })}.`);
          assert(Math.abs(top.top - reference.top) < 0.02 && reference.markerTop !== null && Math.abs(baseline.bottom - reference.markerTop) < 0.02 && reference.rowEnd !== null && Math.abs(end.top - reference.rowEnd) < 0.02, `Expected ${tier}/${width} ${context.name} guides to use the actual named reference row and text marker: ${JSON.stringify({ rules, reference })}.`);
        }
        const textareaPeer = mainTrack.peers[15];
        assert(textareaPeer.context === "multiline-first-line" && textareaPeer.guideBaseline?.startsWith("unavailable") && textareaPeer.baselineSource?.startsWith("native first-line baseline unavailable") && ((Number.isFinite(Number.parseFloat(textareaPeer.externalBaseline ?? "")) && textareaPeer.rig === "matched native clone box/font") || (textareaPeer.externalBaseline === "unavailable" && textareaPeer.rig === "unmatched native clone")), `Expected ${tier}/${width} Textarea first-line guide to stay unavailable while its separate native CSS baseline diagnostic remains recorded: ${JSON.stringify(textareaPeer)}.`);
        const standaloneInput = mainTrack.peers[18];
        assert(standaloneInput.native && Number.isFinite(Number.parseFloat(standaloneInput.externalBaseline ?? "")) && standaloneInput.rig === "matched native clone box/font", `Expected ${tier}/${width} standalone input to retain its separate native CSS baseline proxy without claiming painted glyph alignment: ${JSON.stringify(standaloneInput)}.`);
        for (const track of proof.tracks) {
          assert(Math.abs(track.startPhase) <= flowTolerance && Math.abs(track.endPhase) <= flowTolerance && Math.abs(track.referenceMetricPhaseError) <= flowTolerance, `Expected ${tier}/${width} absolute document-grid alignment with independent BF metric phase ${proof.metricTextPhase}, without calibrating from the specimen: ${JSON.stringify(track)}.`);
          assert(track.baselinePaintDelta !== null && Math.abs(track.baselinePaintDelta) < 0.02 && track.topPaintDelta !== null && Math.abs(track.topPaintDelta) < 0.02, `Expected ${tier}/${width} guides to paint the same boundary edge as the page grid and use the actual reference row top: ${JSON.stringify(track)}.`);
        }
        if (tier === "documentation" && width === 1280) {
          // Reintroduce the original fixture defect deliberately. An oracle
          // based only on peer equality would still pass this displaced row.
          const brokenHeading = await page.addStyleTag({ content: ".density-row h2 { margin-block-end: var(--bf-space-1); }" });
          try {
            const displaced = await page.locator("#density-track .density-sample[data-kind='plain'] .bucket-baseline-marker").evaluate(marker => marker.getBoundingClientRect().top + window.scrollY);
            assert(Math.abs(displaced - proof.tracks[0].referenceBaseline) > 1, "Expected restoring the former heading margin to reproduce detectable absolute baseline drift.");
          } finally {
            await brokenHeading.evaluate(style => style.remove());
          }
        }
        const main = proof.tracks[0];
        const members = main.peers.filter(peer => ["member", "plain-inline"].includes(peer.kind ?? ""));
        for (const peer of members) assert(Math.abs(peer.metricPhaseError) <= (peer.native ? nativeBaselineTolerance : flowTolerance) && Math.abs(peer.delta) <= (peer.native ? nativeBaselineTolerance : 0.02) && Math.abs((peer.row ?? 0) - main.referenceHeight) < 0.1, `Expected ${tier}/${width} ${peer.caption} to match the plain row and absolute page-grid phase: ${JSON.stringify(peer)}.`);
        const secondary = proof.tracks[1];
        const secondaryMembers = secondary.peers.filter(peer => ["os-shipping", "os-proposal"].includes(peer.kind ?? ""));
        for (const peer of secondaryMembers) assert(Math.abs(peer.metricPhaseError) <= (peer.native ? nativeBaselineTolerance : flowTolerance) && Math.abs(peer.delta) <= (peer.native ? nativeBaselineTolerance : 0.02) && Math.abs((peer.row ?? 0) - secondary.referenceHeight) < 0.1, `Expected ${tier}/${width} every secondary source/override peer to match its plain row and absolute page-grid phase: ${JSON.stringify(peer)}.`);
      }
    }
  } finally {
    await browser.close();
  }
}

async function verifyIndicatorFit(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const expectedFontSize = { editorial: 12, documentation: 12, app: 12, os: 10 } as const;
  const geometryTolerance = 0.1;
  const baselineTolerance = 0.02;
  const browser = await openBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript("globalThis.__name = value => value;");
  const results: unknown[] = [];

  try {
    await page.goto(`${origin}/demo/spec/buckets/08-density.html?bundle=after`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.indicatorMeasuredTier === expectedTier, tier);
      const proof = await page.evaluate(() => {
        const splitCssComponents = (value: string): string[] => {
          const parts: string[] = [];
          let current = "";
          let depth = 0;
          for (const character of value.trim()) {
            if (character === "(") depth += 1;
            else if (character === ")") depth -= 1;
            if (/\s/.test(character) && depth === 0) {
              if (current) {
                parts.push(current);
                current = "";
              }
            } else {
              current += character;
            }
          }
          if (current) parts.push(current);
          return parts;
        };
        const splitCssLayers = (value: string): string[] => {
          const layers: string[] = [];
          let current = "";
          let depth = 0;
          for (const character of value.trim()) {
            if (character === "(") depth += 1;
            else if (character === ")") depth -= 1;
            if (character === "," && depth === 0) {
              layers.push(current.trim());
              current = "";
            } else {
              current += character;
            }
          }
          if (current) layers.push(current.trim());
          return layers;
        };
        const lengthInPixels = (value: string, rootFontSize: number): number => {
          if (value.endsWith("px")) return Number.parseFloat(value);
          if (value.endsWith("rem")) return Number.parseFloat(value) * rootFontSize;
          if (value === "0") return 0;
          return Number.NaN;
        };
        const resolveLengthPercentage = (value: string, basis: number, rootFontSize: number): number => {
          const trimmed = value.trim();
          if (trimmed.endsWith("%")) return basis * Number.parseFloat(trimmed) / 100;
          const directLength = lengthInPixels(trimmed, rootFontSize);
          if (Number.isFinite(directLength)) return directLength;
          const calc = trimmed.match(/^calc\(\s*([-+]?\d*\.?\d+)%\s*([+-])\s*([-+]?\d*\.?\d+)(px|rem)\s*\)$/);
          if (!calc) return Number.NaN;
          const percentage = basis * Number.parseFloat(calc[1]) / 100;
          const length = Number.parseFloat(calc[3]) * (calc[4] === "rem" ? rootFontSize : 1);
          return calc[2] === "+" ? percentage + length : percentage - length;
        };
        const resolvePosition = (value: string, basis: number, imageSize: number, rootFontSize: number): number => {
          if (value === "center") return (basis - imageSize) / 2;
          if (value.endsWith("%")) return (basis - imageSize) * Number.parseFloat(value) / 100;
          return lengthInPixels(value, rootFontSize);
        };
        const resolveLength = (element: HTMLElement, property: string): number => {
          const probe = document.createElement("span");
          probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;inline-size:var(${property});block-size:0;padding:0;border:0`;
          element.append(probe);
          const value = probe.getBoundingClientRect().width;
          probe.remove();
          return value;
        };
        const pairs = [...document.querySelectorAll<HTMLElement>("[data-indicator-pair]")].map(pair => {
          const withBadge = pair.querySelector<HTMLElement>("[data-indicator-variant='with']");
          const withoutBadge = pair.querySelector<HTMLElement>("[data-indicator-variant='without']");
          const badge = withBadge?.querySelector<HTMLElement>("[data-indicator-badge]");
          const chip = withBadge?.querySelector<HTMLElement>("[data-indicator-chip]");
          const plainChip = withoutBadge?.querySelector<HTMLElement>("[data-indicator-chip]");
          const host = withBadge?.querySelector<HTMLElement>("[data-host-row], [data-indicator-host-row]");
          const plainHost = withoutBadge?.querySelector<HTMLElement>("[data-host-row], [data-indicator-host-row]");
          const hostBaseline = withBadge?.querySelector<HTMLElement>("[data-indicator-host-baseline]");
          const badgeBaseline = withBadge?.querySelector<HTMLElement>("[data-indicator-badge-baseline]");
          if (!withBadge || !withoutBadge || !badge || !chip || !plainChip || !host || !plainHost || !hostBaseline || !badgeBaseline) return null;
          const badgeStyle = getComputedStyle(badge);
          const chipStyle = getComputedStyle(chip);
          const badgeBox = badge.getBoundingClientRect();
          const chipBox = chip.getBoundingClientRect();
          const hostTextBox = chip.querySelector<HTMLElement>(".bf-chip-value")?.getBoundingClientRect();
          const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
          const sizeLayers = splitCssLayers(badgeStyle.backgroundSize);
          const positionLayers = splitCssLayers(badgeStyle.backgroundPosition);
          const layerBounds = sizeLayers.map((sizeLayer, index) => {
            const sizeParts = splitCssComponents(sizeLayer);
            const positionParts = splitCssComponents(positionLayers[index] ?? "0% 0%");
            const width = resolveLengthPercentage(sizeParts[0] ?? "", badgeBox.width, rootFontSize);
            const height = resolveLengthPercentage(sizeParts[1] ?? sizeParts[0] ?? "", badgeBox.height, rootFontSize);
            const left = badgeBox.left + resolvePosition(positionParts[0] ?? "0%", badgeBox.width, width, rootFontSize);
            const top = badgeBox.top + resolvePosition(positionParts[1] ?? positionParts[0] ?? "0%", badgeBox.height, height, rootFontSize);
            return { left, right: left + width, top, bottom: top + height, width, height };
          });
          const paintBounds = {
            left: Math.min(...layerBounds.map(layer => layer.left)),
            right: Math.max(...layerBounds.map(layer => layer.right)),
            top: Math.min(...layerBounds.map(layer => layer.top)),
            bottom: Math.max(...layerBounds.map(layer => layer.bottom)),
            width: 0,
            height: 0
          };
          paintBounds.width = paintBounds.right - paintBounds.left;
          paintBounds.height = paintBounds.bottom - paintBounds.top;
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) return null;
          context.font = `${badgeStyle.fontStyle} ${badgeStyle.fontWeight} ${badgeStyle.fontSize} ${badgeStyle.fontFamily}`;
          const text = badge.childNodes[0]?.textContent?.trim() ?? badge.textContent?.trim() ?? "";
          const textMetrics = context.measureText(text);
          const baseline = badgeBaseline.getBoundingClientRect().top;
          const textOrigin = badgeBox.left + ((badgeBox.width - textMetrics.width) / 2);
          const inkBounds = {
            left: textOrigin - textMetrics.actualBoundingBoxLeft,
            right: textOrigin + textMetrics.actualBoundingBoxRight,
            top: baseline - textMetrics.actualBoundingBoxAscent,
            bottom: baseline + textMetrics.actualBoundingBoxDescent
          };
          const chipStroke = resolveLength(chip, "--bf-stroke-width");
          return {
            placement: pair.dataset.indicatorPlacement,
            selector: `[data-indicator-pair][data-indicator-placement='${pair.dataset.indicatorPlacement}'] [data-indicator-badge]`,
            fontSize: Number.parseFloat(badgeStyle.fontSize),
            lineHeight: Number.parseFloat(badgeStyle.lineHeight),
            backgroundImage: badgeStyle.backgroundImage,
            backgroundPosition: badgeStyle.backgroundPosition,
            backgroundRepeat: badgeStyle.backgroundRepeat,
            backgroundSize: badgeStyle.backgroundSize,
            isolation: badgeStyle.isolation,
            ownerZIndex: badgeStyle.zIndex,
            baselineDelta: badgeBaseline.getBoundingClientRect().top - hostBaseline.getBoundingClientRect().top,
            chipHeightDelta: chipBox.height - plainChip.getBoundingClientRect().height,
            hostHeightDelta: host.getBoundingClientRect().height - plainHost.getBoundingClientRect().height,
            bodyLineHeight: resolveLength(chip, "--bf-body-line-height"),
            badgeLineBoxHeight: badgeBox.height,
            badgeBounds: { left: badgeBox.left, right: badgeBox.right, top: badgeBox.top, bottom: badgeBox.bottom, width: badgeBox.width, height: badgeBox.height },
            chipBounds: { left: chipBox.left, right: chipBox.right, top: chipBox.top, bottom: chipBox.bottom, width: chipBox.width, height: chipBox.height },
            hostTextBounds: hostTextBox ? { left: hostTextBox.left, right: hostTextBox.right, top: hostTextBox.top, bottom: hostTextBox.bottom, width: hostTextBox.width, height: hostTextBox.height } : null,
            inkBounds,
            layerBounds,
            paintBounds,
            effectivePaintInsets: {
              blockStart: paintBounds.top - badgeBox.top,
              blockEnd: badgeBox.bottom - paintBounds.bottom,
              inlineStart: paintBounds.left - badgeBox.left,
              inlineEnd: badgeBox.right - paintBounds.right
            },
            chipStroke,
            paintClearance: {
              blockStart: paintBounds.top - (chipBox.top + chipStroke),
              blockEnd: chipBox.bottom - chipStroke - paintBounds.bottom,
              inlineStart: paintBounds.left - (chipBox.left + chipStroke),
              inlineEnd: chipBox.right - chipStroke - paintBounds.right
            },
            inkClearance: {
              blockStart: inkBounds.top - paintBounds.top,
              blockEnd: paintBounds.bottom - inkBounds.bottom,
              inlineStart: inkBounds.left - paintBounds.left,
              inlineEnd: paintBounds.right - inkBounds.right
            },
            text,
            unclipped: badge.scrollWidth <= badge.clientWidth + 1 && badge.scrollHeight <= badge.clientHeight + 1
          };
        });
        const invariants = [...document.querySelectorAll<HTMLElement>("[data-indicator-invariant]")].map(indicator => {
          const context = indicator.closest<HTMLElement>("[data-indicator-context]");
          const style = getComputedStyle(indicator);
          const indicatorBaseline = indicator.querySelector<HTMLElement>("[data-indicator-status-baseline]");
          const hostRow = indicator.closest<HTMLElement>("[data-status-host-row], [data-host-row]");
          const hostBaseline = hostRow?.querySelector<HTMLElement>("[data-indicator-status-host-baseline]");
          const hostText = hostRow?.querySelector<HTMLElement>("[data-indicator-status-host-text]");
          const indicatorBox = indicator.getBoundingClientRect();
          const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
          const sizeParts = splitCssComponents(style.backgroundSize.split(",")[0] ?? "");
          const positionParts = splitCssComponents(style.backgroundPosition.split(",")[0] ?? "");
          const paintWidth = resolveLengthPercentage(sizeParts[0] ?? "", indicatorBox.width, rootFontSize);
          const paintHeight = resolveLengthPercentage(sizeParts[1] ?? sizeParts[0] ?? "", indicatorBox.height, rootFontSize);
          const paintLeft = indicatorBox.left + resolvePosition(positionParts[0] ?? "0%", indicatorBox.width, paintWidth, rootFontSize);
          const paintTop = indicatorBox.top + resolvePosition(positionParts[1] ?? positionParts[0] ?? "0%", indicatorBox.height, paintHeight, rootFontSize);
          const paintBounds = { left: paintLeft, right: paintLeft + paintWidth, top: paintTop, bottom: paintTop + paintHeight, width: paintWidth, height: paintHeight };
          const canvas = document.createElement("canvas");
          const canvasContext = canvas.getContext("2d");
          let inkBounds = null;
          if (canvasContext && indicatorBaseline) {
            canvasContext.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            const text = indicator.childNodes[0]?.textContent?.trim() ?? indicator.textContent?.trim() ?? "";
            const metrics = canvasContext.measureText(text);
            const baseline = indicatorBaseline.getBoundingClientRect().top;
            const origin = indicatorBox.left + ((indicatorBox.width - metrics.width) / 2);
            inkBounds = { left: origin - metrics.actualBoundingBoxLeft, right: origin + metrics.actualBoundingBoxRight, top: baseline - metrics.actualBoundingBoxAscent, bottom: baseline + metrics.actualBoundingBoxDescent };
          }
          const hostLineBox = hostText?.getBoundingClientRect();
          return {
            kind: indicator.dataset.indicatorInvariant,
            context: context?.dataset.indicatorContext,
            fontSize: Number.parseFloat(style.fontSize),
            lineHeight: Number.parseFloat(style.lineHeight),
            height: indicatorBox.height,
            baselineDelta: indicatorBaseline && hostBaseline
              ? indicatorBaseline.getBoundingClientRect().top - hostBaseline.getBoundingClientRect().top
              : null,
            backgroundImage: style.backgroundImage,
            paintBounds,
            inkBounds,
            hostLineBounds: hostLineBox ? { left: hostLineBox.left, right: hostLineBox.right, top: hostLineBox.top, bottom: hostLineBox.bottom, width: hostLineBox.width, height: hostLineBox.height } : null,
            unclipped: indicator.scrollWidth <= indicator.clientWidth + 1 && indicator.scrollHeight <= indicator.clientHeight + 1
          };
        });
        const statusHosts = [...document.querySelectorAll<HTMLElement>("[data-indicator-context='default'], [data-indicator-context='dense']")].map(context => ({
          context: context.dataset.indicatorContext,
          heights: [...context.querySelectorAll<HTMLElement>("[data-host-row], [data-status-host-row]")].map(host => host.getBoundingClientRect().height)
        }));
        return { pairs, invariants, statusHosts };
      });

      assert(proof.pairs.length === 2 && proof.pairs.every(pair => pair !== null), `Expected ${tier} to expose exactly two legal Badge-in-Chip placement pairs; got ${JSON.stringify(proof.pairs)}.`);
      const pairs = proof.pairs.filter((pair): pair is NonNullable<typeof pair> => pair !== null);
      assert(new Set(pairs.map(pair => pair.placement)).size === 2 && pairs.some(pair => pair.placement === "table") && pairs.some(pair => pair.placement === "side-navigation"), `Expected ${tier} table and SideNavigation placements once each, with no Chip-in-tab pair; got ${JSON.stringify(pairs)}.`);
      for (const pair of pairs) {
        assert(Math.abs(pair.fontSize - expectedFontSize[tier]) <= geometryTolerance && Math.abs(pair.lineHeight - 16) <= geometryTolerance, `Expected ${tier}/${pair.placement} approved indicator type ${expectedFontSize[tier]}px/16px; got ${JSON.stringify(pair)}.`);
        assert(Math.abs(pair.baselineDelta) <= baselineTolerance, `Expected ${tier}/${pair.placement} Badge text to share the Chip label baseline; got ${JSON.stringify(pair)}.`);
        assert(Math.abs(pair.chipHeightDelta) <= geometryTolerance && Math.abs(pair.hostHeightDelta) <= geometryTolerance, `Expected ${tier}/${pair.placement} Badge not to grow its Chip or placement row; got ${JSON.stringify(pair)}.`);
        assert(pair.hostTextBounds && pair.paintBounds.height <= pair.hostTextBounds.height + geometryTolerance && pair.paintBounds.top >= pair.hostTextBounds.top - geometryTolerance && pair.paintBounds.bottom <= pair.hostTextBounds.bottom + geometryTolerance && pair.inkBounds.top >= pair.hostTextBounds.top - geometryTolerance && pair.inkBounds.bottom <= pair.hostTextBounds.bottom + geometryTolerance && pair.unclipped, `Expected ${tier}/${pair.placement} Badge paint and glyph ink to fit spatially inside the actual Chip label line while its approved 16px CSS line box remains layout-neutral; got ${JSON.stringify(pair)}.`);
        assert(pair.backgroundImage.split("gradient(").length - 1 === 3 && pair.backgroundRepeat.split(",").every(value => value.trim() === "no-repeat") && pair.isolation === "auto" && pair.ownerZIndex === "auto" && Number.isFinite(pair.paintBounds.width) && Number.isFinite(pair.paintBounds.height), `Expected ${tier}/${pair.placement} Badge fill to expose three measurable owner-background layers without a stacking context; got ${JSON.stringify(pair)}.`);
        assert(Math.abs(pair.paintBounds.height - pair.fontSize) <= geometryTolerance && Math.abs(pair.effectivePaintInsets.blockStart - pair.effectivePaintInsets.blockEnd) <= geometryTolerance, `Expected ${tier}/${pair.placement} computed background layers to centre one approved indicator em inside its line; got ${JSON.stringify(pair)}.`);
        assert(pair.paintBounds.width >= pair.paintBounds.height && pair.layerBounds.length === 3 && Math.abs(pair.layerBounds[0].width - pair.paintBounds.height) <= geometryTolerance && Math.abs(pair.layerBounds[0].height - pair.paintBounds.height) <= geometryTolerance && Math.abs(pair.layerBounds[1].width - pair.paintBounds.height) <= geometryTolerance, `Expected ${tier}/${pair.placement} one-digit Badge fill to retain two circular end caps and a central rectangle; got ${JSON.stringify(pair)}.`);
        assert(Object.values(pair.paintClearance).every(value => value > geometryTolerance), `Expected ${tier}/${pair.placement} strictly positive effective painted clearance on all four Chip edges; got ${JSON.stringify(pair)}.`);
        assert(Object.values(pair.inkClearance).every(value => value > geometryTolerance), `Expected ${tier}/${pair.placement} measured glyph ink to remain inside the effective Badge fill; got ${JSON.stringify(pair)}.`);
      }

      const badgeInvariants = proof.invariants.filter(item => item.kind === "badge");
      const statusInvariants = proof.invariants.filter(item => item.kind === "status");
      assert(badgeInvariants.length >= 1 && statusInvariants.length === 3, `Expected ${tier} standalone Badge plus standalone/default/dense StatusLabel invariance samples; got ${JSON.stringify(proof.invariants)}.`);
      for (const indicator of [...badgeInvariants, ...statusInvariants]) {
        assert(Math.abs(indicator.fontSize - expectedFontSize[tier]) <= geometryTolerance && Math.abs(indicator.lineHeight - 16) <= geometryTolerance && indicator.height <= 16 + geometryTolerance, `Expected ${tier}/${indicator.kind}/${indicator.context} invariant approved type and line fit; got ${JSON.stringify(indicator)}.`);
        if (indicator.baselineDelta !== null) assert(Math.abs(indicator.baselineDelta) <= baselineTolerance, `Expected ${tier}/${indicator.context} StatusLabel text to share its host baseline; got ${JSON.stringify(indicator)}.`);
      }
      for (const status of statusInvariants.filter(indicator => indicator.hostLineBounds && indicator.inkBounds)) {
        assert(status.backgroundImage !== "none" && status.paintBounds.height <= status.hostLineBounds!.height + geometryTolerance && status.paintBounds.top >= status.hostLineBounds!.top - geometryTolerance && status.paintBounds.bottom <= status.hostLineBounds!.bottom + geometryTolerance, `Expected ${tier}/${status.context} StatusLabel paint to remain inside the host body line; got ${JSON.stringify(status)}.`);
        assert(status.inkBounds!.left >= status.paintBounds.left - geometryTolerance && status.inkBounds!.right <= status.paintBounds.right + geometryTolerance && status.inkBounds!.top >= status.paintBounds.top - geometryTolerance && status.inkBounds!.bottom <= status.paintBounds.bottom + geometryTolerance && status.inkBounds!.top >= status.hostLineBounds!.top - geometryTolerance && status.inkBounds!.bottom <= status.hostLineBounds!.bottom + geometryTolerance && status.unclipped, `Expected ${tier}/${status.context} StatusLabel glyph ink to remain inside both its paint and host body line; got ${JSON.stringify(status)}.`);
      }
      for (const host of proof.statusHosts) {
        assert(host.heights.length === 2 && Math.abs(host.heights[0] - host.heights[1]) <= geometryTolerance, `Expected ${tier}/${host.context} StatusLabel not to grow its placement row; got ${JSON.stringify(host)}.`);
      }
      results.push({ tier, pairs, invariants: proof.invariants, statusHosts: proof.statusHosts });
    }

    const mutationStyle = await page.addStyleTag({ content: "[data-indicator-badge] { background-size: 100% 100%, 100% 100%, 100% 100% !important; }" });
    const sensitivityBase = await page.evaluate(() => {
      const badge = document.querySelector<HTMLElement>("[data-indicator-badge]");
      const chip = badge?.closest<HTMLElement>("[data-indicator-chip]");
      if (!badge || !chip) return null;
      const badgeBox = badge.getBoundingClientRect();
      const chipBox = chip.getBoundingClientRect();
      const probe = document.createElement("span");
      probe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-stroke-width);block-size:0";
      chip.append(probe);
      const stroke = probe.getBoundingClientRect().width;
      probe.remove();
      return { badgeBox: { left: badgeBox.left, right: badgeBox.right, top: badgeBox.top, bottom: badgeBox.bottom }, backgroundSize: getComputedStyle(badge).backgroundSize, chipBox: { left: chipBox.left, right: chipBox.right, top: chipBox.top, bottom: chipBox.bottom }, stroke };
    });
    assert(sensitivityBase, "Expected the test-only painter mutation fixture.");
    const sensitivity = {
      backgroundSize: sensitivityBase.backgroundSize,
      clearance: {
        blockStart: sensitivityBase.badgeBox.top - (sensitivityBase.chipBox.top + sensitivityBase.stroke),
        blockEnd: sensitivityBase.chipBox.bottom - sensitivityBase.stroke - sensitivityBase.badgeBox.bottom,
        inlineStart: sensitivityBase.badgeBox.left - (sensitivityBase.chipBox.left + sensitivityBase.stroke),
        inlineEnd: sensitivityBase.chipBox.right - sensitivityBase.stroke - sensitivityBase.badgeBox.right
      }
    };
    assert(sensitivity.backgroundSize.split(",").every(value => value.trim() === "100% 100%") && Object.values(sensitivity.clearance).some(value => value <= geometryTolerance), `Expected a test-only full-box owner-background mutation to invalidate the positive-clearance proof; got ${JSON.stringify(sensitivity)}.`);
    await mutationStyle.evaluate(element => element.remove());

    const statusMutationStyle = await page.addStyleTag({ content: "[data-indicator-invariant='status'] { background-size: 100% 100% !important; }" });
    const statusSensitivity = await page.locator("[data-indicator-context='default'] [data-indicator-invariant='status']").evaluate(indicator => {
      const element = indicator as HTMLElement;
      const hostText = element.closest<HTMLElement>("[data-status-host-row]")?.querySelector<HTMLElement>("[data-indicator-status-host-text]");
      if (!hostText) return null;
      const paint = element.getBoundingClientRect();
      const host = hostText.getBoundingClientRect();
      return { backgroundSize: getComputedStyle(element).backgroundSize, host: { top: host.top, bottom: host.bottom }, paint: { top: paint.top, bottom: paint.bottom } };
    });
    assert(statusSensitivity && statusSensitivity.backgroundSize === "100% 100%" && (statusSensitivity.paint.top < statusSensitivity.host.top - geometryTolerance || statusSensitivity.paint.bottom > statusSensitivity.host.bottom + geometryTolerance), `Expected a test-only full-line StatusLabel painter mutation to invalidate the host-line spatial proof; got ${JSON.stringify(statusSensitivity)}.`);
    await statusMutationStyle.evaluate(element => element.remove());

    await page.emulateMedia({ forcedColors: "active" });
    const forcedColors = await page.locator("[data-indicator-badge]").first().evaluate(element => {
      const style = getComputedStyle(element);
      return {
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        color: style.color,
        height: element.getBoundingClientRect().height,
        overflow: style.overflow
      };
    });
    assert(forcedColors.backgroundImage.split(",").every(value => value.trim() === "none") && forcedColors.color !== "rgba(0, 0, 0, 0)" && forcedColors.height <= 16 + geometryTolerance && forcedColors.overflow !== "hidden", `Expected forced-colors to suppress decorative fill while retaining visible, unclipped indicator text; got ${JSON.stringify(forcedColors)}.`);
    await page.emulateMedia({ forcedColors: "none" });

    let scaledPairCount = 0;
    let scaledStatusCount = 0;
    let minimumScaledPaintClearance = Number.POSITIVE_INFINITY;
    for (const deviceScaleFactor of [1, 1.5]) {
      const scalePage = await browser.newPage({ deviceScaleFactor, viewport: { width: 1920, height: 1400 } });
      await scalePage.addInitScript("globalThis.__name = value => value;");
      try {
        await scalePage.goto(`${origin}/demo/spec/buckets/08-density.html?bundle=after`, { waitUntil: "networkidle" });
        await waitForFonts(scalePage);
        for (const rootFontSize of [14, 16, 20]) {
          await scalePage.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, rootFontSize);
          for (const tier of tiers) {
            await scalePage.locator("[data-page-chrome-tier-select]").selectOption(tier);
            await scalePage.waitForFunction(expectedTier => document.body.dataset.indicatorMeasuredTier === expectedTier, tier);
            const scaleProof = await scalePage.evaluate(() => {
              const rect = (element: Element) => {
                const value = element.getBoundingClientRect();
                return { left: value.left, right: value.right, top: value.top, bottom: value.bottom, width: value.width, height: value.height };
              };
              const ink = (element: HTMLElement, baselineMarker: HTMLElement) => {
                const style = getComputedStyle(element);
                const canvas = document.createElement("canvas");
                const context = canvas.getContext("2d")!;
                context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                const text = element.childNodes[0]?.textContent?.trim() ?? element.textContent?.trim() ?? "";
                const metrics = context.measureText(text);
                const bounds = rect(element);
                const origin = bounds.left + ((bounds.width - metrics.width) / 2);
                const baseline = baselineMarker.getBoundingClientRect().top;
                return { left: origin - metrics.actualBoundingBoxLeft, right: origin + metrics.actualBoundingBoxRight, top: baseline - metrics.actualBoundingBoxAscent, bottom: baseline + metrics.actualBoundingBoxDescent };
              };
              const strokeWidth = (chip: HTMLElement) => {
                const probe = document.createElement("span");
                probe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-stroke-width);block-size:0";
                chip.append(probe);
                const value = probe.getBoundingClientRect().width;
                probe.remove();
                return value;
              };
              const pairs = [...document.querySelectorAll<HTMLElement>("[data-indicator-pair]")].map(pair => {
                const withBadge = pair.querySelector<HTMLElement>("[data-indicator-variant='with']")!;
                const withoutBadge = pair.querySelector<HTMLElement>("[data-indicator-variant='without']")!;
                const badge = withBadge.querySelector<HTMLElement>("[data-indicator-badge]")!;
                const chip = withBadge.querySelector<HTMLElement>("[data-indicator-chip]")!;
                const plainChip = withoutBadge.querySelector<HTMLElement>("[data-indicator-chip]")!;
                const host = withBadge.querySelector<HTMLElement>("[data-host-row], [data-indicator-host-row]")!;
                const plainHost = withoutBadge.querySelector<HTMLElement>("[data-host-row], [data-indicator-host-row]")!;
                const badgeBaseline = withBadge.querySelector<HTMLElement>("[data-indicator-badge-baseline]")!;
                const hostBaseline = withBadge.querySelector<HTMLElement>("[data-indicator-host-baseline]")!;
                const hostText = chip.querySelector<HTMLElement>(".bf-chip-value")!;
                const badgeBox = rect(badge);
                const chipBox = rect(chip);
                const hostTextBox = rect(hostText);
                const style = getComputedStyle(badge);
                const paintHeight = Number.parseFloat(style.backgroundSize.split(",")[0]!.trim().split(/\s+/)[1]!);
                const paint = { left: badgeBox.left, right: badgeBox.right, top: badgeBox.top + ((badgeBox.height - paintHeight) / 2), bottom: badgeBox.bottom - ((badgeBox.height - paintHeight) / 2) };
                const glyph = ink(badge, badgeBaseline);
                const stroke = strokeWidth(chip);
                return {
                  placement: pair.dataset.indicatorPlacement,
                  fontSize: Number.parseFloat(style.fontSize), lineHeight: Number.parseFloat(style.lineHeight),
                  baselineDelta: badgeBaseline.getBoundingClientRect().top - hostBaseline.getBoundingClientRect().top,
                  chipHeightDelta: chipBox.height - rect(plainChip).height,
                  hostHeightDelta: rect(host).height - rect(plainHost).height,
                  paintClearance: [paint.top - chipBox.top - stroke, chipBox.bottom - stroke - paint.bottom, paint.left - chipBox.left - stroke, chipBox.right - stroke - paint.right],
                  paintInsideHostLine: paint.top >= hostTextBox.top && paint.bottom <= hostTextBox.bottom,
                  inkInsidePaintAndHostLine: glyph.left >= paint.left && glyph.right <= paint.right && glyph.top >= paint.top && glyph.bottom <= paint.bottom && glyph.top >= hostTextBox.top && glyph.bottom <= hostTextBox.bottom
                };
              });
              const statuses = [...document.querySelectorAll<HTMLElement>("[data-indicator-context='default'] [data-indicator-invariant='status'], [data-indicator-context='dense'] [data-indicator-invariant='status']")].map(status => {
                const row = status.closest<HTMLElement>("[data-status-host-row], [data-host-row]")!;
                const hostText = row.querySelector<HTMLElement>("[data-indicator-status-host-text]")!;
                const baseline = status.querySelector<HTMLElement>("[data-indicator-status-baseline]")!;
                const hostBaseline = row.querySelector<HTMLElement>("[data-indicator-status-host-baseline]")!;
                const statusBox = rect(status);
                const hostLine = rect(hostText);
                const style = getComputedStyle(status);
                const paintHeight = Number.parseFloat(style.backgroundSize.trim().split(/\s+/)[1]!);
                const paint = { left: statusBox.left, right: statusBox.right, top: statusBox.top + ((statusBox.height - paintHeight) / 2), bottom: statusBox.bottom - ((statusBox.height - paintHeight) / 2) };
                const glyph = ink(status, baseline);
                return {
                  context: status.closest<HTMLElement>("[data-indicator-context]")?.dataset.indicatorContext,
                  fontSize: Number.parseFloat(style.fontSize), lineHeight: Number.parseFloat(style.lineHeight),
                  baselineDelta: baseline.getBoundingClientRect().top - hostBaseline.getBoundingClientRect().top,
                  paintInsideHostLine: paint.top >= hostLine.top && paint.bottom <= hostLine.bottom,
                  inkInsidePaintAndHostLine: glyph.left >= paint.left && glyph.right <= paint.right && glyph.top >= paint.top && glyph.bottom <= paint.bottom && glyph.top >= hostLine.top && glyph.bottom <= hostLine.bottom
                };
              });
              const statusHostDeltas = [...document.querySelectorAll<HTMLElement>("[data-indicator-context='default'], [data-indicator-context='dense']")].map(context => {
                const heights = [...context.querySelectorAll<HTMLElement>("[data-host-row], [data-status-host-row]")].map(host => rect(host).height);
                return heights[0]! - heights[1]!;
              });
              return { pairs, statuses, statusHostDeltas };
            });
            const expectedSize = expectedFontSize[tier] * rootFontSize / 16;
            const expectedLine = rootFontSize;
            for (const pair of scaleProof.pairs) {
              assert(Math.abs(pair.fontSize - expectedSize) <= geometryTolerance && Math.abs(pair.lineHeight - expectedLine) <= geometryTolerance && Math.abs(pair.baselineDelta) <= baselineTolerance && Math.abs(pair.chipHeightDelta) <= geometryTolerance && Math.abs(pair.hostHeightDelta) <= geometryTolerance, `Expected ${tier}/${pair.placement} to retain approved type, baseline and no-growth at root ${rootFontSize}px/DPR ${deviceScaleFactor}; got ${JSON.stringify(pair)}.`);
              assert(pair.paintClearance.every(value => value > 0.05) && pair.paintInsideHostLine && pair.inkInsidePaintAndHostLine, `Expected ${tier}/${pair.placement} actual paint and ink fit at root ${rootFontSize}px/DPR ${deviceScaleFactor}; got ${JSON.stringify(pair)}.`);
              scaledPairCount += 1;
              minimumScaledPaintClearance = Math.min(minimumScaledPaintClearance, ...pair.paintClearance);
            }
            for (const status of scaleProof.statuses) {
              assert(Math.abs(status.fontSize - expectedSize) <= geometryTolerance && Math.abs(status.lineHeight - expectedLine) <= geometryTolerance && Math.abs(status.baselineDelta) <= baselineTolerance && status.paintInsideHostLine && status.inkInsidePaintAndHostLine, `Expected ${tier}/${status.context} StatusLabel fit at root ${rootFontSize}px/DPR ${deviceScaleFactor}; got ${JSON.stringify(status)}.`);
              scaledStatusCount += 1;
            }
            assert(scaleProof.statusHostDeltas.every(delta => Math.abs(delta) <= geometryTolerance), `Expected ${tier} StatusLabel host no-growth at root ${rootFontSize}px/DPR ${deviceScaleFactor}; got ${JSON.stringify(scaleProof.statusHostDeltas)}.`);
          }
        }
      } finally {
        await scalePage.close();
      }
    }

    const primaryPairs = results.reduce((count, result) => count + result.pairs.length, 0);
    console.log(`Indicator fit measurements passed: ${primaryPairs} primary pairs, ${scaledPairCount} scaled pairs, ${scaledStatusCount} scaled StatusLabel placements; minimum scaled Badge paint clearance ${minimumScaledPaintClearance.toFixed(3)}px; painter mutations and forced-colors checks passed.`);
  } finally {
    await browser.close();
  }
}
async function verifyBlockDerivedInlineGeometry(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const tones = ["light", "dark"] as const;
  const browser = await openBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  /* One authored 1px border can rasterise to 2/3 CSS px at a 1.5 device
     scale. Two block borders therefore need up to 0.67px of shape allowance;
     1.05 covers one authored border without masking a whole-pixel defect. */
  const shapeTolerance = 1.05;

  const setSurface = async (tier: typeof tiers[number], tone: typeof tones[number]): Promise<void> => {
    const toneToggle = page.locator("[data-page-chrome-tone-toggle]");
    const wantsDark = tone === "dark";
    if (await toneToggle.isChecked() !== wantsDark) {
      await toneToggle.setChecked(wantsDark, { force: true });
    }
    await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
    await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
  };

  const readBoxes = async (selector: string) => page.locator(selector).evaluateAll(elements => elements.map(element => {
    const target = element as HTMLElement;
    const rect = target.getBoundingClientRect();
    const style = getComputedStyle(target);
    const range = document.createRange();
    range.selectNodeContents(target);
    const contentRect = range.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      clientWidth: target.clientWidth,
      scrollWidth: target.scrollWidth,
      minInlineSize: style.minInlineSize,
      paddingInlineStart: Number.parseFloat(style.paddingInlineStart),
      paddingInlineEnd: Number.parseFloat(style.paddingInlineEnd),
      // Self-painted indicators (Badge) paint a band inside their line box.
      paintBlock: style.backgroundImage.includes("radial-gradient") ? Number.parseFloat(style.backgroundSize.split(",")[0].trim().split(" ")[1]) : null,
      contentCenterDelta: contentRect.width > 0
        ? (contentRect.left + (contentRect.width / 2)) - (rect.left + (rect.width / 2))
        : null
    };
  }));

  const assertSquare = (box: Awaited<ReturnType<typeof readBoxes>>[number], label: string): void => {
    assert(Math.abs(box.width - box.height) <= shapeTolerance, `Expected ${label} to match painted inline and block extents within one rasterised border; got ${JSON.stringify(box)}.`);
  };

  const assertNoClip = (box: Awaited<ReturnType<typeof readBoxes>>[number], label: string): void => {
    assert(box.scrollWidth <= box.clientWidth + 1, `Expected ${label} not to clip its content; got ${JSON.stringify(box)}.`);
  };

  const assertCentered = (box: Awaited<ReturnType<typeof readBoxes>>[number], label: string): void => {
    assert(box.contentCenterDelta !== null && Math.abs(box.contentCenterDelta) <= 0.51, `Expected ${label} content to be horizontally centred inside its painted square; got ${JSON.stringify(box)}.`);
  };

  const assertTargetSizeOrSpacing = async (selector: string, label: string): Promise<void> => {
    const targets = await page.locator(selector).evaluateAll(elements => {
      type TargetGeometry = {
        element: HTMLElement;
        rect: DOMRect;
        centreX: number;
        centreY: number;
        containsMinimumSquare: boolean;
      };
      const pointerTargetSelector = "a[href], button, input, select, textarea, summary, [role='button'], [role='link'], [role='checkbox'], [role='radio'], [role='switch'], [role='tab'], [role='menuitem'], [role='menuitemcheckbox'], [role='menuitemradio'], [role='option'], [role='slider'], [role='spinbutton'], [role='textbox'], [role='combobox']";
      const allTargets = [...document.querySelectorAll<HTMLElement>(pointerTargetSelector)]
        .filter(target => {
          const rect = target.getBoundingClientRect();
          const style = getComputedStyle(target);
          return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
        })
        .map((target): TargetGeometry => {
          const rect = target.getBoundingClientRect();
          const style = getComputedStyle(target);
          const radii = [
            style.borderTopLeftRadius,
            style.borderTopRightRadius,
            style.borderBottomRightRadius,
            style.borderBottomLeftRadius
          ].map(value => {
            const parts = value.split(/\s+/).map(part => Number.parseFloat(part));
            return [parts[0] || 0, parts[1] || parts[0] || 0] as [number, number];
          });
          const scale = Math.min(
            1,
            ...[
              rect.width / Math.max(radii[0][0] + radii[1][0], 1),
              rect.width / Math.max(radii[3][0] + radii[2][0], 1),
              rect.height / Math.max(radii[0][1] + radii[3][1], 1),
              rect.height / Math.max(radii[1][1] + radii[2][1], 1)
            ]
          );
          const insetX = (rect.width - 24) / 2;
          const insetY = (rect.height - 24) / 2;
          const containsSquare = rect.width >= 24 && rect.height >= 24 && radii.every(([rawX, rawY]) => {
            const radiusX = rawX * scale;
            const radiusY = rawY * scale;
            if (radiusX === 0 || radiusY === 0 || insetX >= radiusX || insetY >= radiusY) return true;
            const x = (insetX - radiusX) / radiusX;
            const y = (insetY - radiusY) / radiusY;
            return (x * x) + (y * y) <= 1.0001;
          });
          return {
            element: target,
            rect,
            centreX: rect.left + (rect.width / 2),
            centreY: rect.top + (rect.height / 2),
            containsMinimumSquare: containsSquare
          };
        });
      return elements.map(element => {
        const ownTarget = allTargets.find(target => target.element === element);
        if (!ownTarget) throw new Error("Expected reviewed target to be present in the page target inventory.");
        const { rect, centreX, centreY, containsMinimumSquare } = ownTarget;
        const clearances = allTargets
          .filter(other => other.element !== element)
          .map(other => {
            if (!other.containsMinimumSquare) {
              return Math.hypot(other.centreX - centreX, other.centreY - centreY) - 24;
            }
            const nearestX = Math.max(other.rect.left, Math.min(centreX, other.rect.right));
            const nearestY = Math.max(other.rect.top, Math.min(centreY, other.rect.bottom));
            return Math.hypot(nearestX - centreX, nearestY - centreY) - 12;
          });
        const minimumClearance = clearances.length > 0 ? Math.min(...clearances) : Number.POSITIVE_INFINITY;
        return {
          width: rect.width,
          height: rect.height,
          containsMinimumSquare,
          minimumSpacingClearance: minimumClearance,
          passesSpacing: minimumClearance >= -0.01
        };
      });
    });
    for (const target of targets) {
      assert(target.containsMinimumSquare || target.passesSpacing, `Expected ${label} to contain an axis-aligned 24px square or pass the WCAG 2.5.8 pairwise spacing-circle test; got ${JSON.stringify(target)}.`);
    }
  };

  const assertExtendedPointerTarget = async (selector: string, label: string, ensureViewport = true): Promise<void> => {
    const matched = page.locator(selector);
    const targets: Array<{
      paintWidth: number;
      paintHeight: number;
      extensionWidth: number;
      extensionHeight: number;
      extensionPosition: string;
      extensionPointerEvents: string;
      hitEdges: boolean[];
      interiorMisses: number;
      interiorSamples: number;
      matchIndex: number;
      rect: { top: number; right: number; bottom: number; left: number };
      viewport: { width: number; height: number };
      firstMiss: { x: number; y: number; tag: string | null; className: string | null } | null;
    }> = [];
    for (let index = 0; index < await matched.count(); index += 1) {
      const locator = matched.nth(index);
      if (ensureViewport) {
        await locator.evaluate(element => element.scrollIntoView({ block: "center", inline: "center" }));
      }
      targets.push(await locator.evaluate((element, matchIndex) => {
      const target = element as HTMLElement;
      const rect = target.getBoundingClientRect();
      const extension = getComputedStyle(target, "::after");
      const extensionWidth = Number.parseFloat(extension.width);
      const extensionHeight = Number.parseFloat(extension.height);
      const inset = 0.25;
      const left = rect.left + (rect.width / 2) - (extensionWidth / 2) + inset;
      const right = rect.left + (rect.width / 2) + (extensionWidth / 2) - inset;
      const top = rect.top + (rect.height / 2) - (extensionHeight / 2) + inset;
      const bottom = rect.top + (rect.height / 2) + (extensionHeight / 2) - inset;
      const centreX = rect.left + (rect.width / 2);
      const centreY = rect.top + (rect.height / 2);
      const points = [
        [left, centreY],
        [right, centreY],
        [centreX, top],
        [centreX, bottom],
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom]
      ];
      let firstMiss: { x: number; y: number; tag: string | null; className: string | null } | null = null;
      const hitEdges = points.map(([x, y]) => {
        const hit = document.elementFromPoint(x, y);
        const matches = hit === target || (hit instanceof Node && target.contains(hit));
        if (!matches && !firstMiss) {
          firstMiss = { x, y, tag: hit?.tagName ?? null, className: hit instanceof HTMLElement ? hit.className : null };
        }
        return matches;
      });
      let interiorSamples = 0;
      let interiorMisses = 0;
      for (let y = top; y <= bottom; y += 1) {
        for (let x = left; x <= right; x += 1) {
          const hit = document.elementFromPoint(x, y);
          interiorSamples += 1;
          if (!(hit === target || (hit instanceof Node && target.contains(hit)))) {
            interiorMisses += 1;
            if (!firstMiss) {
              firstMiss = { x, y, tag: hit?.tagName ?? null, className: hit instanceof HTMLElement ? hit.className : null };
            }
          }
        }
      }
      return {
        paintWidth: rect.width,
        paintHeight: rect.height,
        extensionWidth,
        extensionHeight,
        extensionPosition: extension.position,
        extensionPointerEvents: extension.pointerEvents,
        hitEdges,
        interiorMisses,
        interiorSamples,
        matchIndex,
        rect: { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        firstMiss
      };
      }, index));
    }

    for (const target of targets) {
      assert(
        target.extensionWidth >= 24 && target.extensionHeight >= 24 &&
        target.extensionPosition === "absolute" && target.extensionPointerEvents === "auto" &&
        target.hitEdges.every(Boolean) && target.interiorSamples > 0 && target.interiorMisses === 0,
        `Expected ${label} to expose a directly hittable 24 CSS-pixel square without changing its paint; got ${JSON.stringify(target)}.`
      );
    }
  };

  try {
    await page.goto(`${origin}/demo/components/chip.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const chips = await readBoxes("[data-block-derived-chip]:not(.is-nested)");
        assert(chips.length === 6, `Expected six chip shape and overflow fixtures in ${tier}/${tone}.`);
        assert(chips[0].width > chips[0].height + shapeTolerance, `Expected ${tier}/${tone} one-character Action-framed chip to render as a stadium from its intrinsic padded width; got ${JSON.stringify(chips[0])}.`);
        assertCentered(chips[0], `${tier}/${tone} one-character chip`);
        assert(chips[5].width > chips[5].height + shapeTolerance, `Expected ${tier}/${tone} one-character borderless Action-framed chip to render as a stadium from its intrinsic padded width; got ${JSON.stringify(chips[5])}.`);
        assertCentered(chips[5], `${tier}/${tone} one-character borderless chip`);
        assert(chips[3].width > chips[3].height + shapeTolerance && Math.abs(chips[3].height - chips[0].height) <= shapeTolerance, `Expected ${tier}/${tone} four-character chip to grow into a stadium without changing its painted block; got ${JSON.stringify(chips)}.`);
        assertNoClip(chips[1], `${tier}/${tone} two-character chip`);
        assertNoClip(chips[2], `${tier}/${tone} three-character chip`);
        assertNoClip(chips[3], `${tier}/${tone} four-character chip`);
        assertNoClip(chips[4], `${tier}/${tone} five-character chip`);
        await assertTargetSizeOrSpacing("button[data-block-derived-chip]:not(.is-nested)", `${tier}/${tone} interactive standalone chip`);
        if (tier === "os") {
          const constrainedFloor = await page.evaluate(() => {
            const host = document.createElement("div");
            host.style.cssText = "display:block;inline-size:calc(var(--bf-interface-row-painted-block-size) + (var(--bf-border-width) * 2) - 2px);position:fixed;visibility:hidden";
            const chip = document.createElement("span");
            chip.className = "bf-chip";
            host.append(chip);
            document.body.append(host);
            const hostWidth = host.getBoundingClientRect().width;
            const chipWidth = chip.getBoundingClientRect().width;
            host.remove();
            return { hostWidth, chipWidth };
          });
          assert(constrainedFloor.chipWidth <= constrainedFloor.hostWidth + shapeTolerance, `Expected the ${tier}/${tone} chip floor to yield to a containing block narrower than the paint-derived minimum; got ${JSON.stringify(constrainedFloor)}.`);
        }
      }
    }

    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const nestedChips = await readBoxes("[data-block-derived-chip].is-nested");
        const nestedActionInset = await page.locator("[data-block-derived-chip].is-nested").first().evaluate(chip => {
          const probe = document.createElement("span");
          probe.style.cssText = "padding-inline-start:var(--bf-component-inline-inset-action);position:fixed;visibility:hidden";
          chip.append(probe);
          const inset = Number.parseFloat(getComputedStyle(probe).paddingInlineStart);
          probe.remove();
          return inset;
        });
        assert(nestedChips.length === 5, `Expected one-through-five-character nested chip fixtures in ${tier}/${tone}.`);
        assert(nestedChips.every(chip => Math.abs(chip.paddingInlineStart - nestedActionInset) <= 0.01 && Math.abs(chip.paddingInlineEnd - nestedActionInset) <= 0.01), `Expected ${tier}/${tone} nested chip glyphs to retain the complete ${nestedActionInset}px Action inset because their border is inset paint; got ${JSON.stringify(nestedChips)}.`);
        assert(nestedChips[0].width > nestedChips[0].height + shapeTolerance, `Expected ${tier}/${tone} nested one-character Action-framed chip to render as a stadium from its intrinsic padded width; got ${JSON.stringify(nestedChips[0])}.`);
        assertCentered(nestedChips[0], `${tier}/${tone} nested one-character chip`);
        assert(nestedChips[3].width > nestedChips[3].height + shapeTolerance && Math.abs(nestedChips[3].height - nestedChips[0].height) <= shapeTolerance, `Expected ${tier}/${tone} nested four-character chip to grow into a stadium; got ${JSON.stringify(nestedChips)}.`);
        assertNoClip(nestedChips[1], `${tier}/${tone} nested two-character chip`);
        assertNoClip(nestedChips[2], `${tier}/${tone} nested three-character chip`);
        assertNoClip(nestedChips[3], `${tier}/${tone} nested four-character chip`);
        assertNoClip(nestedChips[4], `${tier}/${tone} nested five-character chip`);
      }
    }

    await page.goto(`${origin}/demo/spec/spacing-vertical.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const [nestedInteractiveChip] = await readBoxes("[data-block-derived-interactive-nested-chip]");
        assert(nestedInteractiveChip, `Expected the table-hosted interactive nested chip in ${tier}/${tone}.`);
        assertNoClip(nestedInteractiveChip, `${tier}/${tone} table-hosted interactive nested chip`);
        await assertTargetSizeOrSpacing("[data-block-derived-interactive-nested-chip]", `${tier}/${tone} table-hosted interactive nested chip`);
      }
    }

    await page.goto(`${origin}/demo/components/badge.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await page.evaluate(() => {
      const stack = document.createElement("div");
      stack.className = "bf-stack";
      stack.style.cssText = "position:fixed;right:1rem;top:1rem;z-index:10000";
      const badge = document.createElement("span");
      badge.className = "bf-badge";
      badge.setAttribute("data-direct-stack-badge", "");
      badge.textContent = "1";
      stack.append(badge);
      document.body.append(stack);
    });
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        // A Badge paints the approved 1em band on its 1rem line: compare paint.
        const badges = (await readBoxes("[data-block-derived-badge]")).map(box => ({ ...box, height: box.paintBlock ?? box.height }));
        assert(badges.length === 10, `Expected standalone and nested one-through-five-character badge fixtures in ${tier}/${tone}.`);
        assertSquare(badges[0], `${tier}/${tone} one-character badge`);
        assertSquare(badges[5], `${tier}/${tone} nested one-character badge`);
        assert(badges[3].width > badges[3].height + shapeTolerance && Math.abs(badges[3].height - badges[0].height) <= shapeTolerance, `Expected ${tier}/${tone} four-character badge to grow into a stadium without changing its painted block; got ${JSON.stringify(badges)}.`);
        assert(badges[8].width > badges[8].height + shapeTolerance && Math.abs(badges[8].height - badges[5].height) <= shapeTolerance, `Expected ${tier}/${tone} nested four-character badge to grow into a stadium; got ${JSON.stringify(badges)}.`);
        for (const [index, badge] of badges.entries()) {
          if (index === 0 || index === 5) continue;
          assertNoClip(badge, `${tier}/${tone} badge fixture ${index + 1}`);
        }
        const [directStackBadge] = await readBoxes("[data-direct-stack-badge]");
        assert(directStackBadge, `Expected a direct bf-stack badge fixture in ${tier}/${tone}.`);
        assertSquare(directStackBadge, `${tier}/${tone} direct bf-stack badge`);
        const compositeBadgeGap = await page.locator(".bf-chip .bf-badge").first().evaluate(badge => {
          const probe = document.createElement("span");
          probe.style.cssText = "padding-inline-start:var(--bf-component-inline-inset-field);position:fixed;visibility:hidden";
          badge.parentElement?.append(probe);
          const expected = Number.parseFloat(getComputedStyle(probe).paddingInlineStart);
          const actual = Number.parseFloat(getComputedStyle(badge.parentElement as HTMLElement).columnGap);
          const badgeMargin = Number.parseFloat(getComputedStyle(badge).marginInlineStart) + Number.parseFloat(getComputedStyle(badge).marginInlineEnd);
          probe.remove();
          return { actual, badgeMargin, expected };
        });
        assert(Math.abs(compositeBadgeGap.actual - compositeBadgeGap.expected) <= 0.01 && compositeBadgeGap.badgeMargin === 0, `Expected ${tier}/${tone} the Chip parent to own its badge relationship as the Field gap with zero child margin; got ${JSON.stringify(compositeBadgeGap)}.`);
      }
    }

    await page.goto(`${origin}/demo/components/button.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await page.evaluate(() => {
      const excluded = document.createElement("button");
      excluded.className = "bf-button is-icon is-nested";
      excluded.type = "button";
      excluded.setAttribute("aria-label", "Unsupported nested icon control");
      excluded.setAttribute("data-excluded-nested-icon-button", "");
      excluded.style.cssText = "position:fixed;left:1rem;top:1rem;z-index:10000";
      const excludedIcon = document.createElement("span");
      excludedIcon.className = "bf-icon is-close";
      excludedIcon.setAttribute("aria-hidden", "true");
      excluded.append(excludedIcon);
      document.body.append(excluded);

      for (const [kind, left] of [["actions", "42%"], ["cluster", "70%"]] as const) {
        const group = document.createElement("div");
        group.className = kind === "actions" ? "bf-actions" : "bf-cluster is-dense";
        group.setAttribute("data-adjacent-icon-target-fixture", kind);
        group.style.cssText = `position:fixed;left:${left};top:1rem;z-index:10000`;
        for (const label of ["Previous", "Next"]) {
          const button = document.createElement("button");
          button.className = "bf-button is-link is-icon";
          button.type = "button";
          button.setAttribute("aria-label", `${kind} ${label}`);
          button.setAttribute("data-adjacent-icon-target", kind);
          const icon = document.createElement("span");
          icon.className = `bf-icon ${label === "Previous" ? "is-chevron-left" : "is-chevron-right"}`;
          icon.setAttribute("aria-hidden", "true");
          button.append(icon);
          if (kind === "actions" && label === "Previous") {
            const indicator = document.createElement("span");
            indicator.setAttribute("aria-hidden", "true");
            indicator.setAttribute("data-non-label-icon-child", "");
            button.append(indicator);
          }
          group.append(button);
        }
        document.body.append(group);
      }

      const mixedCluster = document.createElement("div");
      mixedCluster.className = "bf-cluster is-dense";
      mixedCluster.setAttribute("data-mixed-cluster-target-fixture", "");
      mixedCluster.style.cssText = "position:fixed;left:15%;top:1rem;z-index:10000";
      const mixedLabel = document.createElement("span");
      mixedLabel.textContent = "Label";
      mixedLabel.setAttribute("data-mixed-cluster-label", "");
      const mixedButton = document.createElement("button");
      mixedButton.className = "bf-button is-link is-icon";
      mixedButton.type = "button";
      mixedButton.setAttribute("aria-label", "Mixed cluster action");
      mixedButton.setAttribute("data-mixed-cluster-icon-target", "");
      const mixedIcon = document.createElement("span");
      mixedIcon.className = "bf-icon is-chevron-right";
      mixedIcon.setAttribute("aria-hidden", "true");
      mixedButton.append(mixedIcon);
      mixedCluster.append(mixedLabel, mixedButton);
      document.body.append(mixedCluster);
    });
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const buttons = await readBoxes("[data-block-derived-icon-button]");
        assert(buttons.length === 3, `Expected regular and link-style icon-only button fixtures in ${tier}/${tone}.`);
        for (const [index, button] of buttons.entries()) {
          assertSquare(button, `${tier}/${tone} icon-only button ${index + 1}`);
          assert(button.paddingInlineStart === 0 && button.paddingInlineEnd === 0, `Expected ${tier}/${tone} icon-only button ${index + 1} to omit the label-framing action inset; got ${JSON.stringify(button)}.`);
        }
        const excludedNested = await page.locator("[data-excluded-nested-icon-button]").evaluate(element => {
          const style = getComputedStyle(element);
          const extension = getComputedStyle(element, "::before");
          return {
            minInlineSize: style.minInlineSize,
            paddingInlineStart: Number.parseFloat(style.paddingInlineStart),
            paddingInlineEnd: Number.parseFloat(style.paddingInlineEnd),
            extensionContent: extension.content,
            strokeBoxShadow: style.boxShadow
          };
        });
        assert(excludedNested.paddingInlineStart > 0 && excludedNested.paddingInlineEnd > 0 && excludedNested.extensionContent === "none" && excludedNested.strokeBoxShadow !== "none", `Expected ${tier}/${tone} the unsupported nested icon-only button to remain outside block-derived geometry and pointer-target extension while retaining paint-only stroke; got ${JSON.stringify(excludedNested)}.`);
        await assertExtendedPointerTarget("[data-block-derived-icon-button]", `${tier}/${tone} icon-only button`);
        const adjacentTargetGeometry = await page.locator("[data-adjacent-icon-target-fixture]").evaluateAll(groups => groups.map(group => {
          const targets = Array.from(group.querySelectorAll<HTMLElement>("[data-adjacent-icon-target]"));
          const rects = targets.map(target => target.getBoundingClientRect());
          const groupStyle = getComputedStyle(group);
          const separationSource = groupStyle.getPropertyValue("--bf-pointer-target-separation").trim();
          const targetSeparation = Number.parseFloat(separationSource) * (separationSource.endsWith("rem") ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize) : 1);
          return {
            kind: group.getAttribute("data-adjacent-icon-target-fixture"),
            gap: Number.parseFloat(groupStyle.columnGap),
            rowGap: Number.parseFloat(groupStyle.rowGap),
            targetSeparation,
            baseline: Number.parseFloat(groupStyle.getPropertyValue("--bf-baseline")),
            targetMarginBlockStart: targets[0] ? Number.parseFloat(getComputedStyle(targets[0]).marginBlockStart) : Number.POSITIVE_INFINITY,
            centreDistance: rects.length === 2
              ? Math.abs((rects[1].left + (rects[1].width / 2)) - (rects[0].left + (rects[0].width / 2)))
              : 0
          };
        }));
        assert(adjacentTargetGeometry.every(geometry => {
          const blockRemainder = geometry.rowGap % geometry.baseline;
          return geometry.gap > 0 && geometry.targetSeparation === 1 && geometry.centreDistance >= 24 + geometry.targetSeparation - 0.01 &&
            Math.abs(geometry.targetMarginBlockStart) <= 0.01 &&
            (blockRemainder <= 0.01 || Math.abs(blockRemainder - geometry.baseline) <= 0.01);
        }), `Expected ${tier}/${tone} each ordinary BF container to preserve inline target clearance, keep child block margins neutral, and hold its row-gap floor on phase; got ${JSON.stringify(adjacentTargetGeometry)}.`);
        const mixedClusterAlignment = await page.locator("[data-mixed-cluster-target-fixture]").evaluate(element => {
          const label = element.querySelector<HTMLElement>("[data-mixed-cluster-label]");
          const target = element.querySelector<HTMLElement>("[data-mixed-cluster-icon-target]");
          const labelRect = label?.getBoundingClientRect();
          const targetRect = target?.getBoundingClientRect();
          return labelRect && targetRect ? targetRect.top - labelRect.top : Number.POSITIVE_INFINITY;
        });
        assert(Math.abs(mixedClusterAlignment) <= 0.01, `Expected ${tier}/${tone} a mixed label/icon Cluster to keep sibling paint on one block-start keyline; got ${mixedClusterAlignment}px.`);
        await assertExtendedPointerTarget("[data-adjacent-icon-target]", `${tier}/${tone} portable adjacent link-style icon-only button`);
        await page.locator("html").evaluate(element => element.setAttribute("dir", "rtl"));
        await assertExtendedPointerTarget("[data-adjacent-icon-target]", `${tier}/${tone} RTL adjacent link-style icon-only button`);
        await page.locator("html").evaluate(element => element.setAttribute("dir", "ltr"));
        await page.locator("[data-adjacent-icon-target-fixture]").evaluateAll(elements => {
          for (const element of elements) (element as HTMLElement).style.inlineSize = "1.5rem";
        });
        const wrappedTargetGeometry = await page.locator("[data-adjacent-icon-target-fixture]").evaluateAll(groups => groups.map(group => {
          const targets = Array.from(group.querySelectorAll<HTMLElement>("[data-adjacent-icon-target]"));
          const rects = targets.map(target => target.getBoundingClientRect());
          const groupStyle = getComputedStyle(group);
          const separationSource = groupStyle.getPropertyValue("--bf-pointer-target-separation").trim();
          const targetSeparation = Number.parseFloat(separationSource) * (separationSource.endsWith("rem") ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize) : 1);
          return {
            kind: group.getAttribute("data-adjacent-icon-target-fixture"),
            targetSeparation,
            rowGap: Number.parseFloat(groupStyle.rowGap),
            centreDistance: rects.length === 2
              ? Math.abs((rects[1].top + (rects[1].height / 2)) - (rects[0].top + (rects[0].height / 2)))
              : 0
          };
        }));
        assert(wrappedTargetGeometry.every(geometry => geometry.rowGap > 0 && geometry.targetSeparation === 1 && geometry.centreDistance >= 24 + geometry.targetSeparation - 0.01), `Expected ${tier}/${tone} wrapped actions and clusters to retain the explicit non-paint separation between 24 CSS-pixel targets without depending on stroke width; got ${JSON.stringify(wrappedTargetGeometry)}.`);
        await assertExtendedPointerTarget("[data-adjacent-icon-target]", `${tier}/${tone} wrapped adjacent link-style icon-only button`);
        await page.locator("html").evaluate(element => element.setAttribute("dir", "rtl"));
        await assertExtendedPointerTarget("[data-adjacent-icon-target]", `${tier}/${tone} RTL wrapped adjacent link-style icon-only button`);
        await page.locator("html").evaluate(element => element.setAttribute("dir", "ltr"));
        await page.locator("[data-adjacent-icon-target-fixture]").evaluateAll(elements => {
          for (const element of elements) (element as HTMLElement).style.removeProperty("inline-size");
        });
        const actionsFixture = page.locator("[data-adjacent-icon-target-fixture='actions']");
        await actionsFixture.evaluate(element => {
          element.classList.add("is-nowrap");
          (element as HTMLElement).style.inlineSize = "2.5rem";
        });
        const scrollportGeometry = await actionsFixture.evaluate(element => {
          const style = getComputedStyle(element);
          const target = element.querySelector<HTMLElement>("[data-adjacent-icon-target]");
          const targetRect = target?.getBoundingClientRect();
          const extension = target ? getComputedStyle(target, "::after") : null;
          const targetStyle = target ? getComputedStyle(target) : null;
          return {
            baseline: Number.parseFloat(style.getPropertyValue("--bf-baseline")) * 16,
            paddingBlockStart: Number.parseFloat(style.paddingBlockStart),
            paddingBlockEnd: Number.parseFloat(style.paddingBlockEnd),
            paddingInlineStart: Number.parseFloat(style.paddingInlineStart),
            paddingInlineEnd: Number.parseFloat(style.paddingInlineEnd),
            targetMarginBlockStart: targetStyle ? Number.parseFloat(targetStyle.marginBlockStart) : Number.NEGATIVE_INFINITY,
            targetMarginBlockEnd: targetStyle ? Number.parseFloat(targetStyle.marginBlockEnd) : Number.NEGATIVE_INFINITY,
            requiredBlockOverflow: targetRect && extension ? Math.max(0, (Number.parseFloat(extension.height) - targetRect.height) / 2) : Number.POSITIVE_INFINITY
          };
        });
        const blockPhaseRemainder = scrollportGeometry.paddingBlockStart % scrollportGeometry.baseline;
        assert(
          Math.abs(scrollportGeometry.paddingBlockStart - scrollportGeometry.paddingBlockEnd) <= 0.01 &&
          Math.abs(scrollportGeometry.paddingInlineStart) <= 0.01 &&
          Math.abs(scrollportGeometry.paddingInlineEnd) <= 0.01 &&
          Math.abs(scrollportGeometry.targetMarginBlockStart) <= 0.01 &&
          Math.abs(scrollportGeometry.targetMarginBlockEnd) <= 0.01 &&
          (blockPhaseRemainder <= 0.01 || Math.abs(blockPhaseRemainder - scrollportGeometry.baseline) <= 0.01) &&
          scrollportGeometry.paddingBlockStart >= scrollportGeometry.requiredBlockOverflow - 0.01,
          `Expected ${tier}/${tone} the nowrap scrollport containing icon targets to own symmetric, sufficient, baseline-rounded block clearance while its target remains margin-neutral; got ${JSON.stringify(scrollportGeometry)}.`
        );
        await actionsFixture.evaluate(element => { element.scrollLeft = 0; });
        await assertExtendedPointerTarget("[data-adjacent-icon-target='actions']:first-child", `${tier}/${tone} nowrap-scrollport start icon target`, false);
        await actionsFixture.evaluate(element => { element.scrollLeft = element.scrollWidth; });
        await assertExtendedPointerTarget("[data-adjacent-icon-target='actions']:last-child", `${tier}/${tone} nowrap-scrollport end icon target`, false);
        await page.locator("html").evaluate(element => element.setAttribute("dir", "rtl"));
        await actionsFixture.evaluate(element => { element.scrollLeft = 0; });
        await assertExtendedPointerTarget("[data-adjacent-icon-target='actions']:first-child", `${tier}/${tone} RTL nowrap-scrollport start icon target`, false);
        await actionsFixture.evaluate(element => { element.scrollLeft = -element.scrollWidth; });
        await assertExtendedPointerTarget("[data-adjacent-icon-target='actions']:last-child", `${tier}/${tone} RTL nowrap-scrollport end icon target`, false);
        await page.locator("html").evaluate(element => element.setAttribute("dir", "ltr"));
        await actionsFixture.evaluate(element => {
          element.classList.remove("is-nowrap");
          (element as HTMLElement).style.removeProperty("inline-size");
        });
        const pageChromeButtons = await readBoxes(".pc-sequence-link");
        assert(pageChromeButtons.length > 0, `Expected real page-chrome icon-only links in ${tier}/${tone}.`);
        for (const button of pageChromeButtons) assertSquare(button, `${tier}/${tone} page-chrome icon-only link`);
        await assertExtendedPointerTarget(".pc-sequence-link", `${tier}/${tone} page-chrome icon-only link`);
      }
    }

    const customClearance = async (bodyLine: string) => page.locator("[data-adjacent-icon-target-fixture='actions']").evaluate((element, value) => {
      (element as HTMLElement).style.setProperty("--bf-baseline", "0.25rem");
      (element as HTMLElement).style.setProperty("--bf-body-line-height", value);
      (element as HTMLElement).style.setProperty("--bf-field-gap", "0rem");
      const target = element.querySelector<HTMLElement>("[data-adjacent-icon-target]");
      const rowGapFloor = Number.parseFloat(getComputedStyle(element).rowGap);
      element.classList.add("is-nowrap");
      const targetStyle = target ? getComputedStyle(target) : null;
      const result = {
        rowGapFloor,
        paddingBlockStart: Number.parseFloat(getComputedStyle(element).paddingBlockStart),
        paddingBlockEnd: Number.parseFloat(getComputedStyle(element).paddingBlockEnd),
        targetMarginBlockStart: targetStyle ? Number.parseFloat(targetStyle.marginBlockStart) : Number.POSITIVE_INFINITY
      };
      element.classList.remove("is-nowrap");
      (element as HTMLElement).style.removeProperty("--bf-baseline");
      (element as HTMLElement).style.removeProperty("--bf-body-line-height");
      (element as HTMLElement).style.removeProperty("--bf-field-gap");
      return result;
    }, bodyLine);
    const nearMinimumClearance = await customClearance("1.4375rem");
    assert(Math.abs(nearMinimumClearance.rowGapFloor - 4) <= 0.01 && Math.abs(nearMinimumClearance.paddingBlockStart - 4) <= 0.01 && Math.abs(nearMinimumClearance.paddingBlockEnd - 4) <= 0.01 && Math.abs(nearMinimumClearance.targetMarginBlockStart) <= 0.01, `Expected a sub-baseline custom row and per-edge target shortfall to round up to one complete owner-provided baseline; got ${JSON.stringify(nearMinimumClearance)}.`);
    const multiBaselineClearance = await customClearance("0.5rem");
    assert(Math.abs(multiBaselineClearance.rowGapFloor - 20) <= 0.01 && Math.abs(multiBaselineClearance.paddingBlockStart - 8) <= 0.01 && Math.abs(multiBaselineClearance.paddingBlockEnd - 8) <= 0.01 && Math.abs(multiBaselineClearance.targetMarginBlockStart) <= 0.01, `Expected a large custom inter-row shortfall and per-edge nowrap shortfall to round independently above one owner-provided baseline; got ${JSON.stringify(multiBaselineClearance)}.`);

    await page.goto(`${origin}/demo/components/actions.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const realWrappedGeometry = await page.locator("[data-icon-target-wrap-specimen]").evaluateAll(groups => groups.map(group => {
          const targets = Array.from(group.querySelectorAll<HTMLElement>(".bf-button.is-link.is-icon"));
          const rects = targets.map(target => target.getBoundingClientRect());
          const style = getComputedStyle(group);
          return {
            kind: group.getAttribute("data-icon-target-wrap-specimen"),
            borderWidth: Number.parseFloat(style.getPropertyValue("--bf-border-width")),
            rowGap: Number.parseFloat(style.rowGap),
            centreDistance: rects.length === 2
              ? Math.abs((rects[1].top + (rects[1].height / 2)) - (rects[0].top + (rects[0].height / 2)))
              : 0
          };
        }));
        assert(realWrappedGeometry.length === 2 && realWrappedGeometry.every(geometry => geometry.rowGap > 0 && geometry.centreDistance >= 24 + geometry.borderWidth - 0.01), `Expected ${tier}/${tone} the shipped Action and Cluster specimens to visibly wrap with positive target clearance; got ${JSON.stringify(realWrappedGeometry)}.`);
        await assertExtendedPointerTarget("[data-icon-target-wrap-specimen] > .bf-button.is-link.is-icon", `${tier}/${tone} shipped wrapped icon target`);

        for (const direction of ["ltr", "rtl"] as const) {
          await page.locator("html").evaluate((element, dir) => element.setAttribute("dir", dir), direction);
          const textOnlyNowrap = await page.locator("[data-baseline-label='actions nowrap row']").evaluate(element => {
            const first = element.querySelector<HTMLElement>(".bf-button");
            const groupRect = element.getBoundingClientRect();
            const firstRect = first?.getBoundingClientRect();
            const style = getComputedStyle(element);
            const inlineStartOffset = firstRect
              ? style.direction === "rtl" ? groupRect.right - firstRect.right : firstRect.left - groupRect.left
              : Number.POSITIVE_INFINITY;
            return {
              inlineStartOffset,
              paddingBlockStart: Number.parseFloat(style.paddingBlockStart),
              paddingBlockEnd: Number.parseFloat(style.paddingBlockEnd),
              paddingInlineStart: Number.parseFloat(style.paddingInlineStart),
              paddingInlineEnd: Number.parseFloat(style.paddingInlineEnd)
            };
          });
          assert(Object.values(textOnlyNowrap).every(value => Math.abs(value) <= 0.01), `Expected ${tier}/${tone}/${direction} the shipped text-only nowrap strip to retain zero padding and its leading keyline; got ${JSON.stringify(textOnlyNowrap)}.`);
          await assertExtendedPointerTarget("[data-icon-target-wrap-specimen] > .bf-button.is-link.is-icon", `${tier}/${tone}/${direction} shipped wrapped icon target`);
        }
        await page.locator("html").evaluate(element => element.setAttribute("dir", "ltr"));
      }
    }

    await page.goto(`${origin}/demo/components/notification.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const [close] = await readBoxes(".bf-notification-close");
        assert(close, `Expected the specialized notification close action in ${tier}/${tone}.`);
        assertSquare(close, `${tier}/${tone} notification close action`);
        assert(close.paddingInlineStart === 0 && close.paddingInlineEnd === 0, `Expected ${tier}/${tone} notification close action to omit label-framing padding; got ${JSON.stringify(close)}.`);
        await assertExtendedPointerTarget(".bf-notification-close", `${tier}/${tone} notification close action`);
      }
    }

    await page.goto(`${origin}/demo/components/pagination.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const numbered = await readBoxes("[data-block-derived-pagination]");
        const labelled = await readBoxes(".bf-pagination-link.is-previous, .bf-pagination-link.is-next");
        assert(numbered.length === 3 && labelled.length === 2, `Expected numbered and labelled pagination fixtures in ${tier}/${tone}.`);
        for (const number of numbered) {
          assertSquare(number, `${tier}/${tone} numbered pagination slot`);
          assert(number.paddingInlineStart === 0 && number.paddingInlineEnd === 0, `Expected ${tier}/${tone} numbered pagination to omit the Action inset; got ${JSON.stringify(number)}.`);
        }
        assert(labelled.every(link => link.paddingInlineStart > 0 && link.paddingInlineEnd > 0 && link.width > link.height), `Expected ${tier}/${tone} labelled previous/next pagination to retain the Action contract; got ${JSON.stringify(labelled)}.`);
        await assertTargetSizeOrSpacing("[data-block-derived-pagination]", `${tier}/${tone} numbered pagination`);
      }
    }

    await page.goto(`${origin}/demo/components/article-pagination.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tone of tones) {
      for (const tier of tiers) {
        await setSurface(tier, tone);
        const collapsed = await page.locator(".article-pagination-demo-narrow .bf-article-pagination").evaluate(navigation => {
          const previous = navigation.querySelector<HTMLElement>(".bf-article-pagination-link.is-previous");
          const label = previous?.querySelector<HTMLElement>(".bf-article-pagination-label");
          if (!previous || !label) return null;
          const rect = previous.getBoundingClientRect();
          const style = getComputedStyle(previous);
          const labelStyle = getComputedStyle(label);
          return {
            width: rect.width,
            height: rect.height,
            minInlineSize: style.minInlineSize,
            paddingInlineStart: Number.parseFloat(style.paddingInlineStart),
            paddingInlineEnd: Number.parseFloat(style.paddingInlineEnd),
            labelClipPath: labelStyle.clipPath,
            labelWidth: label.getBoundingClientRect().width
          };
        });
        assert(collapsed && collapsed.minInlineSize === "0px" && collapsed.paddingInlineStart > 0 && collapsed.paddingInlineEnd > 0 && collapsed.labelWidth <= 1, `Expected ${tier}/${tone} collapsed article pagination to remain a responsive labelled control outside block-derived membership; got ${JSON.stringify(collapsed)}.`);
      }
    }
  } finally {
    await page.close();
    await browser.close();
  }
}

async function verifyFractionalScaleBlockDerivedGeometry(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const browser = await openBrowser({ forceDeviceScaleFactor: 1.5 });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const shapeTolerance = 0.02;

  try {
    await page.goto(`${origin}/demo/components/button.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      const boxes = await page.locator("[data-block-derived-icon-button]:not(.is-link)").evaluateAll(elements => elements.map(element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const stroke = getComputedStyle(element, "::after");
        return {
          width: rect.width,
          height: rect.height,
          borderBlockStartWidth: Number.parseFloat(style.borderBlockStartWidth),
          borderBlockEndWidth: Number.parseFloat(style.borderBlockEndWidth),
          rootBoxShadow: style.boxShadow,
          targetPosition: stroke.position,
          targetPointerEvents: stroke.pointerEvents
        };
      }));
      assert(boxes.length === 2, `Expected two bordered icon-only controls in the forced-scale ${tier} sweep.`);
      for (const box of boxes) {
        const difference = Math.abs(box.width - box.height);
        assert(difference <= shapeTolerance, `Expected forced-scale ${tier} icon-only paint to stay exactly square without a layout-border allowance; got ${JSON.stringify(box)}.`);
        assert(box.borderBlockStartWidth === 0 && box.borderBlockEndWidth === 0 && box.rootBoxShadow !== "none" && box.targetPosition === "absolute" && box.targetPointerEvents === "auto", `Expected forced-scale ${tier} named icon-only controls to keep zero layout borders, self-painted stroke slots, and their out-of-flow pointer target; got ${JSON.stringify(box)}.`);
      }
    }

    await page.goto(`${origin}/demo/components/chip.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      const chip = await page.locator("[data-block-derived-chip]:not(.is-nested)").first().evaluate(element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const stroke = getComputedStyle(element, "::after");
        return {
          width: rect.width,
          height: rect.height,
          borderBlockStartWidth: Number.parseFloat(style.borderBlockStartWidth),
          borderBlockEndWidth: Number.parseFloat(style.borderBlockEndWidth),
          ownerBoxShadow: style.boxShadow,
          ownerPosition: style.position
        };
      });
      assert(chip.width > chip.height + shapeTolerance, `Expected the forced-scale ${tier} Action-framed chip to remain a stadium with its bounded paint-derived floor; got ${JSON.stringify(chip)}.`);
      assert(chip.borderBlockStartWidth === 0 && chip.borderBlockEndWidth === 0 && chip.ownerBoxShadow !== "none" && chip.ownerPosition === "relative", `Expected forced-scale ${tier} Chip to retain its pre-existing anchor while self-painting an exact zero-layout-border boundary; got ${JSON.stringify(chip)}.`);
    }
  } finally {
    await page.close();
    await browser.close();
  }
}

async function verifyCommandPaintOwners(origin: string): Promise<void> {
  const browser = await openBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const cases = [
    { route: "/demo/components/button.html", selector: ".bf-button:not(.is-link):not(.is-icon)", expectedPosition: "static" },
    { route: "/demo/components/chip.html", selector: ".bf-chip", expectedPosition: "relative" },
    { route: "/demo/components/choice-row.html", selector: ".bf-choice-row", expectedPosition: "static" },
    { route: "/demo/components/segmented-control.html", selector: ".bf-segmented-control-button:not(.is-active)", expectedPosition: "static" },
    { route: "/demo/components/pagination.html", selector: ".bf-pagination-link.is-previous", expectedPosition: "static" },
    { route: "/demo/components/pagination.html", selector: ".bf-pagination-link.is-next", expectedPosition: "static" }
  ] as const;
  const tiers = ["editorial", "documentation", "app", "os"] as const;

  try {
    for (const testCase of cases) {
      await page.goto(`${origin}${testCase.route}`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      const geometry = await page.locator(testCase.selector).first().evaluate(element => {
        const node = element as HTMLElement;
        const owner = getComputedStyle(node);
        const unusedAfter = getComputedStyle(node, "::after");
        const probe = document.createElement("span");
        probe.style.cssText = "position:absolute;inset:0;pointer-events:none";
        node.append(probe);
        const containsProbe = probe.offsetParent === node;
        probe.remove();
        return {
          borderWidths: [owner.borderBlockStartWidth, owner.borderBlockEndWidth, owner.borderInlineStartWidth, owner.borderInlineEndWidth],
          containsProbe,
          height: node.getBoundingClientRect().height,
          isolation: owner.isolation,
          ownerBoxShadow: owner.boxShadow,
          ownerPosition: owner.position,
          ownerZIndex: owner.zIndex,
          unusedAfterContent: unusedAfter.content,
          width: node.getBoundingClientRect().width
        };
      });
      assert(geometry.borderWidths.every(width => Number.parseFloat(width) === 0), `Expected ${testCase.selector} to retain zero layout borders; got ${JSON.stringify(geometry)}.`);
      assert(geometry.isolation === "auto" && geometry.ownerZIndex === "auto" && geometry.ownerBoxShadow !== "none", `Expected ${testCase.selector} to compose its own stroke slots without isolation or a stacking index; got ${JSON.stringify(geometry)}.`);
      assert(geometry.ownerPosition === testCase.expectedPosition && geometry.containsProbe === (testCase.expectedPosition === "relative"), `Expected ${testCase.selector} to avoid a new containing block unless its existing anatomy requires one; got ${JSON.stringify(geometry)}.`);
      assert(geometry.unusedAfterContent === "none", `Expected ${testCase.selector} self-paint to leave its last-child pseudo free; got ${JSON.stringify(geometry)}.`);
      await page.emulateMedia({ forcedColors: "active" });
      const forcedGeometry = await page.locator(testCase.selector).first().evaluate(element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const overlay = getComputedStyle(element, "::after");
        return {
          borderWidths: [style.borderBlockStartWidth, style.borderBlockEndWidth, style.borderInlineStartWidth, style.borderInlineEndWidth].map(Number.parseFloat),
          height: rect.height,
          overlayContent: overlay.content,
          overlayOutlineStyle: overlay.outlineStyle,
          overlayOutlineWidth: Number.parseFloat(overlay.outlineWidth),
          overlayPointerEvents: overlay.pointerEvents,
          overlayPosition: overlay.position,
          ownerPosition: style.position,
          shadow: style.boxShadow,
          width: rect.width
        };
      });
      assert(forcedGeometry.borderWidths.every(width => width === 0) && forcedGeometry.shadow === "none" && forcedGeometry.overlayContent === '""' && forcedGeometry.overlayOutlineStyle === "solid" && forcedGeometry.overlayOutlineWidth > 0 && forcedGeometry.overlayPointerEvents === "none" && forcedGeometry.overlayPosition === "absolute", `Expected ${testCase.selector} forced colors to use a named out-of-flow system-color layer with zero layout borders; got ${JSON.stringify(forcedGeometry)}.`);
      assert(Math.abs(forcedGeometry.width - geometry.width) <= 0.1 && Math.abs(forcedGeometry.height - geometry.height) <= 0.1 && forcedGeometry.ownerPosition === "relative", `Expected ${testCase.selector} forced-colors paint to preserve geometry and establish only its bounded accessibility anchor; normal=${JSON.stringify(geometry)}, forced=${JSON.stringify(forcedGeometry)}.`);
      await page.emulateMedia({ forcedColors: "none" });
    }

    await page.goto(`${origin}/demo/components/button.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      const baseButtons = page.locator(".bf-button.is-base:not(.is-link):not(.is-icon)");
      assert(await baseButtons.count() === 2, `Expected ${tier} Button demo to expose default and pressed base text controls.`);
      const normal = await baseButtons.first().evaluate(element => {
        const style = getComputedStyle(element);
        const strokeProbe = document.createElement("i");
        strokeProbe.style.color = "var(--bf-stroke-color)";
        element.append(strokeProbe);
        const strokeColor = getComputedStyle(strokeProbe).color;
        strokeProbe.remove();
        return {
          borderWidths: [style.borderBlockStartWidth, style.borderBlockEndWidth, style.borderInlineStartWidth, style.borderInlineEndWidth].map(Number.parseFloat),
          boxShadow: style.boxShadow,
          strokeColor
        };
      });
      const pressed = await baseButtons.nth(1).evaluate(element => ({
        backgroundColor: getComputedStyle(element).backgroundColor,
        boxShadow: getComputedStyle(element).boxShadow
      }));
      assert(normal.borderWidths.every(width => width === 0) && normal.boxShadow !== "none" && !["transparent", "rgba(0, 0, 0, 0)"].includes(normal.strokeColor) && pressed.boxShadow !== "none" && pressed.backgroundColor !== "rgba(0, 0, 0, 0)", `Expected ${tier} base text Buttons to retain their visible paint-only boundary and active feedback: normal=${JSON.stringify(normal)}, pressed=${JSON.stringify(pressed)}.`);

      await baseButtons.first().focus();
      const focusPaint = await baseButtons.first().evaluate(element => ({
        focusVisible: element.matches(":focus-visible"),
        boxShadow: getComputedStyle(element).boxShadow,
        focusLayer: getComputedStyle(element).getPropertyValue("--bf-overlay-focus-layer").trim()
      }));
      assert(focusPaint.focusVisible && focusPaint.boxShadow.includes("inset") && focusPaint.focusLayer.includes("inset"), `Expected ${tier} base text Button keyboard focus to remain inward and unclipped: ${JSON.stringify(focusPaint)}.`);

      await page.emulateMedia({ forcedColors: "active" });
      await baseButtons.first().focus();
      const forcedFocusPaint = await baseButtons.first().evaluate(element => ({
        borderWidths: [getComputedStyle(element).borderBlockStartWidth, getComputedStyle(element).borderBlockEndWidth, getComputedStyle(element).borderInlineStartWidth, getComputedStyle(element).borderInlineEndWidth].map(Number.parseFloat),
        focusVisible: element.matches(":focus-visible"),
        // SP-17: the 2px inset ring paints on the overlay above the label.
        outlineOffset: Number.parseFloat(getComputedStyle(element, "::after").outlineOffset),
        outlineStyle: getComputedStyle(element, "::after").outlineStyle,
        outlineWidth: Number.parseFloat(getComputedStyle(element, "::after").outlineWidth),
        overlayPointerEvents: getComputedStyle(element, "::after").pointerEvents
      }));
      assert(forcedFocusPaint.focusVisible && forcedFocusPaint.borderWidths.every(width => width === 0) && forcedFocusPaint.outlineStyle === "solid" && forcedFocusPaint.outlineWidth === 2 && forcedFocusPaint.outlineOffset === -2 && forcedFocusPaint.overlayPointerEvents === "none", `Expected ${tier} base text Button forced-colors keyboard focus to remain explicit, inward and layout-neutral: ${JSON.stringify(forcedFocusPaint)}.`);
      await page.emulateMedia({ forcedColors: "none" });
    }

    await page.goto(`${origin}/demo/components/chip.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      const dismiss = page.locator("[data-dismissible-chip] .bf-chip-dismiss");
      const geometry = await dismiss.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const previousRect = element.previousElementSibling?.getBoundingClientRect();
        const parent = element.parentElement as HTMLElement | null;
        const owner = getComputedStyle(element);
        const icon = getComputedStyle(element, "::before");
        const target = getComputedStyle(element, "::after");
        const points = [
          [rect.left + (rect.width / 2) - 11.5, rect.top + (rect.height / 2) - 11.5],
          [rect.left + (rect.width / 2) + 11.5, rect.top + (rect.height / 2) - 11.5],
          [rect.left + (rect.width / 2) - 11.5, rect.top + (rect.height / 2) + 11.5],
          [rect.left + (rect.width / 2) + 11.5, rect.top + (rect.height / 2) + 11.5]
        ];
        return {
          iconSize: Number.parseFloat(owner.getPropertyValue("--bf-icon-size-default")),
          ownerHeight: rect.height,
          ownerWidth: rect.width,
          parentGap: parent ? Number.parseFloat(getComputedStyle(parent).columnGap) : -1,
          visualGap: previousRect ? rect.left - previousRect.right : -1,
          iconHeight: Number.parseFloat(icon.height),
          iconWidth: Number.parseFloat(icon.width),
          iconBackground: icon.backgroundColor,
          iconMask: icon.maskImage || icon.webkitMaskImage,
          iconMaskSize: icon.maskSize || icon.webkitMaskSize,
          targetHeight: Number.parseFloat(target.minHeight),
          targetWidth: Number.parseFloat(target.minWidth),
          targetPointerEvents: target.pointerEvents,
          cornerHits: points.map(([x, y]) => document.elementFromPoint(x, y)?.closest(".bf-chip-dismiss") === element)
        };
      });
      const expectedIconSize = { editorial: 16, documentation: 14, app: 14, os: 12 }[tier];
      const expectedMarkGap = { editorial: 8, documentation: 8, app: 8, os: 4 }[tier];
      assert(Math.abs(geometry.ownerHeight - expectedIconSize) <= 0.1 && Math.abs(geometry.ownerWidth - expectedIconSize) <= 0.1 && Math.abs(geometry.iconHeight - expectedIconSize) <= 0.1 && Math.abs(geometry.iconWidth - expectedIconSize) <= 0.1, `Expected ${tier} Chip dismiss paint and slot to follow the ${expectedIconSize}px tier icon token; got ${JSON.stringify(geometry)}.`);
      assert(geometry.iconMask !== "none" && geometry.iconBackground !== "rgba(0, 0, 0, 0)" && geometry.iconMaskSize.split(/\s+/).every(value => Math.abs(Number.parseFloat(value) - expectedIconSize) <= 0.1), `Expected ${tier} Chip dismiss to paint a full-size currentColor mask instead of a theme-fixed SVG image; got ${JSON.stringify(geometry)}.`);
      assert(Math.abs(geometry.parentGap - expectedMarkGap) <= 0.1 && Math.abs(geometry.visualGap - expectedMarkGap) <= 0.1, `Expected ${tier} Chip parent to own the governed ${expectedMarkGap}px mark gap before its dismiss icon; got ${JSON.stringify(geometry)}.`);
      assert(geometry.targetHeight >= 24 && geometry.targetWidth >= 24 && geometry.targetPointerEvents === "auto" && geometry.cornerHits.every(Boolean), `Expected ${tier} Chip dismiss to retain a fully routed 24px target without enlarging its icon slot; got ${JSON.stringify(geometry)}.`);
    }

    await page.emulateMedia({ forcedColors: "active" });
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      const forcedIcon = await page.locator("[data-dismissible-chip] .bf-chip-dismiss").evaluate(element => {
        const icon = getComputedStyle(element, "::before");
        return {
          background: icon.backgroundColor,
          color: getComputedStyle(element).color,
          maskImage: icon.maskImage || icon.webkitMaskImage
        };
      });
      assert(forcedIcon.maskImage !== "none" && forcedIcon.background !== "rgba(0, 0, 0, 0)" && forcedIcon.background === forcedIcon.color, `Expected ${tier} Chip dismiss to remain a system-currentColor mask in forced colors; got ${JSON.stringify(forcedIcon)}.`);
    }
    await page.emulateMedia({ forcedColors: "none" });

    await page.goto(`${origin}/demo/components/pagination.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const arrows = await page.evaluate(() => {
      const previous = document.querySelector<HTMLElement>(".bf-pagination-link.is-previous");
      const next = document.querySelector<HTMLElement>(".bf-pagination-link.is-next");
      if (!previous || !next) return null;
      return {
        previousArrow: getComputedStyle(previous, "::before").backgroundImage,
        previousStroke: getComputedStyle(previous).boxShadow,
        nextArrow: getComputedStyle(next, "::before").backgroundImage,
        nextStroke: getComputedStyle(next).boxShadow
      };
    });
    assert(arrows && arrows.previousArrow !== "none" && arrows.nextArrow !== "none" && arrows.previousStroke !== "none" && arrows.nextStroke !== "none", `Expected pagination directional arrows and their variant-specific paint pseudos to coexist; got ${JSON.stringify(arrows)}.`);

    await page.goto(`${origin}/demo/components/choice-row.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const nestedSlots = await page.locator(".bf-choice-row").first().evaluate(parent => {
      (parent as HTMLElement).style.setProperty("--bf-overlay-stroke-layer", "inset 0 0 0 0.5rem magenta");
      const child = document.createElement("span");
      child.className = "bf-chip";
      child.textContent = "Nested";
      parent.append(child);
      const childStyle = getComputedStyle(child);
      const result = {
        parentStroke: getComputedStyle(parent).getPropertyValue("--bf-overlay-stroke-layer").trim(),
        childStroke: childStyle.getPropertyValue("--bf-overlay-stroke-layer").trim(),
        childSelection: childStyle.getPropertyValue("--bf-overlay-selection-layer").trim(),
        childFocus: childStyle.getPropertyValue("--bf-overlay-focus-layer").trim(),
        childElevation: childStyle.getPropertyValue("--bf-overlay-elevation-layer").trim()
      };
      child.remove();
      return result;
    });
    assert(nestedSlots.parentStroke.includes("magenta") && !nestedSlots.childStroke.includes("magenta") && [nestedSlots.childSelection, nestedSlots.childFocus, nestedSlots.childElevation].every(value => value === "0 0 0 0 transparent"), `Expected nested paint owners to reset every slot locally; got ${JSON.stringify(nestedSlots)}.`);

    await page.goto(`${origin}/demo/components/segmented-control.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await page.emulateMedia({ forcedColors: "active" });
    const active = page.locator(".bf-segmented-control-button.is-active");
    await active.focus();
    const forced = await active.evaluate(element => {
      const owner = getComputedStyle(element);
      const overlay = getComputedStyle(element, "::after");
      const probe = document.createElement("span");
      probe.style.cssText = "background-color: SelectedItem; color: SelectedItemText; position: absolute;";
      element.append(probe);
      const system = { fill: getComputedStyle(probe).backgroundColor, text: getComputedStyle(probe).color };
      probe.remove();
      const focused = {
        system,
        focusOutlineStyle: overlay.outlineStyle,
        focusOutlineWidth: Number.parseFloat(overlay.outlineWidth),
        focusOutlineOffset: Number.parseFloat(overlay.outlineOffset),
        focusOutlineColor: overlay.outlineColor,
        focusSelectionWidth: Number.parseFloat(overlay.borderBlockEndWidth),
        ownerOutlineStyle: owner.outlineStyle,
        ownerPosition: owner.position,
        strokeShadow: overlay.boxShadow
      };
      element.blur();
      return {
        ...focused,
        boundaryOutlineStyle: overlay.outlineStyle,
        boundaryOutlineWidth: Number.parseFloat(overlay.outlineWidth),
        selectionBorderStyle: overlay.borderBlockEndStyle,
        selectionBorderWidth: Number.parseFloat(overlay.borderBlockEndWidth)
      };
    });
    // Selection is the system selection pair, not an edge mark (owner,
    // 2026-11-28). SP-17: while focused, the 2px inset ring replaces the
    // boundary on the overlay, in SelectedItemText so it contrasts with the fill.
    assert(forced.focusOutlineStyle === "solid" && forced.focusOutlineWidth === 2 && forced.focusOutlineOffset === -2 && forced.focusOutlineColor === forced.system.text && forced.focusSelectionWidth === 0 && forced.ownerOutlineStyle === "none" && forced.ownerPosition === "relative" && forced.strokeShadow === "none" && forced.boundaryOutlineStyle === "solid" && forced.boundaryOutlineWidth > 0 && forced.boundaryOutlineWidth < 2 && forced.selectionBorderWidth === 0, `Expected forced colors to expose the system boundary, no selected edge, and an inset SelectedItemText keyboard ring while focused; got ${JSON.stringify(forced)}.`);
    await active.blur();
    const forcedSelected = await active.evaluate(element => ({
      background: getComputedStyle(element).backgroundColor,
      color: getComputedStyle(element).color,
      outlineStyle: getComputedStyle(element).outlineStyle
    }));
    assert(forcedSelected.background === forced.system.fill && forcedSelected.color === forced.system.text && forcedSelected.outlineStyle === "none", `Expected the unfocused selected leaf to paint the forced-colors selection pair without a focus outline; got ${JSON.stringify({ forcedSelected, system: forced.system })}.`);
    await page.emulateMedia({ forcedColors: "none" });
  } finally {
    await page.close();
    await browser.close();
  }
}

async function verifySurfacePaintOwners(origin: string): Promise<void> {
  const browser = await openBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const cases = [
    { route: "/demo/components/contextual-menu.html", selector: ".bf-contextual-menu-dropdown", forcedSide: "outline" },
    { route: "/demo/components/contextual-menu.html", selector: ".bf-contextual-menu-group + .bf-contextual-menu-group", forcedSide: "blockStart" },
    { route: "/demo/components/tooltip.html", selector: ".bf-tooltip.is-detached .bf-tooltip-message", forcedSide: "outline" },
    { route: "/demo/components/modal.html", selector: ".bf-modal-dialog", forcedSide: "outline" },
    { route: "/demo/components/modal.html", selector: ".bf-modal-header", forcedSide: "blockEnd" },
    { route: "/demo/components/modal.html", selector: ".bf-modal-footer", forcedSide: "blockStart" },
    { route: "/demo/components/code-snippet.html", selector: ".bf-code-snippet.is-bordered", forcedSide: "outline" },
    { route: "/demo/components/code-snippet.html", selector: ".bf-code-snippet-header", forcedSide: "blockEnd" },
    { route: "/demo/components/code-snippet.html", selector: ".bf-code-snippet-header.is-stacked .bf-code-snippet-dropdowns", forcedSide: "blockStart" },
    { route: "/demo/components/search-and-filter.html", selector: ".bf-search-and-filter-panel[aria-hidden='false']", forcedSide: "attachedPanel" },
    { route: "/demo/components/search-and-filter.html", selector: ".bf-filter-panel-section:not(:last-child)", forcedSide: "blockEnd" },
    { route: "/demo/components/search-box.html", selector: ".bf-search-box-button", forcedSide: "inlineStart" },
    { route: "/demo/components/notice.html", selector: ".bf-notice", forcedSide: "inlineStart" },
    { route: "/demo/components/notification.html", selector: ".bf-notification:not(.is-borderless)", forcedSide: "outline" },
    { route: "/demo/components/notification.html", selector: ".bf-notification-meta", forcedSide: "blockStart" },
    { route: "/demo/components/application-layout.html", selector: ".bf-main .bf-panel-footer", forcedSide: "blockStart" },
    { route: "/demo/components/application-layout.html", selector: ".bf-navigation-drawer", forcedSide: "inlineEnd" },
    { route: "/demo/components/application-layout.html", selector: ".bf-aside.is-pinned", forcedSide: "inlineStart" },
    { route: "/demo/components/table.html", selector: ".bf-table tbody tr:not(:last-child) td", forcedSide: "blockEnd", widthVariable: "--bf-table-row-border-size" },
    { route: "/demo/components/table-mobile-card.html", selector: ".table-demo-narrow .bf-table.is-mobile-card > tbody > tr", forcedSide: "outline" },
    { route: "/demo/components/list.html", selector: ".bf-list.is-divided > li + li", forcedSide: "blockStart" },
    { route: "/demo/components/tabs.html", selector: ".bf-tabs-list", forcedSide: "blockEnd" },
    { route: "/demo/components/tabs.html", selector: ".bf-tabs-link[aria-selected='true']", forcedSide: "blockEnd", widthVariable: "--bf-bar-thickness" },
    { route: "/demo/components/inline-options.html", selector: ".bf-inline-options", forcedSide: "blockEnd" },
    { route: "/demo/components/cta-block.html", selector: ".bf-cta-block.is-bordered", forcedSide: "blockStart" },
    { route: "/demo/components/hero.html", selector: ".bf-hero:not(.is-borderless)", forcedSide: "blockStart" }
  ] as const;

  try {
    for (const testCase of cases) {
      await page.emulateMedia({ forcedColors: "none" });
      await page.goto(`${origin}${testCase.route}`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      const owner = page.locator(testCase.selector).first();
      await owner.scrollIntoViewIfNeeded();
      const widthVariable = "widthVariable" in testCase ? testCase.widthVariable : "--bf-stroke-width";
      const normal = await owner.evaluate((element, localWidthVariable) => {
        const node = element as HTMLElement;
        const ownerStyle = getComputedStyle(node);
        const overlay = getComputedStyle(node, "::after");
        const before = node.getBoundingClientRect();
        const overlayBoxShadow = overlay.boxShadow;
        const overlayBoxSizing = overlay.boxSizing;
        const overlayContent = overlay.content;
        const overlayInset = overlay.inset;
        const overlayPointerEvents = overlay.pointerEvents;
        const overlayPosition = overlay.position;
        const overlayZIndex = overlay.zIndex;
        node.style.setProperty(localWidthVariable, "6px");
        const after = node.getBoundingClientRect();
        const widenedOverlay = getComputedStyle(node, "::after");
        const result = {
          before: { height: before.height, width: before.width },
          after: { height: after.height, width: after.width },
          borderWidths: [ownerStyle.borderBlockStartWidth, ownerStyle.borderBlockEndWidth, ownerStyle.borderInlineStartWidth, ownerStyle.borderInlineEndWidth].map(Number.parseFloat),
          isolation: ownerStyle.isolation,
          overlayBoxShadow,
          overlayBoxSizing,
          overlayContent,
          overlayInset,
          overlayPointerEvents,
          overlayPosition,
          overlayZIndex,
          widenedOverlayBoxShadow: widenedOverlay.boxShadow
        };
        node.style.removeProperty(localWidthVariable);
        return result;
      }, widthVariable);
      assert(normal.borderWidths.every(width => width === 0), `Expected ${testCase.selector} to use zero layout borders; got ${JSON.stringify(normal)}.`);
      assert(normal.isolation === "auto" && normal.overlayZIndex === "auto", `Expected ${testCase.selector} paint to add no isolation or overlay stacking index; got ${JSON.stringify(normal)}.`);
      assert(normal.overlayBoxShadow !== "none" && normal.widenedOverlayBoxShadow !== normal.overlayBoxShadow, `Expected ${testCase.selector} to paint its boundary from the local stroke-width slot; got ${JSON.stringify(normal)}.`);
      assert(normal.overlayBoxSizing === "border-box" && normal.overlayContent === '\"\"' && normal.overlayInset === "0px" && normal.overlayPointerEvents === "none" && normal.overlayPosition === "absolute", `Expected ${testCase.selector}::after to be the exact pointer-transparent paint owner; got ${JSON.stringify(normal)}.`);
      assert(normal.before.width === normal.after.width && normal.before.height === normal.after.height, `Expected ${testCase.selector} occupied geometry to be independent of paint width; got ${JSON.stringify(normal)}.`);

      await page.emulateMedia({ forcedColors: "active" });
      const forced = await owner.evaluate((element, forcedSide) => {
        const overlay = getComputedStyle(element, "::after");
        return {
          forcedSide,
          outlineStyle: overlay.outlineStyle,
          outlineWidth: Number.parseFloat(overlay.outlineWidth),
          blockStartStyle: overlay.borderBlockStartStyle,
          blockStartWidth: Number.parseFloat(overlay.borderBlockStartWidth),
          blockEndStyle: overlay.borderBlockEndStyle,
          blockEndWidth: Number.parseFloat(overlay.borderBlockEndWidth),
          inlineStartStyle: overlay.borderInlineStartStyle,
          inlineStartWidth: Number.parseFloat(overlay.borderInlineStartWidth),
          inlineEndStyle: overlay.borderInlineEndStyle,
          inlineEndWidth: Number.parseFloat(overlay.borderInlineEndWidth),
          shadow: overlay.boxShadow
        };
      }, testCase.forcedSide);
      if (testCase.forcedSide === "outline") {
        assert(forced.outlineStyle === "solid" && forced.outlineWidth > 0, `Expected ${testCase.selector} to retain a real forced-colors boundary; got ${JSON.stringify(forced)}.`);
      } else if (testCase.forcedSide === "blockStart") {
        assert(forced.blockStartStyle === "solid" && forced.blockStartWidth > 0, `Expected ${testCase.selector} to retain its block-start forced-colors boundary; got ${JSON.stringify(forced)}.`);
      } else if (testCase.forcedSide === "blockEnd") {
        assert(forced.blockEndStyle === "solid" && forced.blockEndWidth > 0, `Expected ${testCase.selector} to retain its block-end forced-colors boundary; got ${JSON.stringify(forced)}.`);
      } else if (testCase.forcedSide === "inlineStart") {
        assert(forced.inlineStartStyle === "solid" && forced.inlineStartWidth > 0, `Expected ${testCase.selector} to retain its inline-start forced-colors boundary; got ${JSON.stringify(forced)}.`);
      } else if (testCase.forcedSide === "inlineEnd") {
        assert(forced.inlineEndStyle === "solid" && forced.inlineEndWidth > 0, `Expected ${testCase.selector} to retain its inline-end forced-colors boundary; got ${JSON.stringify(forced)}.`);
      } else if (testCase.forcedSide === "attachedPanel") {
        assert(forced.blockStartWidth === 0 && forced.blockEndStyle === "solid" && forced.blockEndWidth > 0 && forced.inlineStartStyle === "solid" && forced.inlineStartWidth > 0 && forced.inlineEndStyle === "solid" && forced.inlineEndWidth > 0, `Expected attached SearchAndFilter paint to retain exactly three forced-colors edges; got ${JSON.stringify(forced)}.`);
      }
      assert(forced.shadow === "none", `Expected ${testCase.selector} forced-colors paint to use system borders/outlines rather than shadows; got ${JSON.stringify(forced)}.`);
    }

    await page.emulateMedia({ forcedColors: "none" });

    await page.goto(`${origin}/demo/components/table.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const tableTierSelect = page.getByLabel("Tier", { exact: true });
    for (const tier of ["editorial", "documentation", "app", "os"] as const) {
      await tableTierSelect.selectOption(tier);
      await page.waitForSelector(`body.bf-tier-${tier}`);
      const rawTable = await page.evaluate(() => {
        const owner = document.createElement("div");
        owner.style.position = "relative";
        owner.innerHTML = "<table><thead><tr><th>Raw heading</th></tr></thead><tbody><tr><td><span style='position:absolute'>Raw popup</span>Clipped raw cell copy</td></tr><tr><td>Last row</td></tr></tbody></table>";
        document.body.append(owner);
        const heading = owner.querySelector<HTMLElement>("th");
        const cell = owner.querySelector<HTMLElement>("td");
        const probe = owner.querySelector<HTMLElement>("span");
        if (!heading || !cell || !probe) throw new Error("Missing raw table probes.");
        const cellRect = cell.getBoundingClientRect();
        const result = {
          cellHeight: cellRect.height,
          cellPosition: getComputedStyle(cell).position,
          headingShadow: getComputedStyle(heading).boxShadow,
          offsetParentIsOwner: probe.offsetParent === owner,
          overflow: getComputedStyle(cell).overflow,
          rowShadow: getComputedStyle(cell).boxShadow,
          textOverflow: getComputedStyle(cell).textOverflow
        };
        owner.dataset.rawTableProbe = "";
        return result;
      });
      assert(rawTable.cellPosition === "static" && rawTable.offsetParentIsOwner && rawTable.overflow === "hidden" && rawTable.textOverflow === "ellipsis" && rawTable.headingShadow !== "none" && rawTable.rowShadow !== "none", `Expected ${tier} raw tables to preserve clipping and row paint without becoming containing blocks; got ${JSON.stringify(rawTable)}.`);
      await page.emulateMedia({ forcedColors: "active" });
      const rawForced = await page.locator("[data-raw-table-probe] tbody tr:first-child td").evaluate(element => ({
        height: element.getBoundingClientRect().height,
        outlineStyle: getComputedStyle(element).outlineStyle,
        outlineWidth: Number.parseFloat(getComputedStyle(element).outlineWidth),
        position: getComputedStyle(element).position
      }));
      assert(rawForced.outlineStyle === "solid" && rawForced.outlineWidth > 0 && Math.abs(rawForced.height - rawTable.cellHeight) <= 0.1 && rawForced.position === "static", `Expected ${tier} raw table forced-colors fallback to preserve geometry and positioning while painting the documented all-sided system outline; got ${JSON.stringify(rawForced)}.`);
      await page.emulateMedia({ forcedColors: "none" });
      await page.locator("[data-raw-table-probe]").evaluate(element => element.remove());
      const bfCellContainment = await page.locator(".bf-table-scroll > .bf-table tbody tr:first-child td:first-child").evaluate(cell => {
        const node = cell as HTMLElement;
        const probe = document.createElement("span");
        probe.textContent = "Bounded BF absolute probe";
        probe.style.cssText = "position:absolute;inset-block-start:100%;inset-inline-start:0;z-index:20";
        node.append(probe);
        const cellRect = node.getBoundingClientRect();
        const probeRect = probe.getBoundingClientRect();
        const hit = document.elementFromPoint(probeRect.left + 1, cellRect.bottom + 1);
        const result = {
          clippedBelowCell: hit !== probe,
          offsetParentIsCell: probe.offsetParent === node,
          overflow: getComputedStyle(node).overflow,
          position: getComputedStyle(node).position
        };
        probe.remove();
        return result;
      });
      assert(bfCellContainment.position === "relative" && bfCellContainment.overflow === "hidden" && bfCellContainment.offsetParentIsCell && bfCellContainment.clippedBelowCell, `Expected ${tier} arbitrary absolute descendants in explicit BF cells to retain the bounded overlay-owner containment contract; got ${JSON.stringify(bfCellContainment)}.`);
      const breaker = page.locator("[data-table-popup-breaker]");
      const toggle = breaker.locator(".bf-contextual-menu-toggle");
      const closedOverflow = await breaker.evaluate(element => getComputedStyle(element.querySelector<HTMLElement>("td:has(.bf-contextual-menu)")!).overflow);
      assert(closedOverflow === "hidden", `Expected ${tier} a cell whose contextual menu is closed to keep clipping its content; got ${closedOverflow}.`);
      await toggle.click();
      await page.waitForSelector("[data-table-popup-breaker] .bf-contextual-menu-dropdown[aria-hidden='false']");
      const popupGeometry = await breaker.evaluate(element => {
        const cells = Array.from(element.querySelectorAll<HTMLElement>("th, td"));
        const rows = Array.from(element.querySelectorAll<HTMLElement>("tr"));
        const popupCell = element.querySelector<HTMLElement>("td:has(.bf-contextual-menu)");
        const popup = element.querySelector<HTMLElement>(".bf-contextual-menu-dropdown");
        const action = element.querySelector<HTMLElement>("[data-table-popup-action]");
        if (!popupCell || !popup || !action) throw new Error("Missing the real table popup breaker.");
        const cellRect = popupCell.getBoundingClientRect();
        const popupRect = popup.getBoundingClientRect();
        const actionRect = action.getBoundingClientRect();
        const hit = document.elementFromPoint(actionRect.left + (actionRect.width / 2), Math.min(actionRect.bottom - 1, Math.max(cellRect.bottom + 1, actionRect.top + 1)));
        return {
          cellOverflow: getComputedStyle(popupCell).overflow,
          cellPositions: cells.map(cell => getComputedStyle(cell).position),
          crossesCell: popupRect.bottom > cellRect.bottom + 1,
          hitAction: hit?.closest("[data-table-popup-action]") === action,
          popupVisible: getComputedStyle(popup).display !== "none" && getComputedStyle(popup).visibility === "visible",
          rowPositions: rows.map(row => getComputedStyle(row).position)
        };
      });
      assert(popupGeometry.cellPositions.every(position => position === "relative") && popupGeometry.rowPositions.every(position => position === "static"), `Expected ${tier} BF row rules to remain cell-owned without broadening containing blocks to raw tables or rows; got ${JSON.stringify(popupGeometry)}.`);
      assert(popupGeometry.cellOverflow === "visible" && popupGeometry.crossesCell && popupGeometry.popupVisible && popupGeometry.hitAction, `Expected ${tier} real contextual-menu paint and input to escape its table cell; got ${JSON.stringify(popupGeometry)}.`);
      await breaker.locator("[data-table-popup-action]").click();
      assert(await breaker.locator(".bf-contextual-menu-dropdown").getAttribute("aria-hidden") === "true", `Expected ${tier} the real table popup action to route and close through BF initialization.`);
    }

    await page.goto(`${origin}/demo/components/form-atlas.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const fieldTierSelect = page.getByLabel("Tier", { exact: true });
    for (const tier of ["editorial", "documentation", "app", "os"] as const) {
      await fieldTierSelect.selectOption(tier);
      await page.waitForSelector(`body.bf-tier-${tier}`);
      const nativeCompatibility = await page.locator("[data-native-field-compatibility]").evaluate(element => {
        const bare = [
          element.querySelector<HTMLInputElement>("input[aria-label='Bare compatibility input']"),
          element.querySelector<HTMLInputElement>("input[aria-label='Bare default compatibility input']"),
          element.querySelector<HTMLSelectElement>("select[aria-label='Bare compatibility select']"),
          element.querySelector<HTMLTextAreaElement>("textarea[aria-label='Bare compatibility textarea']")
        ];
        const wrapped = [
          element.querySelector<HTMLInputElement>("input[aria-label='Wrapped compatibility input']"),
          element.querySelector<HTMLSelectElement>("select[aria-label='Wrapped compatibility select']"),
          element.querySelector<HTMLTextAreaElement>("textarea[aria-label='Wrapped compatibility textarea']")
        ];
        const owners = Array.from(element.querySelectorAll<HTMLElement>(".bf-field-boundary"));
        const validation = element.querySelector<HTMLInputElement>("input[aria-label='Bare compatibility validation input']");
        if (bare.some(field => !field) || wrapped.some(field => !field) || owners.length !== 3 || !validation) {
          throw new Error("Missing native-field compatibility fixtures.");
        }
        const validationProbe = document.createElement("i");
        validationProbe.style.color = getComputedStyle(validation).getPropertyValue("--bf-native-field-stroke-color").trim();
        element.append(validationProbe);
        const validationResolvedColor = getComputedStyle(validationProbe).color;
        validationProbe.remove();
        return {
          bare: bare.map(field => {
            const style = getComputedStyle(field as HTMLElement);
            return {
              borderWidths: [style.borderBlockStartWidth, style.borderBlockEndWidth, style.borderInlineStartWidth, style.borderInlineEndWidth],
              height: (field as HTMLElement).getBoundingClientRect().height,
              marginBlockEnd: Number.parseFloat(style.marginBlockEnd),
              width: (field as HTMLElement).getBoundingClientRect().width,
              shadow: style.boxShadow
            };
          }),
          owners: owners.map(owner => ({
            height: owner.getBoundingClientRect().height,
            marginBlockEnd: Number.parseFloat(getComputedStyle(owner).marginBlockEnd),
            shadow: getComputedStyle(owner, "::after").boxShadow
          })),
          validationColor: getComputedStyle(validation).getPropertyValue("--bf-native-field-stroke-color").trim(),
          validationResolvedColor,
          validationShadow: getComputedStyle(validation).boxShadow,
          wrapped: wrapped.map(field => getComputedStyle(field as HTMLElement).boxShadow)
        };
      });
      assert(nativeCompatibility.bare.every(field => field.borderWidths.every(width => width === "0px") && field.shadow !== "none"), `Expected ${tier} bare input/select/textarea compatibility boundaries to self-paint without layout borders: ${JSON.stringify(nativeCompatibility)}.`);
      assert(nativeCompatibility.wrapped.every(shadow => shadow === "none") && nativeCompatibility.owners.every(owner => owner.shadow !== "none"), `Expected ${tier} wrapped fields to paint exactly once on bf-field-boundary: ${JSON.stringify(nativeCompatibility)}.`);
      assert(nativeCompatibility.bare.slice(0, 3).every(field => field.marginBlockEnd > 0 && Math.abs((field.height + field.marginBlockEnd) - (nativeCompatibility.owners[0].height + nativeCompatibility.owners[0].marginBlockEnd)) <= 0.1), `Expected ${tier} bare single-line fields to preserve the wrapped field's occupied row and trailing compensation: ${JSON.stringify(nativeCompatibility)}.`);
      assert(nativeCompatibility.validationColor !== "" && nativeCompatibility.validationShadow.includes(nativeCompatibility.validationResolvedColor), `Expected ${tier} bare validation paint to use the validation stroke colour: ${JSON.stringify(nativeCompatibility)}.`);

      await page.emulateMedia({ forcedColors: "active" });
      const forcedCompatibility = await page.locator("[data-native-field-compatibility]").evaluate(element => {
        const bare = Array.from(element.querySelectorAll<HTMLElement>("input[aria-label^='Bare compatibility'], input[aria-label='Bare default compatibility input'], select[aria-label='Bare compatibility select'], textarea[aria-label='Bare compatibility textarea']"));
        const wrapped = Array.from(element.querySelectorAll<HTMLElement>(".bf-field-boundary > input, .bf-field-boundary > select, .bf-field-boundary > textarea"));
        const owners = Array.from(element.querySelectorAll<HTMLElement>(".bf-field-boundary"));
        return {
          bare: bare.map(field => {
            const style = getComputedStyle(field);
            const painted = { height: field.getBoundingClientRect().height, width: field.getBoundingClientRect().width };
            field.style.outline = "none";
            const unpainted = { height: field.getBoundingClientRect().height, width: field.getBoundingClientRect().width };
            field.style.removeProperty("outline");
            return {
              borderWidths: [style.borderBlockStartWidth, style.borderBlockEndWidth, style.borderInlineStartWidth, style.borderInlineEndWidth].map(Number.parseFloat),
              height: painted.height,
              noOutlineHeight: unpainted.height,
              noOutlineWidth: unpainted.width,
              outlineOffset: Number.parseFloat(style.outlineOffset),
              outlineStyle: style.outlineStyle,
              outlineWidth: Number.parseFloat(style.outlineWidth),
              shadow: style.boxShadow,
              width: painted.width
            };
          }),
          owners: owners.map(owner => {
            const overlay = getComputedStyle(owner, "::after");
            return { blockEndStyle: overlay.borderBlockEndStyle, blockEndWidth: Number.parseFloat(overlay.borderBlockEndWidth) };
          }),
          wrapped: wrapped.map(field => Number.parseFloat(getComputedStyle(field).borderBlockEndWidth))
        };
      });
      assert(forcedCompatibility.bare.every(field => field.borderWidths.every(width => width === 0) && field.outlineStyle === "solid" && field.outlineWidth > 0 && field.outlineOffset < 0 && field.shadow === "none"), `Expected ${tier} bare native fields to retain an inset forced-colours boundary with zero layout borders: ${JSON.stringify(forcedCompatibility)}.`);
      assert(forcedCompatibility.bare.every(field => Math.abs(field.width - field.noOutlineWidth) <= 0.01 && Math.abs(field.height - field.noOutlineHeight) <= 0.01), `Expected ${tier} forced-colours fallback paint not to change bare native-field geometry: ${JSON.stringify(forcedCompatibility.bare)}.`);
      assert(forcedCompatibility.wrapped.every(width => width === 0) && forcedCompatibility.owners.every(owner => owner.blockEndStyle === "solid" && owner.blockEndWidth > 0), `Expected ${tier} wrapped fields to keep forced-colours paint solely on bf-field-boundary: ${JSON.stringify(forcedCompatibility)}.`);
      await page.emulateMedia({ forcedColors: "none" });
    }
    await fieldTierSelect.selectOption("documentation");
    await page.waitForFunction(() => document.body.dataset.bfTier === "documentation" && document.querySelector("link[data-bundle-tier]")?.getAttribute("data-bundle-tier") === "documentation");
    for (const width of [820, 390, 820]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForFunction(() => {
        const list = document.querySelector<HTMLElement>(".bf-tabs.is-equal .bf-tabs-list");
        if (!list || !list.style.getPropertyValue("--bf-tabs-equal-closure")) return false;
        const probe = document.createElement("i");
        probe.style.cssText = "position:absolute;block-size:var(--bf-baseline);";
        list.append(probe);
        const baseline = probe.getBoundingClientRect().height;
        probe.remove();
        const height = list.getBoundingClientRect().height;
        const closure = Number.parseFloat(getComputedStyle(list).marginBlockEnd);
        return baseline > 0 && Math.abs(closure - ((baseline - (height % baseline)) % baseline)) <= 0.15;
      });
    }
    await fieldTierSelect.selectOption("os");
    await page.waitForFunction(() => document.body.dataset.bfTier === "os" && document.querySelector("link[data-bundle-tier]")?.getAttribute("data-bundle-tier") === "os");
    const fieldset = page.locator("[data-fieldset-paint-owner]");
    const fieldsetNormal = await fieldset.evaluate(element => {
      const node = element as HTMLElement;
      const before = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const legend = node.querySelector<HTMLElement>("legend");
      const filled = node.querySelector<HTMLElement>(".bf-stack");
      node.style.setProperty("--bf-border-width", "6px");
      const after = node.getBoundingClientRect();
      const widenedShadow = getComputedStyle(node).boxShadow;
      node.style.removeProperty("--bf-border-width");
      return {
        before: { width: before.width, height: before.height },
        after: { width: after.width, height: after.height },
        borderWidths: [style.borderBlockStartWidth, style.borderBlockEndWidth, style.borderInlineStartWidth, style.borderInlineEndWidth].map(Number.parseFloat),
        filledBackground: filled ? getComputedStyle(filled).backgroundColor : "",
        legendBackground: legend ? getComputedStyle(legend).backgroundColor : "",
        shadow: style.boxShadow,
        widenedShadow
      };
    });
    assert(fieldsetNormal.borderWidths.every(width => width === 0) && fieldsetNormal.shadow !== "none" && fieldsetNormal.widenedShadow !== fieldsetNormal.shadow && fieldsetNormal.before.width === fieldsetNormal.after.width && fieldsetNormal.before.height === fieldsetNormal.after.height, `Expected the named fieldset/legend anatomy to self-paint without layout geometry; got ${JSON.stringify(fieldsetNormal)}.`);
    assert(fieldsetNormal.legendBackground !== "rgba(0, 0, 0, 0)" && fieldsetNormal.filledBackground !== "rgba(0, 0, 0, 0)", `Expected the legend and filled-child specimen to exercise the fieldset's below-content paint order; got ${JSON.stringify(fieldsetNormal)}.`);
    const markerGeometry = await page.locator("main.bf-page").evaluate(element => {
      const selectors = [".bf-checkbox-label", ".bf-radio-label", ".bf-switch-slider"];
      return selectors.map(selector => {
        const marker = element.querySelector<HTMLElement>(selector);
        if (!marker) throw new Error(`Missing marker specimen ${selector}.`);
        const before = getComputedStyle(marker, "::before");
        const initial = { width: Number.parseFloat(before.width), height: Number.parseFloat(before.height) };
        const initialBorders = [before.borderBlockStartWidth, before.borderBlockEndWidth, before.borderInlineStartWidth, before.borderInlineEndWidth].map(Number.parseFloat);
        const initialShadow = before.boxShadow;
        marker.style.setProperty("--bf-border-width", "6px");
        const widened = getComputedStyle(marker, "::before");
        const result = {
          selector,
          initial,
          widened: { width: Number.parseFloat(widened.width), height: Number.parseFloat(widened.height) },
          borders: initialBorders,
          shadow: initialShadow,
          widenedShadow: widened.boxShadow
        };
        marker.style.removeProperty("--bf-border-width");
        return result;
      });
    });
    assert(markerGeometry.every(marker => marker.borders.every(width => width === 0) && marker.shadow !== "none" && marker.widenedShadow !== marker.shadow && marker.initial.width === marker.widened.width && marker.initial.height === marker.widened.height), `Expected checkbox, radio, and switch marker frames to self-paint without changing their native slots; got ${JSON.stringify(markerGeometry)}.`);
    await page.emulateMedia({ forcedColors: "active" });
    const fieldsetForced = await fieldset.evaluate(element => {
      const style = getComputedStyle(element);
      return { shadow: style.boxShadow, outlineStyle: style.outlineStyle, outlineWidth: Number.parseFloat(style.outlineWidth) };
    });
    assert(fieldsetForced.shadow === "none" && fieldsetForced.outlineStyle === "solid" && fieldsetForced.outlineWidth > 0, `Expected the fieldset exception to use a real forced-colors outline; got ${JSON.stringify(fieldsetForced)}.`);
    const markersForced = await page.locator("main.bf-page").evaluate(element => [".bf-checkbox-label", ".bf-radio-label", ".bf-switch-slider"].map(selector => {
      const marker = element.querySelector<HTMLElement>(selector);
      if (!marker) throw new Error(`Missing forced-colors marker ${selector}.`);
      const style = getComputedStyle(marker, "::before");
      return { selector, borderWidth: Number.parseFloat(style.borderInlineStartWidth), outlineStyle: style.outlineStyle, outlineWidth: Number.parseFloat(style.outlineWidth), shadow: style.boxShadow };
    }));
    assert(markersForced.every(marker => marker.borderWidth === 0 && marker.outlineStyle === "solid" && marker.outlineWidth > 0 && marker.shadow === "none"), `Expected native marker exceptions to use inset all-sided system outlines without layout borders; got ${JSON.stringify(markersForced)}.`);
    await page.emulateMedia({ forcedColors: "none" });

    await page.goto(`${origin}/demo/components/code-snippet.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const dropdowns = page.locator(".bf-code-snippet-header.is-stacked .bf-code-snippet-dropdowns").first();
    await dropdowns.evaluate(element => {
      const first = element.querySelector<HTMLElement>(".bf-code-snippet-dropdown");
      if (!first) throw new Error("Missing code-snippet dropdown fixture.");
      const adjacent = first.cloneNode(true) as HTMLElement;
      adjacent.textContent = "Copy URL";
      element.append(adjacent);
    });
    const inlineDivider = await dropdowns.locator(".bf-code-snippet-dropdown + .bf-code-snippet-dropdown").evaluate(element => {
      const owner = getComputedStyle(element);
      const overlay = getComputedStyle(element, "::after");
      return {
        borderInlineStart: Number.parseFloat(owner.borderInlineStartWidth),
        shadow: overlay.boxShadow,
        pointerEvents: overlay.pointerEvents
      };
    });
    assert(inlineDivider.borderInlineStart === 0 && inlineDivider.shadow !== "none" && inlineDivider.pointerEvents === "none", `Expected adjacent code actions to retain an out-of-flow inline-start divider; got ${JSON.stringify(inlineDivider)}.`);
    const copiedBlock = page.locator(".bf-code-snippet-block.is-icon").first();
    const copiedState = await copiedBlock.evaluate(element => {
      const node = element as HTMLElement;
      const before = node.getBoundingClientRect();
      node.classList.add("is-copied");
      const after = node.getBoundingClientRect();
      const owner = getComputedStyle(node);
      const overlay = getComputedStyle(node, "::after");
      return {
        borderWidths: [owner.borderBlockStartWidth, owner.borderBlockEndWidth, owner.borderInlineStartWidth, owner.borderInlineEndWidth].map(Number.parseFloat),
        heightDelta: after.height - before.height,
        overlayPointerEvents: overlay.pointerEvents,
        overlayShadow: overlay.boxShadow,
        widthDelta: after.width - before.width
      };
    });
    assert(copiedState.borderWidths.every(width => width === 0) && copiedState.heightDelta === 0 && copiedState.widthDelta === 0 && copiedState.overlayPointerEvents === "none" && copiedState.overlayShadow !== "none", `Expected copied CodeSnippet state to paint without changing its occupied box or click target; got ${JSON.stringify(copiedState)}.`);
    const rtlInlineDividerShadow = await dropdowns.evaluate(element => {
      element.setAttribute("dir", "rtl");
      const adjacent = element.querySelector<HTMLElement>(".bf-code-snippet-dropdown + .bf-code-snippet-dropdown");
      return adjacent ? getComputedStyle(adjacent, "::after").boxShadow : "none";
    });
    assert(rtlInlineDividerShadow.includes("-1px 0px 0px"), `Expected a locally nested RTL code-action divider to paint on logical inline-start; got ${rtlInlineDividerShadow}.`);

    await page.goto(`${origin}/demo/components/search-box.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const searchBox = page.locator(".bf-search-box").first();
    await searchBox.evaluate(element => element.setAttribute("dir", "rtl"));
    const rtlSearchShadow = await searchBox.locator(".bf-search-box-button").evaluate(element => getComputedStyle(element, "::after").boxShadow);
    assert(rtlSearchShadow.includes("-1px 0px 0px"), `Expected a locally nested RTL SearchBox action divider to paint on logical inline-start; got ${rtlSearchShadow}.`);
    await page.emulateMedia({ forcedColors: "active" });
    const rtlSearchForced = await searchBox.locator(".bf-search-box-button").evaluate(element => {
      const overlay = getComputedStyle(element, "::after");
      return {
        left: Number.parseFloat(overlay.borderLeftWidth),
        right: Number.parseFloat(overlay.borderRightWidth)
      };
    });
    assert(rtlSearchForced.right > 0 && rtlSearchForced.left === 0, `Expected a locally nested RTL SearchBox separator to use the physical right forced-colors edge; got ${JSON.stringify(rtlSearchForced)}.`);
    await page.emulateMedia({ forcedColors: "none" });

    const interactions = [
      { route: "/demo/components/contextual-menu.html", selector: ".bf-contextual-menu-link" },
      { route: "/demo/components/modal.html", selector: ".bf-modal-close" },
      { route: "/demo/components/code-snippet.html", selector: ".bf-code-snippet-dropdown" },
      { route: "/demo/components/search-and-filter.html", selector: ".bf-search-and-filter-panel[aria-hidden='false'] .bf-chip" },
      { route: "/demo/components/search-box.html", selector: ".bf-search-box-button" },
      { route: "/demo/components/application-layout.html", selector: ".bf-main .bf-panel-footer a" }
    ] as const;
    for (const interaction of interactions) {
      await page.goto(`${origin}${interaction.route}`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      const target = page.locator(interaction.selector).first();
      await target.scrollIntoViewIfNeeded();
      await target.evaluate(element => {
        (element as HTMLElement).dataset.surfacePointerRoute = "pending";
        element.addEventListener("click", () => {
          (element as HTMLElement).dataset.surfacePointerRoute = "routed";
        }, { once: true });
      });
      await target.click();
      const clicked = await target.getAttribute("data-surface-pointer-route") === "routed";
      assert(clicked, `Expected ${interaction.selector} interaction to route through the pointer-transparent surface overlay.`);
    }
  } finally {
    await page.close();
    await browser.close();
  }
}

async function verifyTooltipPaintBounds(origin: string): Promise<void> {
  const browser = await openBrowser();
  const viewports = [
    { label: "desktop", width: 1100, height: 800 },
    { label: "mobile", width: 390, height: 844 }
  ] as const;

  try {
    for (const viewport of viewports) {
      const page = await browser.newPage({ viewport });
      await page.goto(`${origin}/demo/components/tooltip.html`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      const tierSelect = page.getByLabel("Tier", { exact: true });
      for (const tier of ["editorial", "documentation", "app", "os"] as const) {
        await tierSelect.selectOption(tier);
        await page.waitForSelector(`body.bf-tier-${tier}`);
        const detached = page.locator(".bf-tooltip.is-detached .bf-tooltip-message");
        const positionedOwner = page.locator("[data-tooltip-positioned]");
        const positionedTrigger = positionedOwner.locator(".bf-button");
        const positioned = positionedOwner.locator(".bf-tooltip-message");
        await page.mouse.move(0, viewport.height - 1);
        await positionedTrigger.focus();
        await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-tooltip-positioned] .bf-tooltip-message") as Element).visibility === "visible");

        for (const mode of ["normal", "forced"] as const) {
          await page.emulateMedia({ forcedColors: mode === "forced" ? "active" : "none" });
          const geometry = await page.evaluate(`(() => {
            const read = selector => {
              const element = document.querySelector(selector);
              if (!element) throw new Error("Missing tooltip message " + selector + ".");
              const rect = element.getBoundingClientRect();
              const overlay = getComputedStyle(element, "::after");
              return {
                height: rect.height,
                left: rect.left,
                overlayPointerEvents: overlay.pointerEvents,
                overlayPosition: overlay.position,
                position: getComputedStyle(element).position,
                top: rect.top,
                visibility: getComputedStyle(element).visibility,
                width: rect.width
              };
            };
            return {
              detached: read(".bf-tooltip.is-detached .bf-tooltip-message"),
              positioned: read("[data-tooltip-positioned] .bf-tooltip-message"),
              viewportWidth: window.innerWidth
            };
          })()`);
          const detachedOverlay = await readPseudoBorderBox(page, ".bf-tooltip.is-detached .bf-tooltip-message", "after");
          const positionedOverlay = await readPseudoBorderBox(page, "[data-tooltip-positioned] .bf-tooltip-message", "after");
          const matchesOwner = (owner: typeof geometry.detached, overlay: typeof detachedOverlay) =>
            Math.abs(owner.left - overlay.left) <= 0.1 && Math.abs(owner.top - overlay.top) <= 0.1 && Math.abs(owner.width - overlay.width) <= 0.1 && Math.abs(owner.height - overlay.height) <= 0.1;
          assert(geometry.viewportWidth === viewport.width, `Expected the ${tier}/${viewport.label} Tooltip breaker to use the real ${viewport.width}px viewport.`);
          assert(geometry.detached.position === "relative" && geometry.positioned.position === "absolute", `Expected ${tier}/${viewport.label}/${mode} detached Tooltip paint to establish its own anchor while positioned Tooltip placement remains absolute: ${JSON.stringify(geometry)}.`);
          assert(geometry.detached.visibility === "visible" && geometry.positioned.visibility === "visible", `Expected ${tier}/${viewport.label}/${mode} detached and focused positioned messages to remain visible.`);
          assert(geometry.detached.overlayPosition === "absolute" && geometry.positioned.overlayPosition === "absolute" && geometry.detached.overlayPointerEvents === "none" && geometry.positioned.overlayPointerEvents === "none", `Expected ${tier}/${viewport.label}/${mode} Tooltip paint to stay out of flow and pointer-transparent: ${JSON.stringify(geometry)}.`);
          assert(matchesOwner(geometry.detached, detachedOverlay) && matchesOwner(geometry.positioned, positionedOverlay), `Expected ${tier}/${viewport.label}/${mode} Tooltip overlay bounds to equal their actual message bounds: owners=${JSON.stringify(geometry)}, detached=${JSON.stringify(detachedOverlay)}, positioned=${JSON.stringify(positionedOverlay)}.`);
        }
        await page.emulateMedia({ forcedColors: "none" });
        await page.mouse.move(0, viewport.height - 1);
        await positionedTrigger.blur();
        await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-tooltip-positioned] .bf-tooltip-message") as Element).visibility === "hidden");
        await positionedTrigger.hover();
        await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-tooltip-positioned] .bf-tooltip-message") as Element).visibility === "visible");
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

async function verifyCardOverflowOwnership(origin: string): Promise<void> {
  const browser = await openBrowser();
  const viewports = [
    { label: "desktop", width: 1100, height: 800 },
    { label: "mobile", width: 390, height: 844 }
  ] as const;

  try {
    for (const viewport of viewports) {
      const page = await browser.newPage({ viewport });
      await page.goto(`${origin}/demo/components/cards.html`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      const tierSelect = page.getByLabel("Tier", { exact: true });
      for (const tier of ["editorial", "documentation", "app", "os"] as const) {
        await tierSelect.selectOption(tier);
        await page.waitForSelector(`body.bf-tier-${tier}`);
        const wideCard = page.locator("[data-card-wide-content]");
        const scrollOwner = wideCard.locator(".bf-card-scroll");
        const scrollGeometry = await scrollOwner.evaluate(element => {
          const node = element as HTMLElement;
          node.scrollLeft = node.scrollWidth;
          const card = node.closest<HTMLElement>(".bf-card");
          const popup = document.querySelector<HTMLElement>("[data-card-popup]");
          const cardRect = card?.getBoundingClientRect();
          const scrollRect = node.getBoundingClientRect();
          return {
            cardOverflow: card ? getComputedStyle(card).overflow : "missing",
            cardRect: cardRect ? { height: cardRect.height, width: cardRect.width } : null,
            clientWidth: node.clientWidth,
            documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            overflowX: getComputedStyle(node).overflowX,
            popupInsideScrollOwner: popup ? node.contains(popup) : true,
            scrollRect: { height: scrollRect.height, width: scrollRect.width },
            scrollLeft: node.scrollLeft,
            scrollWidth: node.scrollWidth,
            viewportWidth: window.innerWidth
          };
        });
        assert(scrollGeometry.viewportWidth === viewport.width && scrollGeometry.cardOverflow === "visible" && scrollGeometry.overflowX === "auto", `Expected ${tier}/${viewport.label} to use the real viewport with visible Card root overflow and an inner BF scroll owner; got ${JSON.stringify(scrollGeometry)}.`);
        assert(scrollGeometry.scrollWidth > scrollGeometry.clientWidth + 1 && scrollGeometry.scrollLeft > 0 && scrollGeometry.documentOverflow <= 1 && !scrollGeometry.popupInsideScrollOwner, `Expected ${tier}/${viewport.label} wide Card content to scroll internally without capturing the popup or widening the page; got ${JSON.stringify(scrollGeometry)}.`);

        await scrollOwner.evaluate(element => { (element as HTMLElement).scrollLeft = 0; });
        await scrollOwner.focus();
        await page.keyboard.press("ArrowRight");
        await page.waitForFunction(() => {
          const owner = document.querySelector<HTMLElement>("[data-card-wide-content] .bf-card-scroll");
          return owner && owner.scrollLeft > 0;
        });
        const keyboardScroll = await scrollOwner.evaluate(element => ({
          focused: document.activeElement === element,
          scrollLeft: (element as HTMLElement).scrollLeft
        }));
        assert(keyboardScroll.focused && keyboardScroll.scrollLeft > 0, `Expected ${tier}/${viewport.label} the documented tabindex Card scroll owner to retain focus and scroll with ArrowRight; got ${JSON.stringify(keyboardScroll)}.`);

        await page.emulateMedia({ forcedColors: "active" });
        const forcedGeometry = await scrollOwner.evaluate(element => {
          const node = element as HTMLElement;
          const card = node.closest<HTMLElement>(".bf-card");
          const cardRect = card?.getBoundingClientRect();
          const scrollRect = node.getBoundingClientRect();
          return {
            cardOverflow: card ? getComputedStyle(card).overflow : "missing",
            cardRect: cardRect ? { height: cardRect.height, width: cardRect.width } : null,
            overflowX: getComputedStyle(node).overflowX,
            scrollRect: { height: scrollRect.height, width: scrollRect.width }
          };
        });
        const sameSize = (before: { height: number; width: number } | null, after: { height: number; width: number } | null) =>
          Boolean(before && after && Math.abs(before.height - after.height) <= 0.1 && Math.abs(before.width - after.width) <= 0.1);
        assert(forcedGeometry.cardOverflow === "visible" && forcedGeometry.overflowX === "auto" && sameSize(scrollGeometry.cardRect, forcedGeometry.cardRect) && sameSize(scrollGeometry.scrollRect, forcedGeometry.scrollRect), `Expected ${tier}/${viewport.label} forced-colors paint to preserve Card/root scroll ownership and geometry; normal=${JSON.stringify(scrollGeometry)}, forced=${JSON.stringify(forcedGeometry)}.`);
        await page.emulateMedia({ forcedColors: "none" });

        const popupCard = page.locator("[data-card-popup-owner]").locator("xpath=ancestor::article[contains(@class,'bf-card')]");
        const popup = page.locator("[data-card-popup]");
        const popupAction = popup.locator(".bf-contextual-menu-link").last();
        await popupCard.scrollIntoViewIfNeeded();
        const popupGeometry = await popupAction.evaluate(action => {
          const popup = action.closest<HTMLElement>("[data-card-popup]");
          const card = action.closest<HTMLElement>(".bf-card");
          if (!popup || !card) throw new Error("Missing Card popup geometry.");
          const popupRect = popup.getBoundingClientRect();
          const cardRect = card.getBoundingClientRect();
          const actionRect = (action as HTMLElement).getBoundingClientRect();
          const hit = document.elementFromPoint(actionRect.left + (actionRect.width / 2), actionRect.top + (actionRect.height / 2));
          return {
            cardOverflow: getComputedStyle(card).overflow,
            crossesCard: popupRect.bottom > cardRect.bottom + 1,
            hitAction: hit?.closest(".bf-contextual-menu-link") === action,
            popupVisible: getComputedStyle(popup).display !== "none"
          };
        });
        assert(popupGeometry.cardOverflow === "visible" && popupGeometry.crossesCard && popupGeometry.hitAction && popupGeometry.popupVisible, `Expected ${tier}/${viewport.label} the real Card popup to cross the root and remain pointer-routable; got ${JSON.stringify(popupGeometry)}.`);
        await popupAction.click();
        assert(await popup.getAttribute("aria-hidden") === "true", `Expected ${tier}/${viewport.label} the Card popup action to close its real menu.`);
        const toggle = page.locator("[data-card-popup-owner] .bf-contextual-menu-toggle");
        await toggle.click();
        assert(await popup.getAttribute("aria-hidden") === "false", `Expected ${tier}/${viewport.label} the Card popup toggle to reopen its real menu.`);
        await page.keyboard.press("Escape");
        assert(await popup.getAttribute("aria-hidden") === "true" && await toggle.getAttribute("aria-expanded") === "false", `Expected ${tier}/${viewport.label} Escape to close the real Card popup and restore its toggle state.`);
        await toggle.click();
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

async function verifyQualifiedAnchorStates(origin: string): Promise<void> {
  const cases = [
    { route: "/examples/grid/app-panels.html", selector: "a.pc-sequence-link", decoration: "none", label: "page sequence button" },
    { route: "/demo/components/application-layout.html", selector: ".pc-content a.bf-side-navigation-link", decoration: "none", label: "side-navigation link" },
    { route: "/demo/components/top-navigation.html", selector: ".pc-content a.bf-top-navigation-link", decoration: "none", label: "top-navigation link" },
    { route: "/demo/components/article-pagination.html", selector: ".pc-content a.bf-article-pagination-link", decoration: "none", label: "article-pagination link" },
    { route: "/demo/components/content-card.html", selector: ".pc-content a.bf-content-card-main-link", decoration: "none", label: "content-card main link" },
    { route: "/demo/components/in-page-navigation.html", selector: ".pc-content a.bf-in-page-navigation-link", decoration: "none", label: "in-page-navigation link" },
    { route: "/demo/components/table-of-contents.html", selector: ".pc-content a.bf-table-of-contents-link", decoration: "underline", label: "intentional TOC text link" },
    { route: "/demo/components/list-tree.html", selector: ".pc-content a.bf-list-tree-link", decoration: "underline", label: "intentional tree text link" },
    { route: "/demo/components/basic-section.html", selector: ".pc-content a.bf-basic-section-title-link", decoration: "underline", label: "intentional linked heading" }
  ] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    for (const testCase of cases) {
      await page.goto(`${origin}${testCase.route}`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      const anchor = page.locator(testCase.selector).first();
      await anchor.hover();
      const decoration = await anchor.evaluate(element => getComputedStyle(element).textDecorationLine);
      assert(decoration === testCase.decoration, `Expected ${testCase.label} hover decoration to be ${testCase.decoration}, got ${decoration}.`);
    }
    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifySemanticRoleClassPrecedence(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  type TierName = typeof tiers[number];
  type TierSource = {
    baselineUnit: number;
    elements: Array<{
      identifier: string;
      fontSize: number;
      lineHeight: number;
      fontWeight: number;
      fontStyle?: string;
    }>;
  };
  const cssPixels = (rem: number) => `${Number((rem * 16).toFixed(5))}px`;
  const expectedByTier = Object.fromEntries(await Promise.all(tiers.map(async tier => {
    const source = JSON.parse(await fs.readFile(path.resolve(`config/tiers/${tier}.json`), "utf8")) as TierSource;
    const role = (name: "h3" | "h6") => {
      const element = source.elements.find(candidate => candidate.identifier === name);
      assert(element, `Expected ${tier} source config to define ${name}.`);
      return {
        fontSize: cssPixels(element.fontSize),
        lineHeight: cssPixels(element.lineHeight * source.baselineUnit),
        fontWeight: String(element.fontWeight),
        fontStyle: element.fontStyle ?? "normal"
      };
    };
    return [tier, { h3: role("h3"), h6: role("h6"), baselinePx: source.baselineUnit * 16 }] as const;
  }))) as Record<TierName, {
    h3: { fontSize: string; lineHeight: string; fontWeight: string; fontStyle: string };
    h6: { fontSize: string; lineHeight: string; fontWeight: string; fontStyle: string };
    baselinePx: number;
  }>;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 960 }
    });

    await page.goto(`${origin}/demo/components/typography.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await disableDemoChromeHitTesting(page);
    await page.evaluate(() => {
      const h6Reference = document.createElement("span");
      h6Reference.className = "bf-h6";
      h6Reference.dataset.roleReference = "h6";
      h6Reference.style.cssText = "position:absolute;visibility:hidden";
      const h3Reference = document.createElement("span");
      h3Reference.className = "bf-h3";
      h3Reference.dataset.roleReference = "h3";
      const h6ReferenceProse = document.createElement("div");
      h6ReferenceProse.className = "bf-prose";
      h6ReferenceProse.style.cssText = "position:absolute;visibility:hidden";
      const h6ReferenceTail = document.createElement("span");
      h6ReferenceTail.hidden = true;
      h6ReferenceProse.append(h6Reference, h6ReferenceTail);
      const h3ReferenceProse = document.createElement("div");
      h3ReferenceProse.className = "bf-prose";
      h3ReferenceProse.style.cssText = "position:absolute;visibility:hidden";
      h3ReferenceProse.append(h3Reference);
      document.body.append(h6ReferenceProse, h3ReferenceProse);

      const boundaryCases = ["plain-body", "classed-body", "plain-h3", "classed-h3", "ul", "ol", "blockquote"] as const;
      for (const caseName of boundaryCases) {
        const targets: HTMLElement[] = [];
        for (const attributeName of ["proseBoundary", "proseReference"] as const) {
          let target: HTMLElement;
          if (caseName === "plain-body" || caseName === "classed-body") {
            target = document.createElement("p");
            if (caseName === "classed-body") target.className = "bf-body";
            target.textContent = `${caseName} paragraph`;
          } else if (caseName === "plain-h3" || caseName === "classed-h3") {
            target = document.createElement(caseName === "plain-h3" ? "h3" : "h2");
            if (caseName === "classed-h3") target.className = "bf-h3";
            target.textContent = `${caseName} heading`;
          } else if (caseName === "ul" || caseName === "ol") {
            target = document.createElement(caseName);
            const item = document.createElement("li");
            item.textContent = `${caseName} item`;
            target.append(item);
          } else {
            target = document.createElement("blockquote");
            target.textContent = "Boundary quotation";
          }
          target.dataset[attributeName] = caseName;
          targets.push(target);
        }

        const fixture = document.createElement("div");
        fixture.dataset.proseBoundaryFixture = caseName;
        fixture.style.cssText = "position:absolute;visibility:hidden;inset-block-start:0;inset-inline-start:0;inline-size:var(--bf-measure);pointer-events:none";
        const prose = document.createElement("div");
        prose.className = "bf-prose";
        prose.dataset.proseBoundaryBox = caseName;
        prose.append(targets[0]);
        const following = document.createElement("p");
        following.dataset.proseBoundaryFollowing = caseName;
        const baselineMarker = document.createElement("span");
        baselineMarker.dataset.firstBaselineMarker = caseName;
        baselineMarker.style.cssText = "display:inline-block;block-size:0;inline-size:0;margin:0;padding:0";
        following.append(baselineMarker, document.createTextNode("Following paragraph"));
        fixture.append(prose, following);

        const reference = document.createElement("div");
        reference.className = "bf-prose";
        reference.style.cssText = "position:absolute;visibility:hidden;inset-block-start:0;inset-inline-start:0;inline-size:var(--bf-measure);pointer-events:none";
        reference.append(targets[1]);
        const referenceTail = document.createElement("span");
        referenceTail.hidden = true;
        reference.append(referenceTail);
        document.body.append(fixture, reference);
      }

      const semanticListFixture = document.createElement("div");
      semanticListFixture.dataset.semanticListFixture = "true";
      semanticListFixture.style.cssText = "position:absolute;visibility:hidden;inset-block-start:0;inset-inline-start:0;inline-size:var(--bf-measure);pointer-events:none";
      const paragraphReference = document.createElement("p");
      paragraphReference.dataset.semanticListParagraphReference = "true";
      paragraphReference.textContent = "Paragraph compensation reference";
      const structuralList = document.createElement("ol");
      structuralList.className = "bf-tiered-list-items";
      structuralList.dataset.semanticListStructuralContainer = "true";
      const structuralItem = document.createElement("li");
      structuralItem.className = "bf-tiered-list-item";
      const description = document.createElement("div");
      description.className = "bf-tiered-list-item-description";
      const semanticList = document.createElement("ul");
      semanticList.dataset.semanticListProbe = "true";
      const semanticItem = document.createElement("li");
      semanticItem.textContent = "Semantic list inside a component copy slot";
      semanticList.append(semanticItem);
      description.append(semanticList);
      structuralItem.append(description);
      structuralList.append(structuralItem);
      semanticListFixture.append(paragraphReference, structuralList);
      document.body.append(semanticListFixture);

      const firstBaselineReference = document.createElement("p");
      firstBaselineReference.dataset.firstBaselineReference = "true";
      firstBaselineReference.style.cssText = "position:absolute;visibility:hidden;inset-block-start:0;inset-inline-start:0;margin:0;pointer-events:none";
      const firstBaselineReferenceMarker = document.createElement("span");
      firstBaselineReferenceMarker.dataset.firstBaselineReferenceMarker = "true";
      firstBaselineReferenceMarker.style.cssText = "display:inline-block;block-size:0;inline-size:0;margin:0;padding:0";
      firstBaselineReference.append(firstBaselineReferenceMarker, document.createTextNode("Baseline reference"));
      document.body.append(firstBaselineReference);
    });

    const tierSelect = page.locator("[data-page-chrome-tier-select]");
    await tierSelect.waitFor({ state: "visible" });
    const measuredTierSignatures = new Set<string>();

    for (const tier of tiers) {
      const expected = expectedByTier[tier];
      await tierSelect.selectOption(tier);
      await page.waitForFunction(({ expectedTier, expectedH3Size, expectedH6Size }) => {
        const h3AsH6 = document.querySelector<HTMLElement>('[data-role-probe="h3-as-h6"]');
        const h6AsH3 = document.querySelector<HTMLElement>('[data-role-probe="h6-as-h3"]');
        return document.body.dataset.bfTier === expectedTier &&
          h3AsH6 !== null && getComputedStyle(h3AsH6).fontSize === expectedH6Size &&
          h6AsH3 !== null && getComputedStyle(h6AsH3).fontSize === expectedH3Size;
      }, { expectedTier: tier, expectedH3Size: expected.h3.fontSize, expectedH6Size: expected.h6.fontSize });

      const state = await page.evaluate(() => {
        const h3AsH6 = document.querySelector<HTMLElement>('[data-role-probe="h3-as-h6"]');
        const h6AsH3 = document.querySelector<HTMLElement>('[data-role-probe="h6-as-h3"]');
        const h6Reference = document.querySelector<HTMLElement>('[data-role-reference="h6"]');
        const h3Reference = document.querySelector<HTMLElement>('[data-role-reference="h3"]');
        const firstBaselineReference = document.querySelector<HTMLElement>('[data-first-baseline-reference="true"]');
        const firstBaselineReferenceMarker = document.querySelector<HTMLElement>('[data-first-baseline-reference-marker="true"]');
        const semanticListProbe = document.querySelector<HTMLElement>('[data-semantic-list-probe="true"]');
        const semanticListParagraphReference = document.querySelector<HTMLElement>('[data-semantic-list-paragraph-reference="true"]');
        const semanticListStructuralContainer = document.querySelector<HTMLElement>('[data-semantic-list-structural-container="true"]');
        if (!h3AsH6 || !h6AsH3 || !h6Reference || !h3Reference || !firstBaselineReference || !firstBaselineReferenceMarker || !semanticListProbe || !semanticListParagraphReference || !semanticListStructuralContainer) return null;

        const [h3AsH6Typography, h6AsH3Typography, h6ReferenceTypography, h3ReferenceTypography] = [h3AsH6, h6AsH3, h6Reference, h3Reference]
          .map(element => {
            const styles = getComputedStyle(element);
            return {
              fontFamily: styles.fontFamily,
              fontSize: styles.fontSize,
              fontStyle: styles.fontStyle,
              fontVariantCaps: styles.fontVariantCaps,
              fontWeight: styles.fontWeight,
              letterSpacing: styles.letterSpacing,
              lineHeight: styles.lineHeight,
              marginBottom: styles.marginBottom,
              paddingBottom: styles.paddingBottom,
              paddingTop: styles.paddingTop,
              textTransform: styles.textTransform
            };
          });

        const boundaryCases = ["plain-body", "classed-body", "plain-h3", "classed-h3", "ul", "ol", "blockquote"];
        const proseBoundaries = Object.fromEntries(boundaryCases.map(caseName => {
          const fixture = document.querySelector<HTMLElement>(`[data-prose-boundary-fixture="${caseName}"]`);
          const prose = document.querySelector<HTMLElement>(`[data-prose-boundary-box="${caseName}"]`);
          const target = document.querySelector<HTMLElement>(`[data-prose-boundary="${caseName}"]`);
          const reference = document.querySelector<HTMLElement>(`[data-prose-reference="${caseName}"]`);
          const baselineMarker = document.querySelector<HTMLElement>(`[data-first-baseline-marker="${caseName}"]`);
          if (!fixture || !prose || !target || !reference || !baselineMarker) return [caseName, null];
          const styles = getComputedStyle(target);
          const referenceStyles = getComputedStyle(reference);
          const targetRect = target.getBoundingClientRect();
          const referenceRect = reference.getBoundingClientRect();
          const fixtureRect = fixture.getBoundingClientRect();
          const proseRect = prose.getBoundingClientRect();
          const baselineMarkerRect = baselineMarker.getBoundingClientRect();
          return [caseName, {
            marginBottom: styles.marginBottom,
            paddingBottom: styles.paddingBottom,
            paddingTop: styles.paddingTop,
            fontSize: styles.fontSize,
            fontStyle: styles.fontStyle,
            fontWeight: styles.fontWeight,
            lineHeight: styles.lineHeight,
            height: targetRect.height,
            width: targetRect.width,
            referenceMarginBottom: referenceStyles.marginBottom,
            referencePaddingBottom: referenceStyles.paddingBottom,
            referencePaddingTop: referenceStyles.paddingTop,
            referenceHeight: referenceRect.height,
            proseBottomOffset: proseRect.bottom - fixtureRect.top,
            followingBaselineOffset: baselineMarkerRect.bottom - fixtureRect.top
          }];
        }));

        return {
          tier: document.body.dataset.bfTier,
          h3AsH6: h3AsH6Typography,
          h6AsH3: h6AsH3Typography,
          h6Reference: h6ReferenceTypography,
          h3Reference: h3ReferenceTypography,
          firstBaselinePhase: firstBaselineReferenceMarker.getBoundingClientRect().bottom - firstBaselineReference.getBoundingClientRect().top,
          semanticListSpacing: {
            listMarginBottom: getComputedStyle(semanticListProbe).marginBottom,
            paragraphMarginBottom: getComputedStyle(semanticListParagraphReference).marginBottom,
            structuralListMarginBottom: getComputedStyle(semanticListStructuralContainer).marginBottom
          },
          proseBoundaries
        };
      });

      assert(state, `Expected reciprocal semantic/visual typography probes in ${tier}.`);
      assert(state.tier === tier, `Expected reciprocal typography probes to switch to ${tier}, got ${state.tier}.`);
      assert(JSON.stringify(state.h3AsH6) === JSON.stringify(state.h6Reference), `Expected ${tier} h3.bf-h6 inside .bf-prose to resolve every measured H6 role property. Probe=${JSON.stringify(state.h3AsH6)}, reference=${JSON.stringify(state.h6Reference)}.`);
      assert(JSON.stringify(state.h6AsH3) === JSON.stringify(state.h3Reference), `Expected ${tier} h6.bf-h3 inside .bf-prose to resolve every measured H3 role property. Probe=${JSON.stringify(state.h6AsH3)}, reference=${JSON.stringify(state.h3Reference)}.`);
      assert(state.semanticListSpacing.listMarginBottom === "0px", `Expected ${tier} semantic list containers not to add external semantic space, got ${state.semanticListSpacing.listMarginBottom}.`);
      assert(state.semanticListSpacing.paragraphMarginBottom !== "0px", `Expected ${tier} paragraph roles to retain non-semantic bottom-margin compensation.`);
      assert(state.semanticListSpacing.structuralListMarginBottom === "0px", `Expected ${tier} structural component lists to retain their explicit zero-margin reset, got ${state.semanticListSpacing.structuralListMarginBottom}.`);
      for (const [property, expectedValue] of Object.entries(expected.h6)) {
        assert(state.h3AsH6[property as keyof typeof state.h3AsH6] === expectedValue, `Expected ${tier} h3.bf-h6 ${property} to resolve to concrete H6 value ${expectedValue}, got ${state.h3AsH6[property as keyof typeof state.h3AsH6]}.`);
      }
      for (const [property, expectedValue] of Object.entries(expected.h3)) {
        assert(state.h6AsH3[property as keyof typeof state.h6AsH3] === expectedValue, `Expected ${tier} h6.bf-h3 ${property} to resolve to concrete H3 value ${expectedValue}, got ${state.h6AsH3[property as keyof typeof state.h6AsH3]}.`);
      }
      const boundaryCaseNames = ["plain-body", "classed-body", "plain-h3", "classed-h3", "ul", "ol", "blockquote"] as const;
      const renderedGridTolerancePx = 0.75;
      const gridDelta = (value: number) => {
        const remainder = ((value % expected.baselinePx) + expected.baselinePx) % expected.baselinePx;
        return Math.min(remainder, expected.baselinePx - remainder);
      };
      for (const caseName of boundaryCaseNames) {
        const boundary = state.proseBoundaries[caseName];
        assert(boundary, `Expected ${tier} ${caseName} prose-boundary fixture.`);
        assert(boundary.marginBottom === boundary.referenceMarginBottom, `Expected ${tier} ${caseName} flow boundaries to preserve baseline compensation. Boundary=${boundary.marginBottom}, reference=${boundary.referenceMarginBottom}.`);
        if (caseName === "ul" || caseName === "ol") {
          assert(boundary.marginBottom === "0px", `Expected ${tier} semantic list containers to remain externally neutral, got ${boundary.marginBottom}.`);
        } else if (["plain-body", "classed-body", "plain-h3", "classed-h3", "blockquote"].includes(caseName)) {
          assert(boundary.referenceMarginBottom !== "0px", `Expected ${tier} ${caseName} to retain measurable bottom-margin compensation.`);
        }
        assert(boundary.paddingBottom === "0px" && boundary.referencePaddingBottom === "0px", `Expected ${tier} ${caseName} to move end compensation out of padding. Boundary=${boundary.paddingBottom}, reference=${boundary.referencePaddingBottom}.`);
        assert(boundary.paddingTop === boundary.referencePaddingTop, `Expected ${tier} ${caseName} flow boundaries to preserve padding-top ${boundary.referencePaddingTop}, got ${boundary.paddingTop}.`);
        assert(Math.abs(boundary.height - boundary.referenceHeight) <= 0.01, `Expected ${tier} ${caseName} flow boundaries to preserve the occupied element box. Boundary=${boundary.height}, reference=${boundary.referenceHeight}.`);
        assert(gridDelta(boundary.proseBottomOffset) <= renderedGridTolerancePx, `Expected ${tier} ${caseName} prose bottom edge on the ${expected.baselinePx}px grid, offset=${boundary.proseBottomOffset}.`);
        assert(gridDelta(boundary.followingBaselineOffset - state.firstBaselinePhase) <= renderedGridTolerancePx, `Expected ${tier} ${caseName} following first baseline to retain the tier's ${expected.baselinePx}px grid phase. Offset=${boundary.followingBaselineOffset}, phase=${state.firstBaselinePhase}.`);
      }

      for (const [plainName, classedName] of [["plain-body", "classed-body"], ["plain-h3", "classed-h3"]] as const) {
        const plain = state.proseBoundaries[plainName];
        const classed = state.proseBoundaries[classedName];
        assert(plain && classed, `Expected ${tier} ${plainName}/${classedName} boundary pair.`);
        const measuredBox = (boundary: typeof plain) => ({
          marginBottom: boundary.marginBottom,
          paddingBottom: boundary.paddingBottom,
          paddingTop: boundary.paddingTop,
          fontSize: boundary.fontSize,
          fontStyle: boundary.fontStyle,
          fontWeight: boundary.fontWeight,
          lineHeight: boundary.lineHeight,
          height: boundary.height,
          width: boundary.width
        });
        assert(JSON.stringify(measuredBox(plain)) === JSON.stringify(measuredBox(classed)), `Expected ${tier} ${plainName}/${classedName} to occupy identical measured boxes. Plain=${JSON.stringify(measuredBox(plain))}, classed=${JSON.stringify(measuredBox(classed))}.`);
      }
      measuredTierSignatures.add(`${state.h6AsH3.fontSize}/${state.h6AsH3.fontWeight}/${state.h3AsH6.fontSize}/${state.h3AsH6.fontWeight}/${expected.baselinePx}`);
    }

    assert(measuredTierSignatures.size === tiers.length, `Expected four distinct computed typography signatures, got ${measuredTierSignatures.size}: ${Array.from(measuredTierSignatures).join(", ")}.`);

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyContainerOwnedSpacing(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    await page.goto(`${origin}/demo/components/typography.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);

    const tierSelect = page.locator("[data-page-chrome-tier-select]");
    await tierSelect.waitFor({ state: "visible" });

    for (const tier of tiers) {
      await tierSelect.selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);

      const state = await page.evaluate(() => {
        const fixture = document.createElement("div");
        fixture.style.cssText = "position:absolute;visibility:hidden;inset:0;inline-size:20rem;pointer-events:none";

        const internalStack = document.createElement("div");
        internalStack.className = "bf-stack";
        const sectionStack = document.createElement("div");
        sectionStack.className = "bf-stack is-section";
        const densityStacks = [
          "is-flush",
          "is-extra-dense",
          "is-dense",
          "is-loose",
          "is-section-shallow",
          "is-section-deep"
        ].map(modifier => {
          const stack = document.createElement("div");
          stack.className = `bf-stack ${modifier}`;
          stack.append(document.createElement("span"), document.createElement("span"));
          return { modifier, stack };
        });

        const internalFirst = document.createElement("p");
        internalFirst.textContent = "First baseline-aligned item";
        const internalSecond = document.createElement("p");
        internalSecond.textContent = "Second baseline-aligned item";
        internalStack.append(internalFirst, internalSecond);
        const sectionFirst = document.createElement("p");
        sectionFirst.textContent = "First section";
        const sectionSecond = document.createElement("p");
        sectionSecond.textContent = "Second section";
        sectionStack.append(sectionFirst, sectionSecond);

        const basicLayout = document.createElement("div");
        basicLayout.className = "bf-basic-section-layout bf-stack";
        const rule = document.createElement("hr");
        rule.className = "bf-basic-section-rule";
        const basicHeader = document.createElement("header");
        basicHeader.className = "bf-basic-section-header";
        const basicTitle = document.createElement("h2");
        basicTitle.textContent = "Rule-adjacent heading";
        basicHeader.append(basicTitle);
        basicLayout.append(rule, basicHeader);

        const chipStack = document.createElement("div");
        chipStack.className = "bf-stack";
        const chip = document.createElement("span");
        chip.className = "bf-chip";
        chip.textContent = "Content-sized chip";
        chipStack.append(chip);

        const flushPanel = document.createElement("div");
        flushPanel.className = "bf-panel-content is-flush";
        const flushPanelText = document.createElement("p");
        flushPanelText.textContent = "Contained final panel margin";
        flushPanel.append(flushPanelText);

        const flushPanelStack = document.createElement("div");
        flushPanelStack.className = "bf-panel-content bf-stack is-flush";
        const flushStackFirst = document.createElement("p");
        flushStackFirst.textContent = "First stacked panel row";
        const flushStackLast = document.createElement("p");
        flushStackLast.textContent = "Final stacked panel row";
        flushPanelStack.append(flushStackFirst, flushStackLast);

        const densePanelStack = document.createElement("div");
        densePanelStack.className = "bf-panel-content bf-stack is-dense";
        densePanelStack.append(document.createElement("p"), document.createElement("p"));

        const prose = document.createElement("div");
        prose.className = "bf-prose";
        const proseList = document.createElement("ul");
        const proseListItem = document.createElement("li");
        proseListItem.textContent = "Contained final list margin";
        proseList.append(proseListItem);
        prose.append(proseList);

        const proseStackList = document.createElement("ul");
        proseStackList.className = "bf-stack is-dense";
        proseStackList.append(document.createElement("li"), document.createElement("li"));
        prose.append(proseStackList);

        fixture.append(internalStack, sectionStack, ...densityStacks.map(({ stack }) => stack), basicLayout, chipStack, flushPanel, flushPanelStack, densePanelStack, prose);
        document.body.append(fixture);

        const firstStylesBefore = getComputedStyle(internalFirst);
        const before = {
          internalGap: Number.parseFloat(getComputedStyle(internalStack).rowGap),
          sectionGap: Number.parseFloat(getComputedStyle(sectionStack).rowGap),
          firstToSecond: internalSecond.getBoundingClientRect().top - internalFirst.getBoundingClientRect().bottom,
          paddingTop: Number.parseFloat(firstStylesBefore.paddingTop),
          paddingBottom: Number.parseFloat(firstStylesBefore.paddingBottom),
          marginBottom: Number.parseFloat(firstStylesBefore.marginBottom),
          lineHeight: Number.parseFloat(firstStylesBefore.lineHeight),
          baseline: Number.parseFloat(getComputedStyle(document.body).getPropertyValue("--bf-baseline")) * 16
        };
        internalFirst.style.setProperty("--bf-body-space-after", "99rem");
        const firstStylesAfter = getComputedStyle(internalFirst);
        const after = {
          internalGap: Number.parseFloat(getComputedStyle(internalStack).rowGap),
          sectionGap: Number.parseFloat(getComputedStyle(sectionStack).rowGap),
          firstToSecond: internalSecond.getBoundingClientRect().top - internalFirst.getBoundingClientRect().bottom,
          paddingTop: Number.parseFloat(firstStylesAfter.paddingTop),
          paddingBottom: Number.parseFloat(firstStylesAfter.paddingBottom),
          marginBottom: Number.parseFloat(firstStylesAfter.marginBottom),
          lineHeight: Number.parseFloat(firstStylesAfter.lineHeight),
          baseline: Number.parseFloat(getComputedStyle(document.body).getPropertyValue("--bf-baseline")) * 16
        };
        const ruleRect = rule.getBoundingClientRect();
        const headerRect = basicHeader.getBoundingClientRect();
        const chipRect = chip.getBoundingClientRect();
        const chipStackRect = chipStack.getBoundingClientRect();
        const regressions = {
          basicRowGap: Number.parseFloat(getComputedStyle(basicLayout).rowGap),
          ruleMarginBottom: Number.parseFloat(getComputedStyle(rule).marginBottom),
          ruleToHeader: headerRect.top - ruleRect.bottom,
          chipWidth: chipRect.width,
          chipStackWidth: chipStackRect.width,
          chipJustifySelf: getComputedStyle(chip).justifySelf
        };
        const densityGaps = Object.fromEntries(
          densityStacks.map(({ modifier, stack }) => [modifier, Number.parseFloat(getComputedStyle(stack).rowGap)])
        );
        const flushPanelTextStyle = getComputedStyle(flushPanelText);
        const proseListItemStyle = getComputedStyle(proseListItem);
        const containment = {
          flushPanelDisplay: getComputedStyle(flushPanel).display,
          flushPanelHeight: flushPanel.getBoundingClientRect().height,
          flushPanelTextHeight: flushPanelText.getBoundingClientRect().height,
          flushPanelTextMarginEnd: Number.parseFloat(flushPanelTextStyle.marginBlockEnd),
          flushStackDisplay: getComputedStyle(flushPanelStack).display,
          flushStackGap: Number.parseFloat(getComputedStyle(flushPanelStack).rowGap),
          densePanelStackDisplay: getComputedStyle(densePanelStack).display,
          densePanelStackGap: Number.parseFloat(getComputedStyle(densePanelStack).rowGap),
          proseListDisplay: getComputedStyle(proseList).display,
          proseListHeight: proseList.getBoundingClientRect().height,
          proseListItemHeight: proseListItem.getBoundingClientRect().height,
          proseListItemMarginEnd: Number.parseFloat(proseListItemStyle.marginBlockEnd),
          proseStackListDisplay: getComputedStyle(proseStackList).display,
          proseStackListGap: Number.parseFloat(getComputedStyle(proseStackList).rowGap)
        };
        fixture.remove();
        return { before, after, regressions, densityGaps, containment };
      });

      const tolerance = 0.1;
      assert(state.before.internalGap > 0, `Expected ${tier} default bf-stack to own a positive internal gap.`);
      assert(state.before.sectionGap > state.before.internalGap, `Expected ${tier} bf-stack.is-section gap (${state.before.sectionGap}px) to exceed the internal gap (${state.before.internalGap}px).`);
      assert(Math.abs(state.before.firstToSecond - (state.before.internalGap + state.before.marginBottom)) <= tolerance, `Expected ${tier} adjacent stack geometry to comprise the container gap plus baseline-compensation margin.`);
      assert(state.before.paddingBottom === 0, `Expected ${tier} text roles to retain zero padding-block-end, got ${state.before.paddingBottom}px.`);
      const expectedCompensation = (Math.ceil(((state.before.lineHeight + (2 * state.before.paddingTop)) / state.before.baseline) - 1e-10) * state.before.baseline) - state.before.lineHeight - state.before.paddingTop;
      assert(state.before.marginBottom + tolerance >= state.before.paddingTop, `Expected ${tier} bottom compensation to be at least the metric nudge.`);
      assert(Math.abs(state.before.marginBottom - expectedCompensation) <= tolerance, `Expected ${tier} bottom compensation to be the smallest grid-closing value at least equal to its nudge.`);
      assert(JSON.stringify(state.after) === JSON.stringify(state.before), `Expected ${tier} legacy --bf-body-space-after overrides not to affect production geometry. Before=${JSON.stringify(state.before)}, after=${JSON.stringify(state.after)}.`);
      assert(state.regressions.basicRowGap === 0, `Expected ${tier} bf-basic-section-layout to suppress the generic stack row gap, got ${state.regressions.basicRowGap}px.`);
      assert(Math.abs(state.regressions.ruleToHeader - state.regressions.ruleMarginBottom) <= tolerance, `Expected ${tier} basic-section text to follow only the rule's own trailing compensation. Distance=${state.regressions.ruleToHeader}px, margin=${state.regressions.ruleMarginBottom}px.`);
      assert(state.regressions.chipWidth < state.regressions.chipStackWidth, `Expected ${tier} chip grid items to hug content. Chip=${state.regressions.chipWidth}px, stack=${state.regressions.chipStackWidth}px.`);
      assert(state.regressions.chipJustifySelf === "start", `Expected ${tier} chips to opt out of grid-item stretch, got justify-self=${state.regressions.chipJustifySelf}.`);
      assert(state.containment.flushPanelDisplay === "flow-root", `Expected ${tier} standalone flush panel content to establish a flow root, got ${state.containment.flushPanelDisplay}.`);
      assert(Math.abs(state.containment.flushPanelHeight - state.containment.flushPanelTextHeight - state.containment.flushPanelTextMarginEnd) <= tolerance, `Expected ${tier} standalone flush panel content to contain its final text margin. Owner=${state.containment.flushPanelHeight}px, child=${state.containment.flushPanelTextHeight}px, margin=${state.containment.flushPanelTextMarginEnd}px.`);
      assert(state.containment.flushStackDisplay === "grid" && state.containment.flushStackGap === 0, `Expected ${tier} stack-composed flush panel content to preserve its grid utility and zero gap, got display=${state.containment.flushStackDisplay}, gap=${state.containment.flushStackGap}px.`);
      assert(state.containment.densePanelStackDisplay === "grid" && Math.abs(state.containment.densePanelStackGap - state.before.baseline) <= tolerance, `Expected ${tier} dense stack-composed panel content to preserve its grid utility and one-baseline gap, got display=${state.containment.densePanelStackDisplay}, gap=${state.containment.densePanelStackGap}px.`);
      assert(state.containment.proseListDisplay === "flow-root", `Expected ${tier} prose lists to establish a flow root, got ${state.containment.proseListDisplay}.`);
      assert(Math.abs(state.containment.proseListHeight - state.containment.proseListItemHeight - state.containment.proseListItemMarginEnd) <= tolerance, `Expected ${tier} prose lists to contain their final item margin. Owner=${state.containment.proseListHeight}px, child=${state.containment.proseListItemHeight}px, margin=${state.containment.proseListItemMarginEnd}px.`);
      assert(state.containment.proseStackListDisplay === "grid" && Math.abs(state.containment.proseStackListGap - state.before.baseline) <= tolerance, `Expected ${tier} prose lists composed with a dense stack to preserve grid layout and one-baseline gap, got display=${state.containment.proseStackListDisplay}, gap=${state.containment.proseStackListGap}px.`);
      assert(state.densityGaps["is-flush"] === 0, `Expected ${tier} flush stacks to use a zero gap.`);
      assert(Math.abs(state.densityGaps["is-extra-dense"] - state.before.baseline / 2) <= tolerance, `Expected ${tier} extra-dense stacks to use half a baseline.`);
      assert(Math.abs(state.densityGaps["is-dense"] - state.before.baseline) <= tolerance, `Expected ${tier} dense stacks to use one baseline.`);
      assert(Math.abs(state.densityGaps["is-loose"] - state.before.baseline * 2) <= tolerance, `Expected ${tier} loose stacks to use two baselines.`);
      assert(Math.abs(state.densityGaps["is-section-shallow"] - state.before.internalGap) <= tolerance, `Expected ${tier} explicit shallow stacks to match the default pattern gap.`);
      const approvedGaps = {
        editorial: { group: 24, section: 72 },
        documentation: { group: 20, section: 40 },
        app: { group: 20, section: 40 },
        os: { group: 24, section: 48 }
      }[tier];
      assert(Math.abs(state.before.internalGap - approvedGaps.group) <= tolerance, `Expected ${tier} group stacks to resolve to ${approvedGaps.group}px, got ${state.before.internalGap}px.`);
      assert(Math.abs(state.before.sectionGap - approvedGaps.section) <= tolerance, `Expected ${tier} section stacks to resolve to ${approvedGaps.section}px, got ${state.before.sectionGap}px.`);
      if (tier === "app") {
        assert(Math.abs(state.densityGaps["is-section-deep"] - 32) <= tolerance, `Expected App's separately governed region gap to remain 32px, got ${state.densityGaps["is-section-deep"]}px.`);
      } else {
        assert(state.densityGaps["is-section-deep"] > state.before.sectionGap, `Expected ${tier} deep section stacks to exceed the regular section gap.`);
      }

      if (tier === "editorial") {
        assert(Math.abs(state.densityGaps["is-section-deep"] - 128) <= tolerance, `Expected Sites/editorial deep section stacks to resolve to 8rem (128px), got ${state.densityGaps["is-section-deep"]}px.`);
      }
    }

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifySharedReadableSplitThresholds(origin: string): Promise<void> {
  const browser = await openBrowser();
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const cases = [
    { route: "basic-section.html", root: ".bf-basic-section", layout: ".bf-basic-section-layout", below: "38.6875rem", threshold: "38.75rem", expandedColumns: 2 },
    { route: "divided-section.html", root: ".bf-divided-section", layout: ".bf-divided-section-layout", below: "44.9375rem", threshold: "45rem", expandedColumns: 2 },
    { route: "tiered-list.html", root: ".bf-tiered-list:not(.is-description-full-width)", layout: ".bf-tiered-list-header", below: "38.6875rem", threshold: "38.75rem", expandedColumns: 2 },
    { route: "rich-list-horizontal.html", root: ".bf-rich-list.is-horizontal.is-50-50", layout: ".bf-rich-list-layout", below: "44.9375rem", threshold: "45rem", expandedColumns: 2 },
    { route: "rich-list-vertical.html", root: ".bf-rich-list.is-vertical", layout: ".bf-rich-list-layout", below: "44.9375rem", threshold: "45rem", expandedColumns: 2 },
    { route: "tab-section.html", root: ".bf-tab-section", layout: ".bf-tab-section-body", below: "44.9375rem", threshold: "45rem", expandedColumns: 4 },
    { route: "linked-logo-section.html", root: ".bf-linked-logo-section.is-50-50", layout: ".bf-linked-logo-section-layout", below: "44.9375rem", threshold: "45rem", expandedColumns: 2 }
  ] as const;

  try {
    const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1600, height: 1200 } });
    for (const testCase of cases) {
      await page.goto(`${origin}/demo/components/${testCase.route}`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      for (const tier of tiers) {
        await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
        for (const allocation of [
          { width: testCase.below, columns: 1, label: `below ${testCase.threshold}` },
          { width: testCase.threshold, columns: testCase.expandedColumns, label: `at ${testCase.threshold}` }
        ]) {
          const state = await page.locator(testCase.root).first().evaluate((root, expected) => {
            const pattern = root as HTMLElement;
            pattern.style.inlineSize = expected.width;
            const layout = pattern.querySelector<HTMLElement>(expected.layout);
            return layout ? {
              columns: getComputedStyle(layout).gridTemplateColumns.split(/\s+/).filter(Boolean).length,
              overflow: pattern.scrollWidth - pattern.clientWidth
            } : null;
          }, { width: allocation.width, layout: testCase.layout });
          assert(state !== null && state.columns === allocation.columns && state.overflow <= 1, `Expected ${tier} ${testCase.route} to use ${allocation.columns} column(s) ${allocation.label} without overflow; got ${JSON.stringify(state)}.`);
        }
      }
    }
    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyRenewalCompositionContracts(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });

    await page.goto(`${origin}/demo/components/article-pagination.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const paginationGeometry = await page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>(".article-pagination-demo-narrow .bf-article-pagination");
      const links = Array.from(nav?.querySelectorAll<HTMLElement>(".bf-article-pagination-link") ?? []);
      const rtlPrevious = document.querySelector<HTMLElement>("[dir='rtl'] .bf-article-pagination-link.is-previous");
      const ltrPrevious = document.querySelector<HTMLElement>(".bf-article-pagination-link.is-previous");
      const rtlPreviousIcon = rtlPrevious?.querySelector<HTMLElement>(".bf-icon");
      const ltrPreviousIcon = ltrPrevious?.querySelector<HTMLElement>(".bf-icon");
      if (!nav || links.length !== 2 || !rtlPreviousIcon || !ltrPreviousIcon) {
        return null;
      }

      const navRect = nav.getBoundingClientRect();
      const linkRects = links.map(link => link.getBoundingClientRect());
      const previousLabel = links[0]?.querySelector<HTMLElement>(".bf-article-pagination-label")?.getBoundingClientRect();
      return {
        navWidth: navRect.width,
        linkWidths: linkRects.map(rect => rect.width),
        linkTops: linkRects.map(rect => rect.top),
        previousLabelWidth: previousLabel?.width ?? 0,
        ltrPreviousTransform: getComputedStyle(ltrPreviousIcon).transform,
        rtlPreviousTransform: getComputedStyle(rtlPreviousIcon).transform
      };
    });
    assert(paginationGeometry, "Expected narrow and RTL article-pagination fixtures.");
    assert(Math.abs(paginationGeometry.linkTops[1] - paginationGeometry.linkTops[0]) <= 1, "Expected narrow article destinations to remain on the same row.");
    assert(paginationGeometry.linkWidths[0] < paginationGeometry.linkWidths[1] && Math.abs((paginationGeometry.linkWidths[0] + paginationGeometry.linkWidths[1]) - paginationGeometry.navWidth) <= 1, "Expected the narrow pair to use Vanilla's compact previous link and the remaining width for next.");
    assert(paginationGeometry.previousLabelWidth <= 1.1, "Expected narrow previous copy to be visually compact while remaining in the accessibility tree.");
    assert(paginationGeometry.ltrPreviousTransform !== paginationGeometry.rtlPreviousTransform, "Expected the previous arrow to reverse visually in RTL.");
    const previousAria = await page.locator(".article-pagination-demo-narrow .bf-article-pagination-link.is-previous").ariaSnapshot();
    assert(previousAria.includes("Previous") && previousAria.includes("Configure the workspace"), `Expected compact previous copy to remain in the accessible link name. Snapshot: ${previousAria}`);
    assert(!/[←→]/.test(previousAria), `Expected decorative arrows to stay out of the accessible link name. Snapshot: ${previousAria}`);

    for (const tier of ["editorial", "documentation", "app", "os"] as const) {
      await page.goto(`${origin}/demo/components/article-pagination.html`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => {
        const link = document.querySelector<HTMLLinkElement>("link[data-bundle-tier]");
        return document.body.dataset.bfTier === expectedTier && link?.dataset.bundleTier === expectedTier;
      }, tier);
      const paginationIcon = await page.evaluate(() => {
        const link = document.querySelector<HTMLElement>(".bf-article-pagination-link.is-previous");
        const direction = link?.querySelector<HTMLElement>(".bf-article-pagination-direction");
        const icon = direction?.querySelector<HTMLElement>(".bf-icon");
        const label = direction?.querySelector<HTMLElement>(".bf-article-pagination-label");
        const title = link?.querySelector<HTMLElement>(".bf-article-pagination-title");
        const h5Reference = document.querySelector<HTMLElement>(".bf-h5");
        const rtlLink = document.querySelector<HTMLElement>("[dir='rtl'] .bf-article-pagination-link.is-previous");
        const rtlIcon = rtlLink?.querySelector<HTMLElement>(".bf-icon");
        const rtlLabel = rtlLink?.querySelector<HTMLElement>(".bf-article-pagination-label");
        if (!link || !direction || !icon || !label || !title || !h5Reference || !rtlIcon || !rtlLabel) return null;

        link.focus();
        const iconRect = icon.getBoundingClientRect();
        const labelRect = label.getBoundingClientRect();
        const titleRect = title.getBoundingClientRect();
        const rtlIconRect = rtlIcon.getBoundingClientRect();
        const rtlLabelRect = rtlLabel.getBoundingClientRect();
        const iconStyles = getComputedStyle(icon);
        const linkStyles = getComputedStyle(link);
        const gapProbe = document.createElement("i");
        gapProbe.style.cssText = "inline-size:var(--bf-leading-mark-gap);position:absolute;visibility:hidden";
        link.append(gapProbe);
        const expectedMarkGap = gapProbe.getBoundingClientRect().width;
        gapProbe.remove();
        return {
          tier: document.body.dataset.bfTier,
          iconHeight: iconRect.height,
          iconWidth: iconRect.width,
          iconToLabelGap: labelRect.left - iconRect.right,
          iconLabelCentreDelta: Math.abs((iconRect.top + (iconRect.height / 2)) - (labelRect.top + (labelRect.height / 2))),
          iconSize: iconStyles.getPropertyValue("--bf-icon-size").trim(),
          iconDefaultSize: iconStyles.getPropertyValue("--bf-icon-size-default").trim(),
          expectedMarkGap,
          textEdgeDelta: Math.abs(labelRect.left - titleRect.left),
          titleFontSize: getComputedStyle(title).fontSize,
          h5FontSize: getComputedStyle(h5Reference).fontSize,
          outlineStyle: linkStyles.outlineStyle,
          focused: document.activeElement === link,
          rtlIconIsLogicalLeading: rtlIconRect.left > rtlLabelRect.right,
          rtlTransform: getComputedStyle(rtlIcon).transform
        };
      });
      assert(paginationIcon, `Expected article-pagination icon fixture for ${tier}.`);
      assert(paginationIcon.tier === tier, `Expected article-pagination fixture to use ${tier}, got ${paginationIcon.tier}.`);
      assert(paginationIcon.iconSize === paginationIcon.iconDefaultSize, `Expected ${tier} article-pagination to resolve to the public default icon size.`);
      assert(Math.abs(paginationIcon.iconToLabelGap - paginationIcon.expectedMarkGap) <= 0.1, `Expected ${tier} article-pagination icon/copy separation to use the Canonical mark/icon gap, got ${paginationIcon.iconToLabelGap}px versus ${paginationIcon.expectedMarkGap}px.`);
      assert(paginationIcon.textEdgeDelta <= 0.1, `Expected ${tier} article-pagination direction and title text edges to align, got ${paginationIcon.textEdgeDelta}px.`);
      assert(paginationIcon.titleFontSize === paginationIcon.h5FontSize, `Expected ${tier} article-pagination title to use the BF h5 role.`);
      assert(paginationIcon.focused && paginationIcon.outlineStyle === "solid", `Expected ${tier} article-pagination focus to remain visible.`);
      assert(paginationIcon.rtlIconIsLogicalLeading && paginationIcon.rtlTransform !== "none", `Expected ${tier} previous icon to stay logical in RTL.`);

      await page.goto(`${origin}/demo/components/button.html`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => {
        const link = document.querySelector<HTMLLinkElement>("link[data-bundle-tier]");
        return document.body.dataset.bfTier === expectedTier && link?.dataset.bundleTier === expectedTier;
      }, tier);
      const buttonIcon = await page.evaluate(() => {
        const button = Array.from(document.querySelectorAll<HTMLElement>(".bf-button.is-icon"))
          .find(candidate => candidate.textContent?.includes("Continue"));
        const icon = button?.querySelector<HTMLElement>(".bf-icon");
        const label = button?.querySelector<HTMLElement>(".bf-button-label");
        if (!button || !icon || !label) return null;

        const textRect = label.getBoundingClientRect();
        const iconRect = icon.getBoundingClientRect();
        return {
          iconHeight: iconRect.height,
          iconWidth: iconRect.width,
          textToIconGap: iconRect.left - textRect.right,
          iconSize: getComputedStyle(icon).getPropertyValue("--bf-icon-size").trim()
        };
      });
      assert(buttonIcon, `Expected button-with-icon fixture for ${tier}.`);
      assert(buttonIcon.iconSize === paginationIcon.iconSize, `Expected ${tier} button-with-icon and article-pagination to resolve the same icon-size token.`);
      assert(Math.abs(paginationIcon.iconWidth - buttonIcon.iconWidth) <= 0.1 && Math.abs(paginationIcon.iconHeight - buttonIcon.iconHeight) <= 0.1, `Expected ${tier} article-pagination icon size to match button-with-icon.`);
      assert(paginationIcon.iconLabelCentreDelta <= 0.1, `Expected ${tier} article-pagination icon and direction label to be vertically aligned, got ${paginationIcon.iconLabelCentreDelta}px.`);
    }

    await page.setViewportSize({ width: 1000, height: 1000 });
    await page.goto(`${origin}/demo/components/docs-layout.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const drawerLayout = await page.evaluate(() => {
      const navigation = document.querySelector<HTMLElement>(".bf-docs-layout-navigation");
      const content = document.querySelector<HTMLElement>(".bf-docs-layout-content");
      const toggle = document.querySelector<HTMLElement>(".bf-side-navigation-toggle");
      if (!navigation || !content || !toggle) return null;
      const navigationRect = navigation.getBoundingClientRect();
      const contentRect = content.getBoundingClientRect();
      return {
        navigationWidth: navigationRect.width,
        contentWidth: contentRect.width,
        navigationTop: navigationRect.top,
        contentTop: contentRect.top,
        toggleDisplay: getComputedStyle(toggle).display
      };
    });
    assert(drawerLayout, "Expected docs drawer-mode geometry.");
    assert(Math.abs(drawerLayout.navigationWidth - drawerLayout.contentWidth) <= 1, "Expected docs navigation and content to stay full-width while navigation is a drawer.");
    assert(drawerLayout.contentTop > drawerLayout.navigationTop, "Expected drawer-mode docs content to follow the navigation slot in one column.");
    assert(drawerLayout.toggleDisplay !== "none", "Expected docs drawer toggle to remain available below the desktop breakpoint.");

    await page.setViewportSize({ width: 1100, height: 1000 });
    await page.reload({ waitUntil: "networkidle" });
    await waitForFonts(page);
    const desktopLayout = await page.evaluate(() => {
      const navigation = document.querySelector<HTMLElement>(".bf-docs-layout-navigation");
      const content = document.querySelector<HTMLElement>(".bf-docs-layout-content");
      const toggle = document.querySelector<HTMLElement>(".bf-side-navigation-toggle");
      if (!navigation || !content || !toggle) return null;
      const navigationRect = navigation.getBoundingClientRect();
      const contentRect = content.getBoundingClientRect();
      return {
        navigationWidth: navigationRect.width,
        contentWidth: contentRect.width,
        navigationTop: navigationRect.top,
        contentTop: contentRect.top,
        toggleDisplay: getComputedStyle(toggle).display
      };
    });
    assert(desktopLayout, "Expected docs desktop geometry.");
    assert(desktopLayout.contentWidth > desktopLayout.navigationWidth * 2, "Expected docs desktop content to occupy the six-column region beside the two-column navigation.");
    assert(Math.abs(desktopLayout.contentTop - desktopLayout.navigationTop) <= 1, "Expected docs desktop navigation and content to share a row.");
    assert(desktopLayout.toggleDisplay === "none", "Expected the drawer toggle to disappear when the static desktop navigation is active.");

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${origin}/demo/components/search-and-filter.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const wideControlBottoms = await page.locator(".bf-control-row > *").evaluateAll(elements => elements.map(element => {
      const rect = element.getBoundingClientRect();
      const marginEnd = Number.parseFloat(getComputedStyle(element).marginBlockEnd) || 0;
      return rect.bottom + marginEnd;
    }));
    assert(Math.max(...wideControlBottoms) - Math.min(...wideControlBottoms) <= 1, "Expected wide control-row children to align on their occupied bottom edge.");

    await page.setViewportSize({ width: 620, height: 1000 });
    await page.reload({ waitUntil: "networkidle" });
    await waitForFonts(page);
    const narrowControlTops = await page.locator(".bf-control-row > *").evaluateAll(elements => elements.map(element => element.getBoundingClientRect().top));
    assert(narrowControlTops.length === 3 && new Set(narrowControlTops.map(top => Math.round(top))).size > 1, "Expected narrow control-row children to wrap across more than one row.");

    await page.setViewportSize({ width: 1440, height: 1000 });
    for (const route of ["/demo/components/narrow-panel.html", "/demo/components/search-and-filter.html"] as const) {
      await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      for (const tier of ["editorial", "documentation", "app", "os"] as const) {
        await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
        await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
        const searchGeometry = await page.evaluate(() => {
          const boxes = Array.from(document.querySelectorAll<HTMLElement>(".bf-search-box, .bf-search-and-filter-box"));
          const expandedRoot = document.querySelector<HTMLElement>(".bf-search-and-filter:has(.bf-search-and-filter-panel[aria-hidden='false'])");
          const expandedBox = expandedRoot?.querySelector<HTMLElement>(".bf-search-and-filter-box");
          const expandedPanel = expandedRoot?.querySelector<HTMLElement>(".bf-search-and-filter-panel");
          const collapsedContainer = document.querySelector<HTMLElement>(".bf-search-and-filter-search-container[aria-expanded='false']");
          const heading = expandedRoot?.querySelector<HTMLElement>(".bf-filter-panel-section-heading");
          const canonicalHeading = heading ? document.createElement("h5") : null;
          if (canonicalHeading) {
            canonicalHeading.className = "bf-h5";
            canonicalHeading.style.cssText = "position:absolute;visibility:hidden";
            document.body.append(canonicalHeading);
          }
          const contractValues = Object.fromEntries([
            "--bf-interface-row-occupied-block-size",
            "--bf-interface-row-painted-block-size"
          ].map(property => {
            const probe = document.createElement("i");
            probe.style.cssText = "display:block;inset:0;position:fixed;visibility:hidden";
            probe.style.blockSize = `var(${property})`;
            document.body.appendChild(probe);
            const value = probe.getBoundingClientRect().height;
            probe.remove();
            return [property, value];
          }));
          const typeProperties = ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textTransform", "color"] as const;
          const result = {
            boxes: boxes.map(box => {
              const rect = box.getBoundingClientRect();
              return Array.from(box.querySelectorAll<HTMLElement>("button")).map(button => {
                const buttonRect = button.getBoundingClientRect();
                return { top: buttonRect.top - rect.top, bottom: buttonRect.bottom - rect.bottom, heightDelta: buttonRect.height - rect.height };
              });
            }),
            collapsed: collapsedContainer ? {
              height: collapsedContainer.getBoundingClientRect().height,
              marginEnd: Number.parseFloat(getComputedStyle(collapsedContainer).marginBlockEnd),
              occupied: contractValues["--bf-interface-row-occupied-block-size"],
              painted: contractValues["--bf-interface-row-painted-block-size"]
            } : null,
            panelOverlap: expandedBox && expandedPanel ? expandedBox.getBoundingClientRect().bottom - expandedPanel.getBoundingClientRect().top : null,
            headingTypeMatches: heading && canonicalHeading
              ? typeProperties.every(property => getComputedStyle(heading)[property] === getComputedStyle(canonicalHeading)[property])
              : null
          };
          canonicalHeading?.remove();
          return result;
        });
        assert(searchGeometry.boxes.flat().every(button => Math.abs(button.top) <= 0.1 && Math.abs(button.bottom) <= 0.1 && Math.abs(button.heightDelta) <= 0.1), `Expected ${tier} search actions on ${route} to stay inside the occupied input block: ${JSON.stringify(searchGeometry.boxes)}.`);
        if (route.endsWith("search-and-filter.html")) {
          assert(searchGeometry.collapsed && Math.abs(searchGeometry.collapsed.height - searchGeometry.collapsed.painted) <= 0.05 && Math.abs(searchGeometry.collapsed.height + searchGeometry.collapsed.marginEnd - searchGeometry.collapsed.occupied) <= 0.05, `Expected ${tier} collapsed search-and-filter to count its external row compensation exactly once: ${JSON.stringify(searchGeometry.collapsed)}.`);
          assert(searchGeometry.panelOverlap !== null && searchGeometry.panelOverlap <= 0.1, `Expected ${tier} search actions not to overlap the expanded filter panel; overlap=${searchGeometry.panelOverlap}.`);
          assert(searchGeometry.headingTypeMatches, `Expected ${tier} filter section headings to resolve exactly like the canonical bf-h5 role.`);
        }
      }
    }

    for (const [tier, title] of [["editorial", "Editorial"], ["documentation", "Documentation"], ["app", "App"], ["os", "OS"]] as const) {
      await page.goto(`${origin}/demo/tiers/${tier}.html`, { waitUntil: "networkidle" });
      await waitForFonts(page);
      const tierReferenceState = await page.evaluate(() => ({
        activeTier: document.body.dataset.bfTier,
        heading: document.querySelector("main h1")?.textContent?.trim(),
        section: document.querySelector(".pc-breadcrumbs .bf-breadcrumbs-item:first-child")?.textContent?.trim(),
        selectedTier: (document.querySelector("[data-page-chrome-tier-select]") as HTMLSelectElement | null)?.value,
        overflow: (() => {
          const main = document.querySelector<HTMLElement>("main");
          return main ? main.scrollWidth - main.clientWidth : Number.POSITIVE_INFINITY;
        })()
      }));
      assert(tierReferenceState.activeTier === tier && tierReferenceState.selectedTier === tier && tierReferenceState.heading === title && tierReferenceState.section === "Tiers" && tierReferenceState.overflow <= 1, `Expected the distinct ${title} tier-reference route to initialize and identify itself without overflow: ${JSON.stringify(tierReferenceState)}.`);
    }

    await page.setViewportSize({ width: 820, height: 800 });
    await page.goto(`${origin}/demo/components/tabs.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of ["editorial", "documentation", "app", "os"] as const) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => {
        const link = document.querySelector<HTMLLinkElement>("link[data-bundle-tier]");
        return document.body.dataset.bfTier === expectedTier && link?.dataset.bundleTier === expectedTier;
      }, tier);
      const tabRule = await page.evaluate(() => {
        const list = document.querySelector<HTMLElement>(".bf-tabs-list");
        const active = document.querySelector<HTMLElement>(".bf-tabs-link.is-active, .bf-tabs-link[aria-selected='true']");
        if (!list || !active) return null;
        const styles = getComputedStyle(active);
        const overlay = getComputedStyle(active, "::after");
        const compensation = Number.parseFloat(getComputedStyle(list).marginBlockEnd);
        const visibleBottom = active.getBoundingClientRect().bottom;
        const listBottom = list.getBoundingClientRect().bottom;
        return {
          boxShadow: overlay.boxShadow,
          occupiedGap: Math.abs(listBottom - visibleBottom),
          visibleGap: listBottom - visibleBottom,
          compensation,
          stripInset: Number.parseFloat(getComputedStyle(list, "::after").bottom),
          token: styles.getPropertyValue("--bf-bar-thickness").trim()
        };
      });
      assert(tabRule !== null && tabRule.occupiedGap <= 1.1 && Math.abs(tabRule.visibleGap) <= 1.1 && Math.abs(tabRule.stripInset) <= 1.1 && tabRule.compensation >= 0, `Expected ${tier} tab's visible underline to meet the strip while the container owns trailing closure; got ${JSON.stringify(tabRule)}.`);
      assert(tabRule.boxShadow.includes("-3px") && tabRule.boxShadow.includes("inset") && tabRule.token === "0.1875rem", `Expected ${tier} active tab rule to paint the shared inset 3px/0.1875rem emphasis bar; got ${tabRule.boxShadow}/${tabRule.token}.`);

      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      await page.setViewportSize({ width: 390, height: 800 });
      const longListSelector = ".bf-tabs-list[aria-label='Project sections']";
      const measureLongTabs = () => page.evaluate(selector => {
        const list = document.querySelector<HTMLElement>(selector);
        const tabs = list?.closest<HTMLElement>(".bf-tabs");
        const parent = tabs?.parentElement;
        if (!list || !tabs || !parent) return null;
        const listRect = list.getBoundingClientRect();
        const items = Array.from(list.querySelectorAll<HTMLElement>(".bf-tabs-item"));
        const links = Array.from(list.querySelectorAll<HTMLElement>(".bf-tabs-link"));
        const linkRects = links.map(link => link.getBoundingClientRect());
        const active = list.querySelector<HTMLElement>(".bf-tabs-link[aria-selected='true']");
        const activeRect = active?.getBoundingClientRect();
        return {
          activeIndex: active ? links.indexOf(active) : -1,
          activeOccupiedGap: activeRect ? Math.abs(listRect.bottom - activeRect.bottom) : null,
          activeVisibleGap: activeRect ? listRect.bottom - activeRect.bottom : null,
          activeCompensation: Number.parseFloat(getComputedStyle(list).marginBlockEnd),
          stripInset: Number.parseFloat(getComputedStyle(list, "::after").bottom),
          activeBoxShadow: active ? getComputedStyle(active, "::after").boxShadow : "",
          activeVisible: activeRect ? activeRect.left >= listRect.left - 1 && activeRect.right <= listRect.right + 1 : false,
          clipped: [...items, ...links].filter(element => element.scrollWidth > element.clientWidth).map(element => element.textContent?.trim()),
          componentOverflow: tabs.getBoundingClientRect().right - parent.getBoundingClientRect().right,
          focusIndex: links.indexOf(document.activeElement as HTMLElement),
          listClient: list.clientWidth,
          listScroll: list.scrollWidth,
          maxOverlap: Math.max(0, ...linkRects.slice(1).map((rect, index) => linkRects[index].right - rect.left)),
          overflowX: getComputedStyle(list).overflowX,
          scrollLeft: list.scrollLeft,
          tabCount: links.length
        };
      }, longListSelector);
      const narrowTabs = await measureLongTabs();
      assert(narrowTabs !== null && narrowTabs.tabCount === 6, `Expected the ${tier} long tab-list specimen to render six tabs.`);
      assert(narrowTabs.overflowX === "auto" && narrowTabs.listScroll > narrowTabs.listClient + 1 && narrowTabs.componentOverflow <= 1, `Expected the ${tier} long tab list to scroll inside its own box at 390px rather than overflow its container: ${JSON.stringify(narrowTabs)}.`);
      assert(narrowTabs.maxOverlap <= 0.5 && narrowTabs.clipped.length === 0, `Expected ${tier} tab items to keep their content width at 390px with no overlap or clipped labels: ${JSON.stringify(narrowTabs)}.`);

      await page.locator(`${longListSelector} .bf-tabs-link`).first().focus();
      await page.keyboard.press("End");
      const endTabs = await measureLongTabs();
      assert(endTabs !== null && endTabs.activeIndex === 5 && endTabs.focusIndex === 5 && endTabs.activeVisible && endTabs.scrollLeft > 0, `Expected End to select, focus and scroll the last ${tier} tab into view: ${JSON.stringify(endTabs)}.`);
      assert(endTabs.activeOccupiedGap !== null && endTabs.activeOccupiedGap <= 1.1 && endTabs.activeVisibleGap !== null && Math.abs(endTabs.activeVisibleGap) <= 1.1 && Math.abs(endTabs.stripInset) <= 1.1 && endTabs.activeCompensation >= 0 && !endTabs.activeBoxShadow.includes("-3px"), `Expected the scrolled ${tier} active tab to meet the strip, its container to close the block, and its focus ring to replace the underline while focused (SP-17): ${JSON.stringify(endTabs)}.`);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const blurredTabs = await measureLongTabs();
      assert(blurredTabs !== null && blurredTabs.activeBoxShadow.includes("-3px"), `Expected the scrolled ${tier} active tab underline to return once focus leaves: ${JSON.stringify(blurredTabs)}.`);
      await page.locator(`${longListSelector} .bf-tabs-link[aria-selected='true']`).focus();
      await page.keyboard.press("Home");
      const homeTabs = await measureLongTabs();
      assert(homeTabs !== null && homeTabs.activeIndex === 0 && homeTabs.focusIndex === 0 && homeTabs.activeVisible, `Expected Home to return the ${tier} long tab list to its first tab: ${JSON.stringify(homeTabs)}.`);
      await page.setViewportSize({ width: 820, height: 800 });
    }

    await page.goto(`${origin}/demo/components/notice.html`, { waitUntil: "networkidle" });
    const noticeSemantics = await page.locator(".bf-notice").evaluateAll(elements => elements.map(element => {
      const styles = getComputedStyle(element);
      const overlay = getComputedStyle(element, "::after");
      const probe = document.createElement("i");
      probe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-stroke-width);block-size:1px";
      element.append(probe);
      const paintedWidth = probe.getBoundingClientRect().width;
      probe.remove();
      return {
        barThickness: paintedWidth,
        barThicknessToken: styles.getPropertyValue("--bf-bar-thickness").trim(),
        layoutBorder: Number.parseFloat(styles.borderInlineStartWidth),
        overlayPointerEvents: overlay.pointerEvents,
        overlayShadow: overlay.boxShadow,
        role: element.getAttribute("role"),
        titleTag: element.querySelector(".bf-notice-title")?.tagName ?? null
      };
    }));
    assert(noticeSemantics.length === 5, "Expected all five notice variants in the semantic fixture.");
    assert(noticeSemantics.every(notice => notice.role === "note" && notice.titleTag === "H2"), "Expected static notices to retain note landmarks and semantic h2 titles.");
    assert(noticeSemantics.every(notice => notice.barThickness === 3 && notice.barThicknessToken === "0.1875rem" && notice.layoutBorder === 0 && notice.overlayPointerEvents === "none" && notice.overlayShadow !== "none"), "Expected every notice variant to paint the shared 3px/0.1875rem emphasis bar in a pointer-transparent overlay without a layout border.");

    await page.setContent(`<!doctype html><link rel="stylesheet" href="${origin}/dist/tiers/editorial/styles.css"><body class="bf-theme">Scoped reset</body>`);
    await page.waitForFunction(() => Array.from(document.styleSheets).some(sheet => sheet.href?.includes("/dist/tiers/editorial/styles.css")));
    const unscopedMargin = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.body).margin));
    await page.evaluate(() => document.body.classList.add("bf-page-shell"));
    const scopedMargin = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.body).margin));
    assert(unscopedMargin > 0, "Expected a tier import alone to preserve the user-agent body margin.");
    assert(scopedMargin === 0, "Expected the explicit page-shell class to opt into a full-bleed body reset.");
  } finally {
    await browser.close();
  }
}

async function verifyAdversarialResponsiveGeometry(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });

    await page.goto(`${origin}/demo/components/article-pagination.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => {
        const link = document.querySelector<HTMLLinkElement>("link[data-bundle-tier]");
        return document.body.dataset.bfTier === expectedTier && link?.dataset.bundleTier === expectedTier;
      }, tier);
      const measurements = await page.evaluate((widths) => {
        const nav = document.querySelector<HTMLElement>(".article-pagination-demo-narrow .bf-article-pagination");
        if (!nav) return null;
        const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        const baselinePx = Number.parseFloat(getComputedStyle(nav).getPropertyValue("--bf-baseline")) * rootFontSize;
        const gapProbe = document.createElement("i");
        gapProbe.style.cssText = "inline-size:var(--bf-leading-mark-gap);position:absolute;visibility:hidden";
        nav.append(gapProbe);
        const markGapPx = gapProbe.getBoundingClientRect().width;
        gapProbe.remove();
        const boundaryNavs = Array.from(document.querySelectorAll<HTMLElement>("[aria-label='First documentation page'], [aria-label='Last documentation page']"));

        const widthsMeasured = widths.map(width => {
          nav.style.inlineSize = `${width}rem`;
          const navRect = nav.getBoundingClientRect();
          const links = Array.from(nav.querySelectorAll<HTMLElement>(".bf-article-pagination-link"));
          const linkRects = links.map(link => link.getBoundingClientRect());
          const visibleTextEdgeDeltas = links.map(link => {
            const labelRect = link.querySelector<HTMLElement>(".bf-article-pagination-label")?.getBoundingClientRect();
            const titleRect = link.querySelector<HTMLElement>(".bf-article-pagination-title")?.getBoundingClientRect();
            if (!labelRect || !titleRect || labelRect.width <= 1.1) return null;
            return link.classList.contains("is-next")
              ? Math.abs(labelRect.right - titleRect.right)
              : Math.abs(labelRect.left - titleRect.left);
          }).filter((delta): delta is number => delta !== null);
          const boundaries = boundaryNavs.map(boundaryNav => {
            boundaryNav.style.inlineSize = `${width}rem`;
            const boundaryNavRect = boundaryNav.getBoundingClientRect();
            const boundaryLink = boundaryNav.querySelector<HTMLElement>(".bf-article-pagination-link");
            const boundaryRect = boundaryLink?.getBoundingClientRect();
            return boundaryRect ? {
              direction: boundaryLink?.classList.contains("is-next") ? "next" : "previous",
              navWidth: boundaryNavRect.width,
              width: boundaryRect.width,
              startOffset: boundaryRect.left - boundaryNavRect.left,
              endOffset: boundaryNavRect.right - boundaryRect.right
            } : null;
          }).filter((boundary): boundary is NonNullable<typeof boundary> => boundary !== null);

          return {
            width,
            navWidth: navRect.width,
            baselinePx,
            columnCount: new Set(linkRects.map(rect => Math.round(rect.left * 10))).size,
            rowCount: new Set(linkRects.map(rect => Math.round(rect.top * 10))).size,
            linkWidths: linkRects.map(rect => rect.width),
            baselineDeltas: linkRects.map(rect => {
              const remainder = rect.height % baselinePx;
              return Math.min(remainder, baselinePx - remainder);
            }),
            expectedGap: width < 28.75 ? 0 : markGapPx,
            visibleTextEdgeDeltas,
            boundaries,
            overflow: Math.max(0, nav.scrollWidth - nav.clientWidth)
          };
        });

        const reversed = nav.cloneNode(true) as HTMLElement;
        reversed.style.cssText = "inline-size: 42rem; position: fixed; inset-block-start: -10000px; inset-inline-start: 0; visibility: hidden;";
        if (reversed.firstElementChild && reversed.lastElementChild) {
          reversed.insertBefore(reversed.lastElementChild, reversed.firstElementChild);
        }
        document.body.append(reversed);
        const reversedPreviousRect = reversed.querySelector<HTMLElement>(".is-previous")?.getBoundingClientRect();
        const reversedNextRect = reversed.querySelector<HTMLElement>(".is-next")?.getBoundingClientRect();
        const sourceOrderIndependent = Boolean(reversedPreviousRect && reversedNextRect && reversedPreviousRect.left < reversedNextRect.left);
        reversed.remove();

        return { widthsMeasured, sourceOrderIndependent };
      }, [19, 28.74, 28.75, 29, 38.25, 42]);

      assert(measurements, `Expected article-pagination threshold measurements for ${tier}.`);
      assert(measurements.sourceOrderIndependent, `Expected ${tier} article-pagination direction modifiers to place reversed-source links logically.`);
      for (const measurement of measurements.widthsMeasured) {
        const compact = measurement.width < 28.75;
        assert(measurement.columnCount === 2, `Expected ${tier} article pagination at ${measurement.width}rem to retain two logical destinations, got ${measurement.columnCount}.`);
        assert(measurement.rowCount === 1, `Expected ${tier} article pagination at ${measurement.width}rem to retain one row, got ${measurement.rowCount}.`);
        assert(Math.abs((measurement.linkWidths[0] + measurement.linkWidths[1] + measurement.expectedGap) - measurement.navWidth) <= 1, `Expected ${tier} article pagination at ${measurement.width}rem to fill the row without overflow or a missing gap.`);
        if (compact) {
          assert(Math.abs(measurement.linkWidths[0] - (measurement.baselinePx * 7)) <= 1, `Expected ${tier} compact previous link at ${measurement.width}rem to map Vanilla's combined 7-unit inline reservation.`);
          assert(measurement.linkWidths[0] < measurement.linkWidths[1], `Expected ${tier} compact previous link at ${measurement.width}rem to leave remaining space to next.`);
        } else {
          assert(Math.abs(measurement.linkWidths[0] - measurement.linkWidths[1]) <= 1, `Expected ${tier} article destinations at ${measurement.width}rem to retain equal Vanilla halves.`);
        }
        assert(measurement.visibleTextEdgeDeltas.every(delta => delta <= 0.1), `Expected ${tier} article-pagination label/title text edges to align at ${measurement.width}rem; deltas=${measurement.visibleTextEdgeDeltas.join(", ")}.`);
        for (const boundary of measurement.boundaries) {
          const expectedBoundaryWidth = compact ? boundary.navWidth : (boundary.navWidth - measurement.expectedGap) / 2;
          assert(Math.abs(boundary.width - expectedBoundaryWidth) <= 1, `Expected ${tier} ${boundary.direction}-only destination at ${measurement.width}rem to occupy the ${compact ? "full row" : "directional half"}.`);
          assert(compact || (boundary.direction === "previous" ? boundary.startOffset <= 1 : boundary.endOffset <= 1), `Expected ${tier} ${boundary.direction}-only destination at ${measurement.width}rem to align to its logical edge.`);
        }
        assert(measurement.baselineDeltas.every(delta => delta <= 0.11), `Expected ${tier} article links at ${measurement.width}rem to retain baseline-snapped block sizes; deltas=${measurement.baselineDeltas.join(", ")}.`);
        assert(measurement.overflow <= 1, `Expected ${tier} article pagination at ${measurement.width}rem to avoid inline overflow, got ${measurement.overflow}px.`);
      }
    }

    await page.goto(`${origin}/demo/components/tiered-list.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => {
        const link = document.querySelector<HTMLLinkElement>("link[data-bundle-tier]");
        return document.body.dataset.bfTier === expectedTier && link?.dataset.bundleTier === expectedTier;
      }, tier);
      const measurements = await page.evaluate((widths) => {
        const selectors = {
          default: ".bf-tiered-list:not(.is-description-full-width):not(.is-list-full-width):not(.is-flush):not(.is-triple)",
          flush: ".bf-tiered-list.is-flush",
          triple: ".bf-tiered-list.is-triple"
        } as const;

        return widths.map(width => {
          const variants = Object.fromEntries(Object.entries(selectors).map(([name, selector]) => {
            const component = document.querySelector<HTMLElement>(selector);
            const items = component?.matches("ol.bf-tiered-list, ul.bf-tiered-list")
              ? component
              : component?.querySelector<HTMLElement>(".bf-tiered-list-items");
            const item = component?.querySelector<HTMLElement>(".bf-tiered-list-item");
            const rule = item?.querySelector<HTMLElement>("hr");
            const title = item?.querySelector<HTMLElement>(".bf-tiered-list-item-title, .bf-tiered-list-item-label");
            const description = item?.querySelector<HTMLElement>(".bf-tiered-list-item-description, .bf-tiered-list-item-role, .bf-tiered-list-item-value");
            if (!component || !items || !item || !rule || !title || !description) return [name, null];

            component.style.inlineSize = `${width}rem`;
            const stackProbe = document.createElement("div");
            stackProbe.className = "bf-stack";
            stackProbe.style.cssText = "position:absolute;visibility:hidden";
            component.append(stackProbe);
            const expectedItemsGap = Number.parseFloat(getComputedStyle(stackProbe).rowGap);
            stackProbe.remove();
            const itemsStyle = getComputedStyle(items);
            const itemRect = item.getBoundingClientRect();
            const ruleRect = rule.getBoundingClientRect();
            const titleRect = title.getBoundingClientRect();
            const descriptionRect = description.getBoundingClientRect();
            const gridColumns = getComputedStyle(item).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length;
            return [name, {
              gridColumns,
              itemsDisplay: itemsStyle.display,
              itemsGap: Number.parseFloat(itemsStyle.rowGap),
              expectedItemsGap,
              overflow: Math.max(0, component.scrollWidth - component.clientWidth),
              ruleStartOffset: ruleRect.left - itemRect.left,
              ruleEndDelta: itemRect.right - ruleRect.right,
              ruleBottom: ruleRect.bottom,
              titleStartOffset: titleRect.left - itemRect.left,
              titleTop: titleRect.top,
              descriptionStartOffset: descriptionRect.left - itemRect.left,
              descriptionTop: descriptionRect.top
            }];
          }));

          return { width, variants };
        });
      }, [38.74, 38.75]);

      assert(measurements, `Expected tiered-list threshold measurements for ${tier}.`);
      for (const measurement of measurements) {
        const { default: defaultVariant, flush, triple } = measurement.variants;
        assert(defaultVariant && flush && triple, `Expected all displayed tiered-list variants at ${measurement.width}rem for ${tier}.`);
        const aboveBreakpoint = measurement.width === 38.75;
        assert(defaultVariant.gridColumns === (aboveBreakpoint ? 8 : 1), `Expected ${tier} default tiered list at ${measurement.width}rem to use ${aboveBreakpoint ? "eight" : "one"} explicit column(s), got ${defaultVariant.gridColumns}.`);
        assert(flush.gridColumns === 2, `Expected ${tier} flush tiered list at ${measurement.width}rem to retain two explicit columns, got ${flush.gridColumns}.`);
        assert(triple.gridColumns === 3, `Expected ${tier} triple tiered list at ${measurement.width}rem to retain three explicit columns, got ${triple.gridColumns}.`);

        for (const [name, variant] of Object.entries(measurement.variants)) {
          assert(variant.itemsDisplay === "grid", `Expected ${tier} ${name} tiered-list items to own a grid stack.`);
          assert(Math.abs(variant.itemsGap - variant.expectedItemsGap) <= 0.1, `Expected ${tier} ${name} tiered-list items to own the default shallow stack gap, got ${variant.itemsGap}px instead of ${variant.expectedItemsGap}px.`);
        }

        for (const [name, variant] of Object.entries({ flush, triple })) {
          assert(variant.overflow <= 1, `Expected ${tier} ${name} tiered list at ${measurement.width}rem to avoid inline overflow.`);
          assert(Math.abs(variant.ruleStartOffset) <= 1 && Math.abs(variant.ruleEndDelta) <= 1, `Expected ${tier} ${name} tiered-list rule at ${measurement.width}rem to span its explicit row.`);
          assert(variant.ruleBottom <= variant.titleTop + 1, `Expected ${tier} ${name} tiered-list rule at ${measurement.width}rem to remain above its heading.`);
        }

        assert(defaultVariant.overflow <= 1, `Expected ${tier} default tiered list at ${measurement.width}rem to avoid inline overflow.`);
        assert(defaultVariant.ruleBottom <= defaultVariant.titleTop + 1, `Expected ${tier} default tiered-list rule at ${measurement.width}rem to remain above its heading.`);
        if (aboveBreakpoint) {
          assert(defaultVariant.ruleStartOffset > 1, `Expected ${tier} hanging-indent rule to begin inside the grid at 38.75rem.`);
          assert(Math.abs(defaultVariant.ruleStartOffset - defaultVariant.titleStartOffset) <= 1, `Expected ${tier} hanging-indent rule and heading to share their start line at 38.75rem.`);
          assert(Math.abs(defaultVariant.ruleEndDelta) <= 1, `Expected ${tier} hanging-indent rule to end at the row boundary at 38.75rem.`);
          assert(defaultVariant.descriptionStartOffset > defaultVariant.titleStartOffset && Math.abs(defaultVariant.descriptionTop - defaultVariant.titleTop) <= 1, `Expected ${tier} hanging-indent title and description to share a row in distinct columns at 38.75rem.`);
        } else {
          assert(Math.abs(defaultVariant.ruleStartOffset) <= 1 && Math.abs(defaultVariant.ruleEndDelta) <= 1, `Expected ${tier} default tiered-list rule below 38.75rem to span the single-column row.`);
          assert(defaultVariant.descriptionTop > defaultVariant.titleTop, `Expected ${tier} default tiered-list content below 38.75rem to stack.`);
        }
      }
    }

    await page.goto(`${origin}/demo/components/equal-height-row.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    for (const tier of tiers) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expectedTier => {
        const link = document.querySelector<HTMLLinkElement>("link[data-bundle-tier]");
        return document.body.dataset.bfTier === expectedTier && link?.dataset.bundleTier === expectedTier;
      }, tier);
      const measurement = await page.evaluate(() => {
        const row = document.querySelector<HTMLElement>(".bf-equal-height-row:not(.is-wrap)");
        if (!row) return null;
        row.style.inlineSize = "65rem";
        const columns = Array.from(row.querySelectorAll<HTMLElement>(":scope > .bf-equal-height-row-col"));
        const columnRects = columns.map(column => column.getBoundingClientRect());
        const itemRows = columns.map(column => Array.from(column.querySelectorAll<HTMLElement>(":scope > .bf-equal-height-row-item")).map(item => {
          const rect = item.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom };
        }));
        return {
          supportsSubgrid: CSS.supports("grid-template-rows", "subgrid"),
          parentGridColumns: getComputedStyle(row).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length,
          overflow: Math.max(0, row.scrollWidth - row.clientWidth),
          columnTops: columnRects.map(rect => rect.top),
          columnBottoms: columnRects.map(rect => rect.bottom),
          itemRows
        };
      });

      assert(measurement, `Expected equal-height-row measurements for ${tier}.`);
      assert(measurement.supportsSubgrid, "Expected the component browser to support CSS subgrid.");
      assert(measurement.parentGridColumns === 8, `Expected ${tier} equal-height row at 65rem to expose the eight-column parent grid, got ${measurement.parentGridColumns}.`);
      assert(measurement.itemRows.length === 4 && measurement.itemRows.every(rows => rows.length === 2), `Expected ${tier} equal-height fixture to expose four two-row columns.`);
      assert(measurement.overflow <= 1, `Expected ${tier} equal-height row at 65rem to avoid inline overflow.`);

      const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
      assert(spread(measurement.columnTops) <= 0.1 && spread(measurement.columnBottoms) <= 0.1, `Expected ${tier} equal-height columns to share their outer row bounds.`);
      for (const rowIndex of [0, 1]) {
        const rowTops = measurement.itemRows.map(rows => rows[rowIndex].top);
        const rowBottoms = measurement.itemRows.map(rows => rows[rowIndex].bottom);
        assert(spread(rowTops) <= 0.1 && spread(rowBottoms) <= 0.1, `Expected ${tier} equal-height subgrid row ${rowIndex + 1} to align across columns.`);
      }
    }
  } finally {
    await browser.close();
  }
}

async function verifyDirectAndClassSurfaceGeometry(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const expectedCapPx = { editorial: 1440, documentation: 1280, app: 960, os: 960 } as const;
  const expectedPanelPaddingPx = { editorial: 16, documentation: 12, app: 12, os: 8 } as const;
  const expectedPanelInlinePx = { editorial: 32, documentation: 32, app: 32, os: 32 } as const;
  const expectedPanelGapPx = { editorial: 24, documentation: 20, app: 20, os: 24 } as const;
  const expectedTooltipBlockPx = { editorial: 0, documentation: 4, app: 4, os: 0 } as const;
  const expectedTooltipInlinePx = { editorial: 8, documentation: 8, app: 8, os: 4 } as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 900 } });
    const readGeometry = async (stylesheet: string, bodyClass: string) => {
      await page.setContent(`<!doctype html>
        <link rel="stylesheet" href="${origin}/demo/demo-fonts.css">
        <link rel="stylesheet" href="${origin}${stylesheet}">
        <body class="bf-theme ${bodyClass}" style="margin:0">
          <div class="bf-page"><div class="bf-grid"><span>Fluid grid</span></div></div>
          <div class="bf-fixed-width is-start-aligned">Bounded row</div>
          <span class="bf-field-boundary"><input class="bf-input" value="Parity"></span>
          <button class="bf-button">Parity</button>
          <span class="bf-field-boundary"><input class="bf-input is-nested" type="text" value="Nested parity"></span>
          <table class="bf-table"><tbody><tr><td>Table parity</td></tr></tbody></table>
          <section class="bf-panel"><header class="bf-panel-header"><h2 class="bf-panel-title">Parity</h2></header><footer class="bf-panel-footer"><button class="bf-panel-toggle">Footer</button></footer></section>
          <span class="bf-tooltip"><button class="bf-button">Tip</button><p class="bf-tooltip-message"><span class="bf-tooltip-text">Metric tip</span></p></span>
          <span class="bf-tooltip is-detached"><button class="bf-button">Detached</button><p class="bf-tooltip-message"><span class="bf-tooltip-text">Detached tip</span></p></span>
          <span class="bf-status-label">Parity</span>
        </body>`);
      await page.waitForFunction(expected => Array.from(document.styleSheets).some(sheet => sheet.href?.includes(expected)), stylesheet);
      await waitForFonts(page);

      return page.evaluate(() => {
        const input = document.querySelector<HTMLElement>(".bf-input");
        const inputBoundary = input?.closest<HTMLElement>(".bf-field-boundary");
        const button = document.querySelector<HTMLElement>(".bf-button");
        const nestedInput = document.querySelector<HTMLElement>(".bf-input.is-nested");
        const nestedInputBoundary = nestedInput?.closest<HTMLElement>(".bf-field-boundary");
        const tableRow = document.querySelector<HTMLElement>(".bf-table tr");
        const panel = document.querySelector<HTMLElement>(".bf-panel");
        const header = document.querySelector<HTMLElement>(".bf-panel-header");
        const footer = document.querySelector<HTMLElement>(".bf-panel-footer");
        const status = document.querySelector<HTMLElement>(".bf-status-label");
        const appPage = document.querySelector<HTMLElement>(".bf-page");
        const appGrid = appPage?.querySelector<HTMLElement>(".bf-grid");
        const fixedWidth = document.querySelector<HTMLElement>(".bf-fixed-width");
        const tooltip = document.querySelector<HTMLElement>(".bf-tooltip:not(.is-detached) .bf-tooltip-message");
        const tooltipText = tooltip?.querySelector<HTMLElement>(".bf-tooltip-text");
        const detachedTooltip = document.querySelector<HTMLElement>(".bf-tooltip.is-detached .bf-tooltip-message");
        if (!input || !inputBoundary || !button || !nestedInput || !nestedInputBoundary || !tableRow || !panel || !header || !footer || !status || !appPage || !appGrid || !fixedWidth || !tooltip || !tooltipText || !detachedTooltip) {
          throw new Error("Missing surface parity fixture.");
        }

        const contractValues = Object.fromEntries([
          "--bf-body-line-height",
          "--bf-in-box-row-padding-block-end",
          "--bf-in-box-row-padding-block-start",
          "--bf-nested-row-painted-block-size",
          "--bf-interface-row-compensation-block-end",
          "--bf-interface-row-occupied-block-size",
          "--bf-interface-row-painted-block-size"
        ].map(property => {
          const probe = document.createElement("i");
          probe.style.cssText = "display:block;inset:0;position:fixed;visibility:hidden";
          probe.style.blockSize = `var(${property})`;
          document.body.appendChild(probe);
          const value = probe.getBoundingClientRect().height;
          probe.remove();
          return [property, value];
        }));

        const inputStyles = getComputedStyle(inputBoundary);
        const buttonStyles = getComputedStyle(button);
        const panelStyles = getComputedStyle(panel);
        const headerStyles = getComputedStyle(header);
        const footerStyles = getComputedStyle(footer);
        const tooltipStyles = getComputedStyle(tooltip);
        const tooltipTextStyles = getComputedStyle(tooltipText);
        return {
          inputHeight: inputBoundary.getBoundingClientRect().height,
          inputMarginBottom: Number.parseFloat(inputStyles.marginBottom) || 0,
          buttonHeight: button.getBoundingClientRect().height,
          buttonMarginBottom: Number.parseFloat(buttonStyles.marginBottom) || 0,
          bodyLine: contractValues["--bf-body-line-height"],
          inBoxPaddingEnd: contractValues["--bf-in-box-row-padding-block-end"],
          inBoxPaddingStart: contractValues["--bf-in-box-row-padding-block-start"],
          nestedPainted: contractValues["--bf-nested-row-painted-block-size"],
          nestedInputHeight: nestedInputBoundary.getBoundingClientRect().height,
          regularCompensation: contractValues["--bf-interface-row-compensation-block-end"],
          regularOccupied: contractValues["--bf-interface-row-occupied-block-size"],
          regularPainted: contractValues["--bf-interface-row-painted-block-size"],
          tableRowHeight: tableRow.getBoundingClientRect().height,
          panelPaddingStart: Number.parseFloat(panelStyles.paddingBlockStart) || 0,
          panelPaddingEnd: Number.parseFloat(panelStyles.paddingBlockEnd) || 0,
          panelPaddingInlineStart: Number.parseFloat(panelStyles.paddingInlineStart) || 0,
          panelPaddingInlineEnd: Number.parseFloat(panelStyles.paddingInlineEnd) || 0,
          panelGap: Number.parseFloat(panelStyles.gap) || 0,
          headerPadding: Number.parseFloat(headerStyles.paddingBlockStart) + Number.parseFloat(headerStyles.paddingBlockEnd) + Number.parseFloat(headerStyles.paddingInlineStart) + Number.parseFloat(headerStyles.paddingInlineEnd),
          footerPaddingEnd: Number.parseFloat(footerStyles.paddingBlockEnd) || 0,
          footerPaddingInlineStart: Number.parseFloat(footerStyles.paddingInlineStart) || 0,
          statusHeight: status.getBoundingClientRect().height,
          pageWidth: appPage.getBoundingClientRect().width,
          gridWidth: appGrid.getBoundingClientRect().width,
          fixedStart: fixedWidth.getBoundingClientRect().left,
          fixedWidth: fixedWidth.getBoundingClientRect().width,
          tooltipArrowPresent: getComputedStyle(tooltip, "::before").content === "none" ? 0 : 1,
          tooltipBlockEnd: Number.parseFloat(tooltipStyles.paddingBlockEnd) || 0,
          tooltipBlockStart: Number.parseFloat(tooltipStyles.paddingBlockStart) || 0,
          tooltipContainmentDelta: tooltip.getBoundingClientRect().height
            - (Number.parseFloat(tooltipStyles.paddingBlockStart) || 0)
            - (Number.parseFloat(tooltipStyles.paddingBlockEnd) || 0)
            - tooltipText.getBoundingClientRect().height
            - (Number.parseFloat(tooltipTextStyles.marginBlockEnd) || 0),
          tooltipDetachedArrowAbsent: getComputedStyle(detachedTooltip, "::before").content === "none" ? 1 : 0,
          tooltipInlineEnd: Number.parseFloat(tooltipStyles.paddingInlineEnd) || 0,
          tooltipInlineStart: Number.parseFloat(tooltipStyles.paddingInlineStart) || 0,
          tooltipTextMarginEnd: Number.parseFloat(tooltipTextStyles.marginBlockEnd) || 0,
          tooltipTextPaddingEnd: Number.parseFloat(tooltipTextStyles.paddingBlockEnd) || 0,
          tooltipTextPaddingStart: Number.parseFloat(tooltipTextStyles.paddingBlockStart) || 0
        };
      });
    };

    const directCaps: number[] = [];
    for (const tier of tiers) {
      const direct = await readGeometry(`/dist/tiers/${tier}/styles.css`, "");
      const classSwitched = await readGeometry("/dist/tiers/editorial/styles.css", `bf-tier-${tier}`);

      for (const key of Object.keys(direct) as Array<keyof typeof direct>) {
        assert(
          Math.abs(direct[key] - classSwitched[key]) <= 0.05,
          `Expected direct ${tier} ${key} (${direct[key]}px) to match class-switched geometry (${classSwitched[key]}px).`
        );
      }

      assert(Math.abs(direct.fixedWidth - expectedCapPx[tier]) <= 1, `Expected direct ${tier} bf-fixed-width to resolve to ${expectedCapPx[tier]}px, got ${direct.fixedWidth}px.`);
      assert(Math.abs(direct.fixedStart) <= 1 && Math.abs(classSwitched.fixedStart) <= 1, `Expected direct/scoped ${tier} fixed rows to remain aligned to the logical start; direct=${direct.fixedStart}px, scoped=${classSwitched.fixedStart}px.`);
      assert(direct.panelPaddingStart === expectedPanelPaddingPx[tier] && direct.panelPaddingEnd === expectedPanelPaddingPx[tier], `Expected direct ${tier} panel roots to own ${expectedPanelPaddingPx[tier]}px block padding, got ${direct.panelPaddingStart}/${direct.panelPaddingEnd}px.`);
      assert(direct.panelPaddingInlineStart === expectedPanelInlinePx[tier] && direct.panelPaddingInlineEnd === expectedPanelInlinePx[tier] && direct.panelGap === expectedPanelGapPx[tier], `Expected direct ${tier} panel roots to own ${expectedPanelInlinePx[tier]}px responsive grid-gutter insets and ${expectedPanelGapPx[tier]}px group gap: ${JSON.stringify(direct)}.`);
      assert(direct.headerPadding === 0 && direct.footerPaddingEnd === 0 && direct.footerPaddingInlineStart === 0, `Expected direct ${tier} panel sections to add no padding inside the root-owned surface inset: ${JSON.stringify(direct)}.`);
      assert(direct.tooltipInlineStart === expectedTooltipInlinePx[tier] && direct.tooltipInlineEnd === expectedTooltipInlinePx[tier] && direct.tooltipBlockStart === expectedTooltipBlockPx[tier] && direct.tooltipBlockEnd === expectedTooltipBlockPx[tier], `Expected direct ${tier} Tooltip outer compact padding to resolve from the ${expectedTooltipInlinePx[tier]}px field role and ${expectedTooltipBlockPx[tier]}px compact block role: ${JSON.stringify(direct)}.`);
      assert(Math.abs(direct.tooltipContainmentDelta) <= 0.05 && direct.tooltipTextPaddingStart > 0 && direct.tooltipTextPaddingEnd === 0 && direct.tooltipTextMarginEnd >= direct.tooltipTextPaddingStart, `Expected direct ${tier} Tooltip to contain its inner metric nudge and SP13 end compensation independently from outer padding: ${JSON.stringify(direct)}.`);
      assert(direct.tooltipArrowPresent === 1 && direct.tooltipDetachedArrowAbsent === 1, `Expected direct ${tier} Tooltip arrow anatomy to remain present while detached mode suppresses it: ${JSON.stringify(direct)}.`);
      assert(Math.abs(direct.regularPainted + direct.regularCompensation - direct.regularOccupied) <= 0.05, `Expected direct ${tier} painted row plus compensation to equal its occupied row: ${JSON.stringify(direct)}.`);
      assert(Math.abs(direct.inputHeight + direct.inputMarginBottom - direct.regularOccupied) <= 0.05 && Math.abs(direct.buttonHeight + direct.buttonMarginBottom - direct.regularOccupied) <= 0.05, `Expected direct ${tier} fields and buttons to consume one complete regular occupied row: ${JSON.stringify(direct)}.`);
      assert(Math.abs(direct.bodyLine + direct.inBoxPaddingStart + direct.inBoxPaddingEnd - direct.regularOccupied) <= 0.05, `Expected direct ${tier} in-box start, body line, and end compensation to equal the occupied row: ${JSON.stringify(direct)}.`);
      assert(Math.abs(direct.nestedInputHeight - direct.nestedPainted) <= 0.05 && direct.nestedInputHeight <= direct.bodyLine + 0.05, `Expected direct ${tier} nested framed fields to use the derived paint ledger and fit inside the host body line: ${JSON.stringify(direct)}.`);
      assert(Math.abs(direct.tableRowHeight - direct.regularOccupied) <= 0.1, `Expected direct ${tier} table rows to absorb the shared occupied contract in-box: ${JSON.stringify(direct)}.`);
      directCaps.push(direct.fixedWidth);
      if (tier === "app") {
        assert(direct.pageWidth > direct.fixedWidth + 100 && direct.gridWidth > direct.fixedWidth + 100, `Expected direct App bf-page/grid to stay fluid beyond the ${direct.fixedWidth}px fixed-width cap; page=${direct.pageWidth}px, grid=${direct.gridWidth}px.`);
        assert(classSwitched.pageWidth > classSwitched.fixedWidth + 100 && classSwitched.gridWidth > classSwitched.fixedWidth + 100, `Expected class-switched App bf-page/grid to stay fluid beyond the ${classSwitched.fixedWidth}px fixed-width cap; page=${classSwitched.pageWidth}px, grid=${classSwitched.gridWidth}px.`);
      } else {
        assert(direct.pageWidth <= expectedCapPx[tier] + 1, `Expected ${tier} bf-page to retain its ${expectedCapPx[tier]}px cap, got ${direct.pageWidth}px.`);
      }
    }
    assert(directCaps.every((cap, index) => index === 0 || cap <= directCaps[index - 1]), `Expected rendered fixed-width caps to be non-increasing, got ${directCaps.join(" >= ")}px.`);
  } finally {
    await browser.close();
  }
}

async function verifyDtcgSpacingMatrix(origin: string): Promise<void> {
  const canonicalExpected = {
    editorial: [0.5, 0.5, 0.5, 0.5, 1.5, 4.5, 1, 0.5, 0, 0.5, 0, 1, 1],
    documentation: [0.25, 0.5, 0.5, 0.25, 1.25, 2.5, 0.75, 0.5, 0.25, 0.5, 0.25, 0.75, 0.75],
    app: [0.25, 0.5, 0.5, 0.25, 1.25, 2.5, 0.75, 0.5, 0.25, 0.5, 0.25, 0.75, 0.75],
    os: [0.25, 0.25, 0.25, 0.25, 1.5, 3, 0.5, 0.25, 0, 0.25, 0, 0.5, 0.5]
  } as const;
  const canonicalProperties = [
    "--spacing-baseline",
    "--spacing-gap-mark-inline",
    "--spacing-gap-item-inline",
    "--spacing-gap-item-block",
    "--spacing-gap-group-block",
    "--spacing-gap-section-block",
    "--spacing-inset-action-inline",
    "--spacing-inset-input-inline",
    "--spacing-inset-control-block",
    "--spacing-inset-surface-compact-inline",
    "--spacing-inset-surface-compact-block",
    "--spacing-inset-surface-standard-inline",
    "--spacing-inset-surface-standard-block"
  ] as const;
  const aliases = [
    "--bf-baseline",
    "--bf-leading-mark-gap",
    "--bf-element-gap-inline",
    "--bf-field-gap",
    "--bf-section-space-shallow",
    "--bf-section-space",
    "--bf-component-inline-inset-action",
    "--bf-component-inline-inset-field",
    "--bf-control-block-inset",
    "--bf-surface-compact-inset-inline",
    "--bf-surface-compact-inset-block",
    "--bf-panel-padding-inline",
    "--bf-panel-padding-block"
  ] as const;
  const tiers = Object.keys(canonicalExpected) as Array<keyof typeof canonicalExpected>;
  const canonicalClass = {
    editorial: "site",
    documentation: "docs",
    app: "app",
    os: "os"
  } as const;
  const dimensionProperty = new Map<number, string>([
    [0, "--dimension-000"],
    [0.25, "--dimension-050"],
    [0.5, "--dimension-100"],
    [0.75, "--dimension-150"],
    [1, "--dimension-200"],
    [1.25, "--dimension-250"],
    [1.5, "--dimension-300"],
    [2, "--dimension-400"],
    [2.5, "--dimension-500"],
    [3, "--dimension-600"],
    [4, "--dimension-800"],
    [4.5, "--dimension-900"],
    [6, "--dimension-1200"],
    [8, "--dimension-1600"]
  ]);
  const providerSelectorOrder = ["editorial", "app", "documentation", "editorial", "os"] as const;
  const providerSelectors = [":root", ".app", ".docs", ".site", ".os"] as const;
  const primitiveDeclarations = [...dimensionProperty.entries()]
    .map(([value, property]) => `${property}:${value}rem`)
    .join(";");
  const providerRules = providerSelectors.map((selector, ruleIndex) => {
    const tier = providerSelectorOrder[ruleIndex];
    const declarations = canonicalProperties.map((property, tokenIndex) => {
      const primitive = dimensionProperty.get(canonicalExpected[tier][tokenIndex]);
      assert(primitive, `Expected a provider primitive for ${tier} ${property}.`);
      return `${property}:var(${primitive})`;
    }).join(";");
    return `${selector}{${declarations}}`;
  }).join("");
  // The independent stylesheet probe uses the provider's dimension scale to
  // verify that BF aliases track the semantic properties in either load order.
  const canonicalProviderCss = `:root{${primitiveDeclarations}}@layer ds.tokens{${providerRules}}`;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const readValues = async (
      stylesheet: string,
      bodyClass: string,
      options: { providerOrder?: "before" | "after"; targetSelector?: string; nestedMarkup?: string; } = {}
    ) => {
      const providerStyle = options.providerOrder ? `<style>${canonicalProviderCss}</style>` : "";
      const link = `<link rel="stylesheet" href="${origin}${stylesheet}">`;
      const stylesheets = options.providerOrder === "before" ? `${providerStyle}${link}` : `${link}${providerStyle}`;
      await page.setContent(`<!doctype html>
        ${stylesheets}
        <body class="bf-theme ${bodyClass}">${options.nestedMarkup ?? ""}</body>`);
      await page.waitForFunction(expectedHref => Array.from(document.styleSheets).some(sheet => sheet.href?.includes(expectedHref)), stylesheet);
      return page.evaluate(({ canonicalProperties, aliases, targetSelector }) => {
        const target = targetSelector ? document.querySelector(targetSelector) : document.body;
        if (!(target instanceof HTMLElement)) throw new Error(`Missing spacing measurement target ${targetSelector ?? "body"}.`);
        const canonical: number[] = [];
        const aliasValues: number[] = [];
        for (const property of canonicalProperties) {
          const probe = document.createElement("i");
          probe.style.cssText = `display:block;inline-size:var(${property});position:fixed;visibility:hidden`;
          target.appendChild(probe);
          canonical.push(probe.getBoundingClientRect().width);
          probe.remove();
        }
        for (const property of aliases) {
          const probe = document.createElement("i");
          probe.style.cssText = `display:block;inline-size:var(${property});position:fixed;visibility:hidden`;
          target.appendChild(probe);
          aliasValues.push(probe.getBoundingClientRect().width);
          probe.remove();
        }
        return {
          rootFontSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
          canonical,
          aliases: aliasValues
        };
      }, { canonicalProperties: [...canonicalProperties], aliases: [...aliases], targetSelector: options.targetSelector });
    };

    const assertMatrix = (
      label: string,
      tier: keyof typeof canonicalExpected,
      measured: { rootFontSize: number; canonical: number[]; aliases: number[]; }
    ) => {
      for (const [index, property] of canonicalProperties.entries()) {
        const canonicalPx = canonicalExpected[tier][index] * measured.rootFontSize;
        assert(Math.abs(measured.canonical[index] - canonicalPx) <= 0.05, `Expected ${label} ${property} to retain the final Canonical ${canonicalPx}px, got ${measured.canonical[index]}px.`);
        assert(Math.abs(measured.aliases[index] - canonicalPx) <= 0.05, `Expected ${label} ${aliases[index]} to alias the effective Canonical ${canonicalPx}px, got ${measured.aliases[index]}px.`);
      }
    };

    for (const tier of tiers) {
      const direct = await readValues(`/dist/tiers/${tier}/styles.css`, "");
      const classSwitched = await readValues("/dist/tiers/editorial/styles.css", `bf-tier-${tier}`);
      assertMatrix(`direct ${tier}`, tier, direct);
      assertMatrix(`class-switched ${tier}`, tier, classSwitched);
    }

    const nestedMarkup = tiers.slice(1).map(tier =>
      `<section id="spacing-${tier}" class="bf-theme bf-tier-${tier} ${canonicalClass[tier]}"></section>`
    ).join("");
    for (const providerOrder of ["before", "after"] as const) {
      for (const tier of tiers) {
        const directMixed = await readValues(
          "/dist/tiers/editorial/styles.css",
          `bf-tier-${tier} ${canonicalClass[tier]}`,
          { providerOrder }
        );
        assertMatrix(`${providerOrder}-BF mixed direct ${tier}`, tier, directMixed);
      }
      for (const tier of tiers.slice(1)) {
        const nestedMixed = await readValues(
          "/dist/tiers/editorial/styles.css",
          "bf-tier-editorial site",
          { providerOrder, targetSelector: `#spacing-${tier}`, nestedMarkup }
        );
        assertMatrix(`${providerOrder}-BF mixed nested ${tier}`, tier, nestedMixed);
      }
    }
  } finally {
    await browser.close();
  }
}

async function verifyNarrowTierSwitchRangeGeometry(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 600, height: 480 } });
    await page.setContent(`<!doctype html>
      <link rel="stylesheet" href="${origin}/demo/demo-fonts.css">
      <link rel="stylesheet" href="${origin}/dist/tiers/editorial/styles.css">
      <body class="bf-theme bf-tier-editorial" style="margin:0;min-block-size:100vh">
        <section class="bf-panel" style="inset-block-end:0;inset-inline:0;position:fixed">
          <footer class="bf-panel-footer is-sticky bf-cluster is-split">
            <output for="tier-density">Editorial</output>
            <div class="bf-field is-range is-stacked bf-inline-size is-wide">
              <label class="bf-form-label" for="tier-density">Density</label>
              <div class="bf-control">
                <div class="bf-slider">
                  <input id="tier-density" type="range" min="0" max="3" step="1" value="0" aria-valuetext="Editorial">
                </div>
              </div>
            </div>
          </footer>
        </section>
        <script>
          const tiers = ["editorial", "documentation", "app", "os"];
          const labels = ["Editorial", "Documentation", "App", "OS"];
          const range = document.querySelector("#tier-density");
          const output = document.querySelector("output");
          window.__bfTierRangeSamples = [];
          range.addEventListener("input", () => {
            const index = Number(range.value);
            document.body.classList.remove(...tiers.map(tier => "bf-tier-" + tier));
            document.body.classList.add("bf-tier-" + tiers[index]);
            range.setAttribute("aria-valuetext", labels[index]);
            output.value = labels[index];
            const rect = range.getBoundingClientRect();
            window.__bfTierRangeSamples.push({
              tier: tiers[index],
              value: index,
              left: rect.left,
              right: rect.right
            });
          });
        </script>
      </body>`);
    await page.waitForFunction(() => document.fonts.status === "loaded");

    const cssomPage = await browser.newPage({ viewport: { width: 600, height: 480 } });
    await cssomPage.goto(`${origin}/demo/components/range.html`, { waitUntil: "networkidle" });
    await cssomPage.emulateMedia({ forcedColors: "active" });
    const forcedThumbRules = await cssomPage.evaluate(() => {
      const matched: Array<{ outline: string; selector: string }> = [];
      const pending: CSSRule[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          pending.push(...Array.from(sheet.cssRules));
        } catch {
          // Font stylesheets may be cross-origin; the tier stylesheet is local.
        }
      }
      while (pending.length > 0) {
        const rule = pending.pop();
        if (!rule) continue;
        if (rule instanceof CSSStyleRule && rule.selectorText.includes("::-webkit-slider-thumb")) {
          matched.push({ outline: rule.style.outline, selector: rule.selectorText });
        }
        if ("cssRules" in rule) {
          pending.push(...Array.from((rule as CSSGroupingRule).cssRules));
        }
      }
      return matched;
    });
    assert(
      forcedThumbRules.some(rule => rule.selector.includes("input[type=") && rule.selector.includes("range") && rule.outline.includes("CanvasText")),
      `Expected Chromium to retain the forced-colors WebKit thumb outline as a valid CSSOM rule; got ${JSON.stringify(forcedThumbRules)}.`
    );
    await cssomPage.close();

    const range = page.locator("#tier-density");
    await range.dispatchEvent("input");
    const initialBox = await range.boundingBox();
    assert(initialBox && initialBox.width > 300, `Expected the narrow tier range to retain a generous track at 600px, got ${initialBox?.width ?? 0}px.`);
    const pointerY = initialBox.y + (initialBox.height / 2);
    await page.mouse.move(initialBox.x + 2, pointerY);
    await page.mouse.down();
    await page.mouse.move(initialBox.x + initialBox.width - 2, pointerY, { steps: 24 });
    await page.mouse.up();

    const state = await page.evaluate(() => {
      const range = document.querySelector<HTMLInputElement>("#tier-density");
      const footer = document.querySelector<HTMLElement>(".bf-panel-footer");
      const samples = (window as typeof window & { __bfTierRangeSamples: Array<{ tier: string; value: number; left: number; right: number; }>; }).__bfTierRangeSamples;
      if (!range || !footer) return null;
      const rangeRect = range.getBoundingClientRect();
      return {
        bodyTier: Array.from(document.body.classList).find(className => className.startsWith("bf-tier-")),
        footerOverflow: footer.scrollWidth - footer.clientWidth,
        rangeOverflow: range.scrollWidth - range.clientWidth,
        rangeWidth: rangeRect.width,
        samples,
        value: range.value
      };
    });

    assert(state, "Expected the narrow tier-switch range fixture to remain measurable after dragging.");
    assert(state.value === "3" && state.bodyTier === "bf-tier-os", `Expected pointer dragging to reach the OS tier; value=${state.value}, tier=${state.bodyTier}.`);
    assert(state.samples.length >= 3 && new Set(state.samples.map(sample => sample.tier)).size === 4, `Expected the drag to exercise all four tier classes, got ${JSON.stringify(state.samples)}.`);
    assert(state.footerOverflow <= 1 && state.rangeOverflow <= 1 && state.rangeWidth >= initialBox.width - 1, `Expected tier switching to preserve a usable, non-overflowing range; footer overflow=${state.footerOverflow}px, range overflow=${state.rangeOverflow}px, width=${state.rangeWidth}px.`);
    assert(state.samples.every(sample => sample.right - sample.left >= 300), `Expected every tier transition to retain the range's usable track width, got ${JSON.stringify(state.samples)}.`);
    await page.close();
  } finally {
    await browser.close();
  }
}

/* SP-6 (owner, 2026-11-28): stacked plain radio and checkbox options abut
 * (row gap 0) and each row's SP-16 text seat separates them. On bucket 05,
 * consecutive option baselines step one control seat (a Button's occupied
 * block, measured live) apart, plus one body line after a two-line label. */
async function verifyPlainOptionPitch(origin: string): Promise<void> {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.addInitScript("globalThis.__name = value => value;");
    await page.goto(`${origin}/demo/spec/buckets/05-gaps.html?bundle=after`, { waitUntil: "networkidle" });
    let checked = 0;
    for (const tier of ["editorial", "documentation", "app", "os"]) {
      await page.locator("[data-page-chrome-tier-select]").selectOption(tier);
      await page.waitForFunction(expected => document.body.dataset.bfTier === expected, tier);
      await waitForFonts(page);
      const stacks = await page.evaluate(() => {
        const host = document.querySelector("main")!;
        const button = document.createElement("button");
        button.className = "bf-button";
        button.type = "button";
        button.textContent = "Seat";
        host.append(button);
        const buttonStyle = getComputedStyle(button);
        const seat = button.getBoundingClientRect().height + Number.parseFloat(buttonStyle.marginBlockStart) + Number.parseFloat(buttonStyle.marginBlockEnd);
        button.remove();
        return [...document.querySelectorAll<HTMLElement>("[data-plain-options]")].map(control => {
          const labels = [...control.querySelectorAll<HTMLElement>(":scope > div > label")];
          const lines = labels.map(label => {
            const range = document.createRange();
            range.selectNodeContents(label);
            // The bucket's zero-width baseline marker adds an empty rect.
            return [...range.getClientRects()].filter(rect => rect.width > 0).map(rect => rect.bottom);
          });
          return {
            kind: control.dataset.plainOptions,
            rowGap: getComputedStyle(control).rowGap,
            seat,
            bodyLine: Number.parseFloat(getComputedStyle(labels[0]).lineHeight),
            lineCounts: lines.map(rows => new Set(rows.map(value => Math.round(value))).size),
            pitches: lines.slice(1).map((rows, index) => rows[0] - lines[index][0])
          };
        });
      });
      assert(stacks.length === 2, `Expected bucket 05 to show a radio and a checkbox plain option stack in ${tier}; got ${stacks.length}.`);
      for (const stack of stacks) {
        assert(stack.rowGap === "0px", `Expected ${tier} ${stack.kind} options to abut with row gap 0; got ${stack.rowGap}.`);
        assert(stack.lineCounts.join(",") === "1,2,1", `Expected the ${tier} ${stack.kind} fixture's middle label to wrap to exactly two lines; got ${stack.lineCounts.join(",")}.`);
        const expected = [stack.seat, stack.seat + stack.bodyLine];
        assert(stack.pitches.every((pitch, index) => Math.abs(pitch - expected[index]) <= 0.05), `Expected ${tier} ${stack.kind} option baselines one control seat apart (${expected[0]}px), plus one body line after a two-line label (${expected[1]}px); got ${JSON.stringify(stack.pitches)}.`);
        checked++;
      }
    }
    console.log(`Plain option pitch passed: ${checked} stacks across four tiers, row gap 0, one control seat between options and one more body line after a two-line label.`);
    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifyRangeAndSurfaceRepair(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const tierExpectations = {
    editorial: { controlInset: 0, trackSize: 2 },
    documentation: { controlInset: 4, trackSize: 1 },
    app: { controlInset: 4, trackSize: 1 },
    os: { controlInset: 0, trackSize: 1 }
  } as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.addInitScript("globalThis.__name = value => value;");
    await page.goto(`${origin}/demo/spec/buckets/05-gaps.html?bundle=after`, { waitUntil: "networkidle" });
    const tierSelect = page.locator("[data-page-chrome-tier-select]");
    const range = page.locator("#gap-range");
    const numberInput = page.locator(".bf-slider-input").first();

    for (const tier of tiers) {
      await tierSelect.selectOption(tier);
      await page.waitForFunction(expected => document.body.dataset.bfTier === expected, tier);
      await waitForFonts(page);
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await range.scrollIntoViewIfNeeded();
      const before = await range.evaluate(element => {
        const input = element as HTMLInputElement;
        const slider = input.closest<HTMLElement>(".bf-slider");
        const number = slider?.querySelector<HTMLInputElement>(".bf-slider-input");
        const sample = input.closest<HTMLElement>(".bucket-sample");
        const label = sample?.querySelector<HTMLElement>("label[for='gap-range']");
        const marker = label?.querySelector<HTMLElement>(".bucket-baseline-marker");
        if (!slider || !number || !sample || !label || !marker) throw new Error("Missing Range repair fixture anatomy.");
        const inputBox = input.getBoundingClientRect();
        const sliderBox = slider.getBoundingClientRect();
        const numberBox = number.getBoundingClientRect();
        const inputStyle = getComputedStyle(input);
        const labelStyle = getComputedStyle(label);
        const numberStyle = getComputedStyle(number);
        const backgroundParts = inputStyle.backgroundSize.split(" ");
        const positionParts = inputStyle.backgroundPosition.split(" ");
        const adjustmentProbe = document.createElement("i");
        adjustmentProbe.style.cssText = "position:absolute;visibility:hidden;transform:translateY(var(--bf-slider-track-center-adjustment))";
        adjustmentProbe.style.setProperty("--bf-slider-track-center-adjustment", inputStyle.getPropertyValue("--bf-slider-track-center-adjustment"));
        slider.append(adjustmentProbe);
        const adjustmentMatrix = new DOMMatrixReadOnly(getComputedStyle(adjustmentProbe).transform);
        adjustmentProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-control-block-inset)";
        const controlInset = adjustmentProbe.getBoundingClientRect().width;
        adjustmentProbe.remove();
        const trackSize = Number.parseFloat(backgroundParts.at(-1) ?? "");
        const trackStart = Number.parseFloat(positionParts.at(-1) ?? "");
        const labelTextRange = document.createRange();
        labelTextRange.selectNodeContents(label);
        const labelTextBox = labelTextRange.getBoundingClientRect();
        const labelBox = label.getBoundingClientRect();
        const labelLineStart = labelBox.top + Number.parseFloat(labelStyle.paddingBlockStart);
        const numberLineStart = numberBox.top + Number.parseFloat(numberStyle.borderBlockStartWidth)
          + Number.parseFloat(numberStyle.paddingBlockStart);
        const labelBaseline = marker.getBoundingClientRect().top;
        const labelBaselineOffset = labelBaseline - labelLineStart;
        const numberLineCenter = numberLineStart + (Number.parseFloat(numberStyle.lineHeight) / 2);
        return {
          adjustment: adjustmentMatrix.m42,
          backgroundRepeat: inputStyle.backgroundRepeat,
          baseline: marker.getBoundingClientRect().top,
          controlInset,
          fontFamily: labelStyle.fontFamily,
          guideBaseline: Number.parseFloat(sample.dataset.guideBaseline ?? ""),
          fontParity: labelStyle.fontFamily === numberStyle.fontFamily && labelStyle.fontSize === numberStyle.fontSize
            && labelStyle.fontStyle === numberStyle.fontStyle && labelStyle.fontWeight === numberStyle.fontWeight
            && labelStyle.lineHeight === numberStyle.lineHeight,
          input: { height: inputBox.height, top: inputBox.top, width: inputBox.width },
          labelBaseline,
          labelLineCenter: labelLineStart + (Number.parseFloat(labelStyle.lineHeight) / 2),
          labelTextCenter: labelTextBox.top + (labelTextBox.height / 2),
          numberBaseline: numberLineStart + labelBaselineOffset,
          numberLineCenter,
          slider: { height: sliderBox.height, top: sliderBox.top },
          trackCenter: inputBox.top + trackStart + (trackSize / 2),
          trackSize,
          translatedNativeCenter: inputBox.top + (inputBox.height / 2) + adjustmentMatrix.m42
        };
      });
      const expected = tierExpectations[tier];
      assert(Math.abs(before.trackSize - expected.trackSize) < 0.02 && Math.abs(before.controlInset - expected.controlInset) < 0.02 && before.fontFamily.includes("Ubuntu Sans"), `Expected ${tier} Range measurement to use the loaded tier stylesheet and font metrics: ${JSON.stringify(before)}.`);
      assert(before.backgroundRepeat === "no-repeat", `Expected ${tier} composite Range to paint one thin track rather than filling its occupied interaction row: ${JSON.stringify(before)}.`);
      assert(Math.abs(before.input.top - before.slider.top) < 0.02 && Math.abs(before.input.height - before.slider.height) < 0.02 && before.input.width > 80, `Expected ${tier} Range to keep the natural full-row interaction box without a relative overflow offset: ${JSON.stringify(before)}.`);
      assert(Math.abs(before.trackCenter - before.labelTextCenter) < 0.52 && Math.abs(before.translatedNativeCenter - before.trackCenter) < 0.05, `Expected ${tier} Range fill, native track and thumb to share the label's metric visual center: ${JSON.stringify(before)}.`);
      assert(before.fontParity && Math.abs(before.labelLineCenter - before.numberLineCenter) < 0.02 && Math.abs(before.labelBaseline - before.numberBaseline) < 0.02, `Expected ${tier} horizontal Range label and numeric peer to share one text line and baseline seat: ${JSON.stringify(before)}.`);
      const sample = range.locator("xpath=ancestor::div[contains(@class,'bucket-sample')]");
      const track = sample.locator("xpath=ancestor::div[contains(@class,'bucket-track')]");
      const trackTop = await track.evaluate(element => element.getBoundingClientRect().top);
      assert(Math.abs((before.baseline - trackTop) - before.guideBaseline) < 0.02, `Expected ${tier} Range label baseline to retain its measured guide coordinate: ${JSON.stringify(before)}.`);

      await numberInput.fill("35");
      const numericSync = await range.evaluate(element => ({
        fill: Number.parseFloat(getComputedStyle(element).getPropertyValue("--bf-slider-fill-percent")),
        value: (element as HTMLInputElement).value
      }));
      assert(numericSync.value === "35" && Math.abs(numericSync.fill - 35) < 0.01, `Expected ${tier} numeric peer input to update the native Range value and painted fill: ${JSON.stringify(numericSync)}.`);
      await range.fill("20");
      assert(await numberInput.inputValue() === "20", `Expected ${tier} native Range input to keep its number peer synchronized after input.`);
      await range.focus();
      await page.keyboard.press("ArrowRight");
      assert(await range.inputValue() === "21" && await numberInput.inputValue() === "21", `Expected ${tier} Range keyboard interaction to update both native peers.`);
      const box = await range.boundingBox();
      assert(box, `Expected ${tier} Range to expose a pointer box.`);
      await page.mouse.move(box.x + (box.width * 0.2), before.trackCenter);
      await page.mouse.down();
      await page.mouse.move(box.x + (box.width * 0.8), before.trackCenter, { steps: 12 });
      await page.mouse.up();
      const pointerState = await range.evaluate(element => {
        const input = element as HTMLInputElement;
        const slider = input.closest<HTMLElement>(".bf-slider");
        const number = slider?.querySelector<HTMLInputElement>(".bf-slider-input");
        const sample = input.closest<HTMLElement>(".bucket-sample");
        const marker = sample?.querySelector<HTMLElement>("label[for='gap-range'] .bucket-baseline-marker");
        return {
          baseline: marker?.getBoundingClientRect().top ?? Number.NaN,
          fill: Number.parseFloat(getComputedStyle(input).getPropertyValue("--bf-slider-fill-percent")),
          number: number?.value,
          value: Number(input.value)
        };
      });
      assert(pointerState.value > 60 && pointerState.number === String(pointerState.value) && Math.abs(pointerState.fill - pointerState.value) < 0.01, `Expected ${tier} pointer interaction on the thin native track to update the Range and numeric peer: ${JSON.stringify(pointerState)}.`);
      assert(Math.abs(pointerState.baseline - before.baseline) < 0.02, `Expected ${tier} Range interaction to preserve the label baseline: ${JSON.stringify({ before, pointerState })}.`);
    }

    await page.goto(`${origin}/demo/spec/buckets/06-surfaces.html?bundle=after`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const modalSamples = page.locator('.surface-sample[data-kind="modal"]:has(dialog)');
    const panelSamples = page.locator('.surface-sample[data-kind="panel"]:has(.surface-panel-stage)');
    assert(await modalSamples.count() === 2 && await panelSamples.count() === 2, "Expected BF06 to retain two independently launchable Modal and SidePanel comparisons.");

    for (const sample of await modalSamples.all()) {
      const dialog = sample.locator("dialog.surface-modal-proof");
      assert(!await dialog.evaluate(element => (element as HTMLDialogElement).open), "Expected a Modal comparison launcher to describe a closed initial state truthfully.");
      await sample.locator(":scope > .surface-probe [data-modal-open]:not(.bucket-external-clone)").click();
      await dialog.waitFor({ state: "visible" });
      const openGeometry = await dialog.evaluate(element => {
        const dialog = element as HTMLDialogElement;
        const owner = dialog.querySelector<HTMLElement>(".bf-modal-dialog");
        const body = dialog.querySelector<HTMLElement>(".bf-modal-body");
        if (!owner || !body) throw new Error("Missing open Modal anatomy.");
        const box = owner.getBoundingClientRect();
        return { height: box.height, open: dialog.open, scrollable: body.scrollHeight > body.clientHeight, width: box.width };
      });
      assert(openGeometry.open && openGeometry.width > 0 && openGeometry.height > 0 && openGeometry.scrollable, `Expected BF06 Modal launcher to expose the real open, scroll-owning surface: ${JSON.stringify(openGeometry)}.`);
      await dialog.locator("[data-modal-close]").first().click();
      await dialog.waitFor({ state: "hidden" });
    }

    for (const sample of await panelSamples.all()) {
      const toggle = sample.locator(":scope > .surface-probe [data-panel-drawer-toggle]:not(.bucket-external-clone)");
      const aside = sample.locator(".bf-aside.is-overlay");
      assert(!await aside.evaluate(element => element.classList.contains("is-open")) && await toggle.getAttribute("aria-expanded") === "false", "Expected a SidePanel comparison launcher to describe a closed initial state truthfully.");
      await toggle.click();
      await aside.waitFor({ state: "visible" });
      const openGeometry = await sample.evaluate(element => {
        const aside = element.querySelector<HTMLElement>(".bf-aside.is-overlay");
        const owner = aside?.querySelector<HTMLElement>(".bf-panel");
        if (!aside || !owner) throw new Error("Missing open SidePanel anatomy.");
        const ownerBox = owner.getBoundingClientRect();
        return {
          expanded: element.querySelector("[data-panel-drawer-toggle]:not(.bucket-external-clone)")?.getAttribute("aria-expanded"),
          hasFields: owner.querySelectorAll(".bf-field").length === 2,
          ownerVisible: ownerBox.width > 0 && ownerBox.height > 0,
          visible: getComputedStyle(aside).visibility === "visible"
        };
      });
      assert(openGeometry.expanded === "true" && openGeometry.visible && openGeometry.ownerVisible && openGeometry.hasFields, `Expected BF06 SidePanel launcher to expose the real open surface and content: ${JSON.stringify(openGeometry)}.`);
      await aside.locator("[data-panel-drawer-close]").first().click();
      await aside.waitFor({ state: "hidden" });
    }

    for (const width of [1600, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const navigationSamples = page.locator('.surface-sample[data-kind="navigation"]:has([data-owner])');
      if (width === 390) {
        for (const sample of await navigationSamples.all()) {
          await sample.locator(":scope > .surface-probe > .bf-side-navigation > .bf-side-navigation-toggle").click();
          await sample.locator(".bf-top-navigation-logo-title").waitFor({ state: "visible" });
        }
      }
      const navigationBrands = await navigationSamples.evaluateAll(samples => samples.map(sample => {
        const panel = sample.querySelector<HTMLElement>("[data-owner]");
        const logo = sample.querySelector<HTMLElement>(".bf-top-navigation-logo.is-canonical-tagged");
        const link = logo?.querySelector<HTMLElement>(".bf-top-navigation-link");
        const tag = link?.querySelector<HTMLElement>(".bf-top-navigation-logo-tag:has(img.bf-top-navigation-logo-icon)");
        const title = link?.querySelector<HTMLElement>(".bf-top-navigation-logo-title");
        const heading = sample.querySelector<HTMLElement>(".bf-side-navigation-heading");
        const rowLabel = sample.querySelector<HTMLElement>(".bf-side-navigation-link");
        if (!panel || !logo || !link || !tag || !title || !heading || !rowLabel) return null;
        const panelBox = panel.getBoundingClientRect();
        const titleBox = title.getBoundingClientRect();
        const rowLabelRange = document.createRange();
        rowLabelRange.selectNodeContents(rowLabel);
        return {
          starts: [titleBox.left, heading.getBoundingClientRect().left, rowLabelRange.getBoundingClientRect().left],
          titleClearsFrame: titleBox.left > panelBox.left + 1,
          visible: titleBox.width > 0 && titleBox.height > 0
        };
      }));
      assert(navigationBrands.length === 2 && navigationBrands.every(brand => brand?.titleClearsFrame && brand.visible && brand.starts.every(Number.isFinite) && Math.max(...brand.starts) - Math.min(...brand.starts) < 0.02), `Expected both BF06 SideNavigation comparisons at ${width}px to use the genuine tagged brand anatomy on the Projects and row-label keyline: ${JSON.stringify(navigationBrands)}.`);
      if (width === 390) await page.keyboard.press("Escape");
    }
  } finally {
    await browser.close();
  }
}

async function verifyNestedGridScoping(origin: string): Promise<void> {
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(`${origin}/examples/grid/nested-grid.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await disableDemoChromeHitTesting(page);

    const states = await page.locator(".example-grid-shell").evaluateAll(shells => shells.map(shell => {
      const outerGrid = shell.querySelector<HTMLElement>(":scope > .bf-grid:not(.example-column-guide)");
      const innerGrid = shell.querySelector<HTMLElement>(".example-nested-inner");
      if (!outerGrid || !innerGrid) return null;
      const children = Array.from(innerGrid.children).map(child => (child as HTMLElement).getBoundingClientRect());
      return {
        outerColumns: getComputedStyle(outerGrid).gridTemplateColumns.split(" ").filter(Boolean).length,
        innerColumns: getComputedStyle(innerGrid).gridTemplateColumns.split(" ").filter(Boolean).length,
        childCount: children.length,
        childrenShareRow: children.length === 2 && Math.abs(children[0].top - children[1].top) <= 1,
        innerOverflow: innerGrid.scrollWidth - innerGrid.clientWidth
      };
    }));

    assert(states.length === 3 && states.every(Boolean), "Expected all three nested-grid specimens to expose measurable outer and inner grids.");
    const measured = states.filter((state): state is NonNullable<typeof state> => state !== null);
    assert(measured.map(state => state.outerColumns).join(",") === "4,8,16", `Expected nested-grid outer specimens to exercise 4/8/16 columns, got ${measured.map(state => state.outerColumns).join(",")}.`);
    assert(measured.every(state => state.innerColumns === 4 && state.childCount === 2 && state.innerOverflow <= 1), `Expected every nested grid to resolve against its own four-column module without overflow, got ${JSON.stringify(measured)}.`);
    assert(!measured[0].childrenShareRow && measured[1].childrenShareRow && measured[2].childrenShareRow, `Expected the narrow child cards to stack and the two span-2 specimens to share a row, got ${JSON.stringify(measured)}.`);
    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifySkipLink(origin: string): Promise<void> {
  const route = "/demo/components/skip-link.html";
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 1440, height: 960 }
    });

    await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await disableDemoChromeHitTesting(page);

    const hiddenState = await page.locator(".bf-skip-link").evaluate(element => {
      const rect = element.getBoundingClientRect();
      const styles = getComputedStyle(element);
      return {
        left: rect.left,
        top: rect.top,
        position: styles.position
      };
    });

    assert(hiddenState.position === "absolute", `Expected unfocused skip-link to stay absolutely positioned off-canvas, got ${hiddenState.position}.`);
    assert(hiddenState.left < -100 && hiddenState.top < -100, `Expected unfocused skip-link to sit off-canvas, got left=${hiddenState.left}, top=${hiddenState.top}.`);

    const skipLink = page.locator(".bf-skip-link");
    await skipLink.focus();
    await page.waitForTimeout(80);

    const focusedState = await skipLink.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const styles = getComputedStyle(element);
      return {
        left: rect.left,
        top: rect.top,
        position: styles.position,
        outlineStyle: styles.outlineStyle
      };
    });

    assert(focusedState.position === "fixed", `Expected focused skip-link to switch to fixed positioning, got ${focusedState.position}.`);
    assert(focusedState.left >= 0 && focusedState.top >= 0, `Expected focused skip-link to become visible in the viewport, got left=${focusedState.left}, top=${focusedState.top}.`);
    assert(focusedState.outlineStyle !== "none", "Expected focused skip-link to expose an outline.");

    await skipLink.click();
    await page.waitForTimeout(80);

    const activatedState = await page.evaluate(() => ({
      hash: window.location.hash,
      targetId: document.activeElement instanceof HTMLElement ? document.activeElement.id : null
    }));

    assert(activatedState.hash === "#skip-link-target", `Expected skip-link activation to target #skip-link-target, got ${activatedState.hash}.`);
  } finally {
    await browser.close();
  }
}

async function verifyParityInteractions(origin: string): Promise<void> {
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const browser = await openBrowser();

  try {
    const page = await browser.newPage({
      deviceScaleFactor: 1,
      viewport: { width: 520, height: 960 }
    });

    await page.goto(`${origin}/demo/components/in-page-navigation.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await disableDemoChromeHitTesting(page);

    const inPageToggle = page.locator(".bf-in-page-navigation .bf-in-page-navigation-toggle").first();
    await inPageToggle.waitFor({ state: "visible" });
    await inPageToggle.click();
    let inPageState = await inPageToggle.evaluate(toggle => {
      const navigation = toggle.closest(".bf-in-page-navigation");
      const list = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
      return {
        expanded: toggle.getAttribute("aria-expanded"),
        label: toggle.getAttribute("aria-label"),
        listExpanded: list?.getAttribute("aria-expanded"),
        rootExpanded: navigation?.classList.contains("is-expanded"),
        iconUp: toggle.querySelector(".bf-icon")?.classList.contains("is-chevron-up")
      };
    });
    assert(inPageState.expanded === "true" && inPageState.listExpanded === "true" && inPageState.rootExpanded, "Expected in-page navigation toggle to synchronize its button, controlled list, and root expanded state.");
    assert(inPageState.iconUp && inPageState.label?.toLowerCase().includes("collapse"), "Expected expanded in-page navigation to expose its collapse label and upward icon.");

    await inPageToggle.press("Escape");
    inPageState = await inPageToggle.evaluate(toggle => {
      const navigation = toggle.closest(".bf-in-page-navigation");
      const list = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
      return {
        expanded: toggle.getAttribute("aria-expanded"),
        label: toggle.getAttribute("aria-label"),
        listExpanded: list?.getAttribute("aria-expanded"),
        rootExpanded: navigation?.classList.contains("is-expanded"),
        iconUp: toggle.querySelector(".bf-icon")?.classList.contains("is-chevron-up")
      };
    });
    assert(inPageState.expanded === "false" && inPageState.listExpanded === "false" && !inPageState.rootExpanded, "Expected Escape to collapse in-page navigation and synchronize its controlled state.");
    assert(!inPageState.iconUp && inPageState.label?.toLowerCase().includes("expand"), "Expected collapsed in-page navigation to restore its expand label and downward icon.");
    assert(await inPageToggle.evaluate(toggle => document.activeElement === toggle), "Expected Escape to return focus to the in-page navigation toggle.");

    await page.goto(`${origin}/demo/components/credential-validation.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await disableDemoChromeHitTesting(page);

    const reveal = page.locator(".bf-password-reveal").first();
    const credential = page.locator("#credential-current");
    await reveal.focus();
    await reveal.press("Enter");
    let revealState = await page.evaluate(() => {
      const toggle = document.querySelector<HTMLButtonElement>(".bf-password-reveal");
      const input = document.querySelector<HTMLInputElement>("#credential-current");
      return {
        pressed: toggle?.getAttribute("aria-pressed"),
        label: toggle?.textContent?.trim(),
        type: input?.type,
        value: input?.value
      };
    });
    assert(revealState.pressed === "true" && revealState.type === "text" && revealState.label === "Hide password", "Expected Enter to reveal the controlled credential and synchronize pressed state and label.");
    assert(revealState.value === "correct horse battery staple", "Expected password reveal to preserve the field value.");
    await reveal.press("Space");
    revealState = await page.evaluate(() => {
      const toggle = document.querySelector<HTMLButtonElement>(".bf-password-reveal");
      const input = document.querySelector<HTMLInputElement>("#credential-current");
      return { pressed: toggle?.getAttribute("aria-pressed"), label: toggle?.textContent?.trim(), type: input?.type };
    });
    assert(revealState.pressed === "false" && revealState.type === "password" && revealState.label === "Show password", "Expected Space to conceal the controlled credential again.");
    assert(await credential.getAttribute("aria-describedby") === "credential-current-help", "Expected credential help to remain programmatically associated with the input.");

    await page.goto(`${origin}/demo/components/notification.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    await disableDemoChromeHitTesting(page);
    const tierSelect = page.locator("[data-page-chrome-tier-select]");
    await tierSelect.waitFor({ state: "visible" });

    for (const tier of tiers) {
      await tierSelect.selectOption(tier);
      await page.waitForFunction(expectedTier => document.body.dataset.bfTier === expectedTier, tier);
      const geometry = await page.evaluate(() => {
        const probe = document.createElement("span");
        probe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-baseline);block-size:var(--bf-baseline)";
        document.body.appendChild(probe);
        const baseline = probe.getBoundingClientRect().height;
        probe.remove();
        const notifications = Array.from(document.querySelectorAll<HTMLElement>(".bf-notification:not([hidden])"));
        const borderedNotifications = notifications.filter(notification => !notification.classList.contains("is-borderless"));
        const spaceProbe = document.createElement("span");
        spaceProbe.style.cssText = "position:absolute;visibility:hidden;inline-size:var(--bf-leading-mark-gap);block-size:1px";
        document.body.appendChild(spaceProbe);
        const markGap = spaceProbe.getBoundingClientRect().width;
        spaceProbe.style.inlineSize = "var(--bf-component-inline-inset-continuation)";
        const continuationInset = spaceProbe.getBoundingClientRect().width;
        spaceProbe.remove();
        const leadingIconGaps = borderedNotifications.map(notification => {
          const notificationRect = notification.getBoundingClientRect();
          const iconRect = (notification.querySelector(".bf-notification-icon") as HTMLElement).getBoundingClientRect();
          const notificationStyle = getComputedStyle(notification);
          const accentStyle = getComputedStyle(notification, "::before");
          const accentEnd = notificationRect.left + Number.parseFloat(accentStyle.insetInlineStart) + Number.parseFloat(accentStyle.inlineSize);
          return iconRect.left - accentEnd;
        });
        const iconToTextGaps = notifications.map(notification => {
          const iconRect = (notification.querySelector(".bf-notification-icon") as HTMLElement).getBoundingClientRect();
          const contentRect = (notification.querySelector(".bf-notification-content") as HTMLElement).getBoundingClientRect();
          return contentRect.left - iconRect.right;
        });
        const referenceIcon = borderedNotifications[0]?.querySelector<HTMLElement>(".bf-notification-icon");
        const referenceIconSize = referenceIcon?.getBoundingClientRect().width ?? 0;
        const referenceBarWidth = borderedNotifications[0]
          ? Number.parseFloat(getComputedStyle(borderedNotifications[0], "::before").inlineSize)
          : 0;
        const iconFirstLineCentreDeltas = notifications.map(notification => {
          const iconRect = (notification.querySelector(".bf-notification-icon") as HTMLElement).getBoundingClientRect();
          const firstRole = notification.querySelector<HTMLElement>(".bf-notification-title, .bf-notification-message");
          if (!firstRole) return Number.POSITIVE_INFINITY;
          const roleRect = firstRole.getBoundingClientRect();
          const roleStyles = getComputedStyle(firstRole);
          const firstLineCentre = roleRect.top + Number.parseFloat(roleStyles.paddingBlockStart) + (Number.parseFloat(roleStyles.lineHeight) / 2);
          return Math.abs((iconRect.top + (iconRect.height / 2)) - firstLineCentre);
        });
        const metricFlushPairs = notifications.flatMap(notification => {
          const content = notification.querySelector<HTMLElement>(".bf-notification-content.is-metric-flush");
          const title = content?.querySelector<HTMLElement>(".bf-notification-title");
          const message = content?.querySelector<HTMLElement>(".bf-notification-message");
          if (!content || !title || !message) return [];
          const titleRange = document.createRange();
          titleRange.selectNodeContents(title);
          const messageRange = document.createRange();
          messageRange.selectNodeContents(message);
          const titleRect = Array.from(titleRange.getClientRects()).at(-1);
          const messageRect = Array.from(messageRange.getClientRects()).at(0);
          return [{
            glyphGap: (messageRect?.top ?? 0) - (titleRect?.bottom ?? 0),
            marginEnd: Number.parseFloat(getComputedStyle(title).marginBlockEnd),
            paddingStart: Number.parseFloat(getComputedStyle(message).paddingBlockStart),
            stackGap: Number.parseFloat(getComputedStyle(content).rowGap)
          }];
        });
        const closeClearances = notifications.flatMap(notification => {
          const close = notification.querySelector<HTMLElement>(".bf-notification-close");
          const content = notification.querySelector<HTMLElement>(".bf-notification-content");
          if (!close || !content) return [];
          const closeStyle = getComputedStyle(close);
          return [{
            reserved: Number.parseFloat(getComputedStyle(content).paddingInlineEnd),
            required: close.getBoundingClientRect().width + Number.parseFloat(closeStyle.insetInlineEnd)
          }];
        });
        const shellClosures = notifications.map(notification => {
          const rootRect = notification.getBoundingClientRect();
          const rootStyle = getComputedStyle(notification);
          const flowChildren = Array.from(notification.children).filter(child => getComputedStyle(child).position !== "absolute") as HTMLElement[];
          const last = flowChildren.at(-1);
          const lastRect = last?.getBoundingClientRect();
          const lastStyle = last ? getComputedStyle(last) : null;
          const lastInset = lastStyle ? Number.parseFloat(lastStyle.insetBlockStart) : 0;
          const flowBottom = (lastRect?.bottom ?? rootRect.top) - (Number.isFinite(lastInset) ? lastInset : 0);
          const expectedBottom = flowBottom
            + (lastStyle ? Number.parseFloat(lastStyle.marginBlockEnd) : 0)
            + Number.parseFloat(rootStyle.paddingBlockEnd)
            + Number.parseFloat(rootStyle.borderBlockEndWidth);
          const remainder = ((rootRect.height % baseline) + baseline) % baseline;
          return {
            kind: notification.className,
            height: rootRect.height,
            endPadding: Number.parseFloat(rootStyle.paddingBlockEnd),
            closureDelta: rootRect.bottom - expectedBottom,
            gridDelta: Math.min(remainder, baseline - remainder)
          };
        });
        const documentElement = document.documentElement;
        const originalDirection = documentElement.getAttribute("dir");
        documentElement.setAttribute("dir", "rtl");
        const rtlNotification = borderedNotifications[0];
        const rtlNotificationRect = rtlNotification.getBoundingClientRect();
        const rtlIconRect = (rtlNotification.querySelector(".bf-notification-icon") as HTMLElement).getBoundingClientRect();
        const rtlContentRect = (rtlNotification.querySelector(".bf-notification-content") as HTMLElement).getBoundingClientRect();
        const rtlAccentStyle = getComputedStyle(rtlNotification, "::before");
        const rtlBarWidth = Number.parseFloat(rtlAccentStyle.inlineSize);
        const rtlAccentStart = rtlNotificationRect.right - Number.parseFloat(rtlAccentStyle.insetInlineStart) - rtlBarWidth;
        const rtlClose = document.querySelector<HTMLElement>(".bf-notification-close");
        const rtlCloseRootRect = (rtlClose?.closest(".bf-notification") as HTMLElement).getBoundingClientRect();
        const rtlCloseRect = rtlClose?.getBoundingClientRect();
        const rtlGeometry = {
          leadingIconGap: rtlAccentStart - rtlIconRect.right,
          iconToTextGap: rtlIconRect.left - rtlContentRect.right,
          closeAtInlineEnd: Boolean(rtlCloseRect && rtlCloseRect.left < rtlCloseRootRect.left + (rtlCloseRootRect.width / 2))
        };
        if (originalDirection === null) documentElement.removeAttribute("dir");
        else documentElement.setAttribute("dir", originalDirection);
        return {
          baseline,
          barThicknessToken: getComputedStyle(document.body).getPropertyValue("--bf-bar-thickness").trim(),
          h6FontSize: getComputedStyle(document.querySelector(".bf-notification-title.bf-h6") as Element).fontSize,
          notificationFontSizes: notifications.flatMap(notification => {
            const title = notification.querySelector(".bf-notification-title");
            return title ? [getComputedStyle(title).fontSize] : [];
          }),
          notificationTitlesUseH6: notifications.filter(notification => !notification.classList.contains("is-inline")).every(notification => notification.querySelector(".bf-notification-title")?.classList.contains("bf-h6")),
          inlineUsesSingleBodyRun: notifications.filter(notification => notification.classList.contains("is-inline")).every(notification => {
            const message = notification.querySelector(".bf-notification-message");
            return !notification.querySelector(".bf-notification-title") && message?.children.length === 1 && message.firstElementChild?.tagName === "STRONG";
          }),
          accentWidths: borderedNotifications.map(notification => Number.parseFloat(getComputedStyle(notification, "::before").inlineSize)),
          rootLeadingBorders: borderedNotifications.map(notification => Number.parseFloat(getComputedStyle(notification).borderInlineStartWidth)),
          paddingBlockStarts: notifications.map(notification => Number.parseFloat(getComputedStyle(notification).paddingBlockStart)),
          leadingIconGaps,
          iconToTextGaps,
          iconFirstLineCentreDeltas,
          metricFlushPairs,
          closeClearances,
          shellClosures,
          rtlGeometry,
          expectedLeadingIconGap: Math.max(0, continuationInset - referenceIconSize - markGap - referenceBarWidth),
          expectedIconToTextGap: markGap,
          heights: notifications.map(notification => notification.getBoundingClientRect().height),
          overflow: notifications.map(notification => notification.scrollWidth - notification.clientWidth)
        };
      });
      assert(geometry.baseline > 0, `Expected ${tier} notification fixture to resolve a positive baseline.`);
      assert(geometry.barThicknessToken === "0.1875rem" && geometry.accentWidths.every(width => width === 3), `Expected ${tier} notification accents to use the shared 3px/0.1875rem emphasis bar; got ${geometry.accentWidths.join(", ")}px/${geometry.barThicknessToken}.`);
      assert(geometry.rootLeadingBorders.every(width => width === 0), `Expected ${tier} notification boundary paint to remain out of flow; root borders=${geometry.rootLeadingBorders.join(", ")}px.`);
      assert(geometry.paddingBlockStarts.every(padding => padding === 0), `Expected ${tier} notification roots to have no top padding; got ${geometry.paddingBlockStarts.join(", ")}px.`);
      assert(geometry.leadingIconGaps.every(gap => gap >= -0.05 && Math.abs(gap - geometry.expectedLeadingIconGap) <= 0.05), `Expected ${tier} notification accent paint not to overlap the leading icon while preserving the shared continuation (${geometry.expectedLeadingIconGap}px after the bar); got ${geometry.leadingIconGaps.join(", ")}px.`);
      assert(geometry.iconToTextGaps.every(gap => Math.abs(gap - geometry.expectedIconToTextGap) <= 0.05), `Expected ${tier} notification icon-to-text gaps to equal the shared Canonical mark gap (${geometry.expectedIconToTextGap}px); got ${geometry.iconToTextGaps.join(", ")}px.`);
      assert(geometry.iconFirstLineCentreDeltas.every(delta => delta <= 0.05), `Expected ${tier} notification severity icons to align to the first title/body line; centre deltas=${geometry.iconFirstLineCentreDeltas.join(", ")}px.`);
      assert(geometry.metricFlushPairs.length === 4 && geometry.metricFlushPairs.every(pair => pair.marginEnd === 0 && pair.paddingStart === 0 && pair.stackGap === 0 && pair.glyphGap <= geometry.baseline + 1), `Expected ${tier} separate notification roles to use the metric-flush relationship; got ${JSON.stringify(geometry.metricFlushPairs)} at ${geometry.baseline}px baseline.`);
      assert(geometry.closeClearances.every(clearance => clearance.reserved >= clearance.required), `Expected ${tier} notification copy to clear the close control; got ${JSON.stringify(geometry.closeClearances)}.`);
      assert(geometry.shellClosures.every(shell => Math.abs(shell.closureDelta) <= 0.1 && shell.endPadding >= 0 && (shell.kind.includes("is-borderless") || shell.gridDelta <= 0.1)), `Expected ${tier} notification shells to close exactly around their final flow child with nonnegative owner padding, and bordered/inline shells to close to the active baseline; the embedded borderless state may wrap inside its external surface owner. Got ${JSON.stringify(geometry.shellClosures)}.`);
      assert(Math.abs(geometry.rtlGeometry.leadingIconGap - geometry.expectedLeadingIconGap) <= 0.05 && Math.abs(geometry.rtlGeometry.iconToTextGap - geometry.expectedIconToTextGap) <= 0.05 && geometry.rtlGeometry.closeAtInlineEnd, `Expected ${tier} notification leading geometry and close control to mirror in RTL; got ${JSON.stringify(geometry.rtlGeometry)}.`);
      assert(geometry.overflow.every(delta => delta <= 1), `Expected ${tier} notifications to avoid inline overflow; deltas=${geometry.overflow.join(", ")}.`);
      assert(geometry.notificationTitlesUseH6 && geometry.inlineUsesSingleBodyRun && geometry.notificationFontSizes.length > 0 && geometry.notificationFontSizes.every(fontSize => fontSize === geometry.h6FontSize), `Expected ${tier} separate notification headings to use bf-h6 while inline feedback stays one strong-plus-regular body run; heading classes=${geometry.notificationTitlesUseH6}, inline=${geometry.inlineUsesSingleBodyRun}, sizes=${geometry.notificationFontSizes.join(", ")}.`);
    }

    const dismissal = page.locator(".bf-notification-close");
    await dismissal.focus();
    await dismissal.press("Enter");
    assert(await page.locator("#notification-dismissible").isHidden(), "Expected notification dismissal to hide the controlled notification.");
    assert(
      await page.locator(".bf-notification.is-borderless").evaluate(notification => document.activeElement === notification),
      "Expected notification dismissal to move focus to the next stable notification.",
    );

    await page.close();
  } finally {
    await browser.close();
  }
}

async function verifySpec028ReviewDemo(origin: string): Promise<void> {
  const browser = await openBrowser();
  const provenance = JSON.parse(await fs.readFile(path.resolve("demo/spec-028/provenance.json"), "utf8")) as {
    before: { bundles: Record<string, string> };
    after: { bundles: Record<string, string> };
  };
  const tiers = ["editorial", "documentation", "app", "os"] as const;
  const versions = ["before", "after"] as const;
  const viewports = [{ label: "desktop", width: 1100, height: 800 }, { label: "mobile", width: 390, height: 844 }] as const;
  const pages = [
    { label: "vertical spacing", route: "/demo/spec/spacing-vertical.html", sentinel: "#spacing-vertical-audit" },
    { label: "Tooltip", route: "/demo/components/tooltip.html", sentinel: "[data-tooltip-positioned]" },
    { label: "Cards", route: "/demo/components/cards.html", sentinel: "[data-card-wide-content]" },
    { label: "Form", route: "/demo/components/form-atlas.html", sentinel: "input, select, textarea" },
    { label: "SideNavigation", route: "/demo/components/side-navigation.html", sentinel: "#component-side-navigation-docs" }
  ] as const;

  try {
    const redirectPage = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    await redirectPage.goto(`${origin}/demo/spec-028/index.html?bundle=before#vertical-controls`, { waitUntil: "networkidle" });
    assert(redirectPage.url().includes("/demo/spec/spacing-vertical.html?bundle=before#vertical-controls"), `Expected the retired Spec 028 route to preserve query/hash while redirecting to the real vertical-spacing page; got ${redirectPage.url()}.`);
    await redirectPage.close();

    for (const viewport of viewports) {
      for (const pageSpec of pages) {
        const page = await browser.newPage({ deviceScaleFactor: 1, viewport });
        const runtimeErrors: string[] = [];
        page.on("pageerror", error => runtimeErrors.push(error.message));
        page.on("console", message => { if (message.type() === "error") runtimeErrors.push(message.text()); });
        await page.goto(`${origin}${pageSpec.route}?bundle=before`, { waitUntil: "networkidle" });
        await waitForFonts(page);

        const versionSelect = page.locator("[data-page-chrome-version-select]");
        const tierSelect = page.locator("[data-page-chrome-tier-select]");
        const sentinelHandle = await page.locator(pageSpec.sentinel).first().elementHandle();
        assert(await versionSelect.count() === 1 && await tierSelect.count() === 1 && sentinelHandle, `Expected ${pageSpec.label}/${viewport.label} to use the real specimen page and shared BF toolbar.`);
        if (viewport.label === "mobile") {
          const drawerToggle = page.locator(".pc-nav > .bf-side-navigation > .bf-side-navigation-toggle");
          const specimenRoot = page.locator("#component-side-navigation-docs");
          const specimenToggle = specimenRoot.locator(":scope > .bf-side-navigation-toggle");
          const specimenClose = specimenRoot.locator(".bf-side-navigation-drawer .bf-side-navigation-toggle.is-in-drawer");
          const verifySpecimenViewportOwnership = async (state: "initial" | "reopened"): Promise<void> => {
            await page.waitForFunction(() => {
              const drawer = document.querySelector("#component-side-navigation-docs .bf-side-navigation-drawer");
              const brand = drawer?.querySelector(".bf-top-navigation-link");
              if (!(brand instanceof HTMLElement) || !drawer || drawer.getAnimations().some(animation => animation.playState === "running")) return false;
              const rect = brand.getBoundingClientRect();
              const hit = document.elementFromPoint(rect.left + (rect.width / 2), rect.top + (rect.height / 2));
              return rect.width > 0 && rect.height > 0 && Boolean(hit && brand.contains(hit));
            });
            const ownership = await page.evaluate(() => {
              const sharedNavigation = document.querySelector<HTMLElement>(".pc-nav");
              const sharedHeader = document.querySelector<HTMLElement>(".pc-header");
              const sharedFooter = document.querySelector<HTMLElement>(".pc-footer");
              const sharedToggle = sharedNavigation?.querySelector<HTMLElement>(":scope > .bf-side-navigation > .bf-side-navigation-toggle");
              const specimen = document.querySelector<HTMLElement>("#component-side-navigation-docs");
              const brand = specimen?.querySelector<HTMLElement>(".bf-top-navigation-link");
              if (!sharedNavigation || !sharedHeader || !sharedFooter || !sharedToggle || !specimen || !brand) return null;
              const brandRect = brand.getBoundingClientRect();
              const headerRect = sharedHeader.getBoundingClientRect();
              const footerRect = sharedFooter.getBoundingClientRect();
              const sharedRect = sharedToggle.getBoundingClientRect();
              const brandHit = document.elementFromPoint(brandRect.left + (brandRect.width / 2), brandRect.top + (brandRect.height / 2));
              const focusableSelector = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
              const renderedFocusStops = Array.from(document.querySelectorAll<HTMLElement>(focusableSelector)).filter(element => {
                const style = getComputedStyle(element);
                const rect = element.getBoundingClientRect();
                return style.display !== "none" && style.visibility === "visible" && rect.width > 0 && rect.height > 0;
              }).length;
              return {
                brandHit: Boolean(brandHit && brand.contains(brandHit)),
                brandVisible: brandRect.width > 0 && brandRect.height > 0 && getComputedStyle(brand).visibility === "visible",
                footerBoxRetained: footerRect.width > 0 && footerRect.height > 0,
                footerVisibility: getComputedStyle(sharedFooter).visibility,
                headerBoxRetained: headerRect.width > 0 && headerRect.height > 0,
                headerVisibility: getComputedStyle(sharedHeader).visibility,
                renderedFocusStops,
                sharedDisplay: getComputedStyle(sharedNavigation).display,
                sharedToggleArea: sharedRect.width * sharedRect.height,
                specimenExpanded: specimen.classList.contains("is-drawer-expanded")
              };
            });
            assert(ownership?.specimenExpanded && ownership.brandVisible && ownership.brandHit && ownership.sharedDisplay === "none" && ownership.sharedToggleArea === 0, `Expected the ${state} expanded SideNavigation specimen to own the mobile viewport without shared chrome covering its visible brand; got ${JSON.stringify(ownership)}.`);

            await specimenClose.focus();
            assert(await specimenClose.evaluate(node => document.activeElement === node), `Expected the ${state} expanded SideNavigation specimen close control to receive focus before the Tab regression.`);
            const sharedFocusStops: string[] = [];
            let returnedToClose = false;
            for (let index = 0; index < ownership.renderedFocusStops + 2; index += 1) {
              await page.keyboard.press("Tab");
              const focusState = await page.evaluate(() => {
                const active = document.activeElement;
                const specimenCloseControl = document.querySelector("#component-side-navigation-docs .bf-side-navigation-drawer .bf-side-navigation-toggle.is-in-drawer");
                const owner = active?.closest(".pc-header, .pc-footer, .pc-nav");
                if (!(active instanceof HTMLElement)) return { returnedToClose: false, sharedChrome: null };
                if (!(owner instanceof HTMLElement)) return { returnedToClose: active === specimenCloseControl, sharedChrome: null };
                const ownerName = owner.classList.contains("pc-header") ? "header" : owner.classList.contains("pc-footer") ? "footer" : "navigation";
                return {
                  returnedToClose: active === specimenCloseControl,
                  sharedChrome: `${ownerName}:${active.tagName.toLowerCase()}${active.id ? `#${active.id}` : ""}${active.className ? `.${String(active.className).trim().replace(/\s+/g, ".")}` : ""}`
                };
              });
              if (focusState.sharedChrome) sharedFocusStops.push(focusState.sharedChrome);
              if (focusState.returnedToClose) {
                returnedToClose = true;
                break;
              }
            }
            assert(sharedFocusStops.length === 0, `Expected Tab from the ${state} specimen close control never to reach hidden shared header/footer/navigation controls; reached ${sharedFocusStops.join(", ")}.`);
            assert(returnedToClose, `Expected Tab from the ${state} specimen close control to complete one full document focus cycle without entering shared chrome.`);
            assert(ownership.headerVisibility === "hidden" && ownership.footerVisibility === "hidden" && ownership.headerBoxRetained && ownership.footerBoxRetained, `Expected the ${state} expanded SideNavigation specimen to hide shared header/footer rendering and focus while retaining their layout boxes; got ${JSON.stringify(ownership)}.`);

            await page.keyboard.press("Escape");
            await page.waitForFunction(() => !document.querySelector("#component-side-navigation-docs")?.classList.contains("is-drawer-expanded") && getComputedStyle(document.querySelector(".pc-nav") as Element).display !== "none");
            if (state === "reopened") {
              assert(await specimenToggle.evaluate(node => document.activeElement === node), "Expected Escape after the keyboard-reopened Tab regression to close the specimen drawer and restore focus to its own trigger.");
            } else {
              await specimenToggle.focus();
              assert(await specimenToggle.evaluate(node => document.activeElement === node), "Expected the initially expanded specimen trigger to accept focus after Escape closes its markup-open drawer.");
            }

            const expectedSharedControls = ["navigation", "tone", "baseline", "version", "tier"] as const;
            const reachedSharedControls = new Map<string, boolean>();
            const restoredFocusStopCount = await page.evaluate(() => {
              const focusableSelector = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
              return Array.from(document.querySelectorAll<HTMLElement>(focusableSelector)).filter(element => {
                const style = getComputedStyle(element);
                const rect = element.getBoundingClientRect();
                return style.display !== "none" && style.visibility === "visible" && rect.width > 0 && rect.height > 0;
              }).length;
            });
            let restoredCycleComplete = false;
            for (let index = 0; index < restoredFocusStopCount + 2; index += 1) {
              await page.keyboard.press("Tab");
              const focusState = await page.evaluate(() => {
                const active = document.activeElement;
                const specimenTrigger = document.querySelector("#component-side-navigation-docs > .bf-side-navigation-toggle");
                if (!(active instanceof HTMLElement)) return { cycleComplete: false, hit: false, key: null };
                const key = active.matches(".pc-nav > .bf-side-navigation > .bf-side-navigation-toggle") ? "navigation"
                  : active.matches("[data-page-chrome-tone-toggle]") ? "tone"
                    : active.matches("[data-page-chrome-baseline-toggle]") ? "baseline"
                      : active.matches("[data-page-chrome-version-select]") ? "version"
                        : active.matches("[data-page-chrome-tier-select]") ? "tier"
                          : null;
                const interactionOwner = active.closest<HTMLElement>("label") ?? active;
                const rect = interactionOwner.getBoundingClientRect();
                const hit = document.elementFromPoint(rect.left + (rect.width / 2), rect.top + (rect.height / 2));
                return {
                  cycleComplete: active === specimenTrigger,
                  hit: Boolean(hit && (hit === interactionOwner || interactionOwner.contains(hit))),
                  key
                };
              });
              if (focusState.key) reachedSharedControls.set(focusState.key, focusState.hit);
              if (focusState.cycleComplete) {
                restoredCycleComplete = true;
                break;
              }
            }
            assert(restoredCycleComplete && expectedSharedControls.every(control => reachedSharedControls.get(control)), `Expected one real Tab cycle after Escape from the ${state} specimen drawer to reach hit-testable shared navigation and all four footer controls; got ${JSON.stringify(Object.fromEntries(reachedSharedControls))}.`);
          };

          if (pageSpec.label === "SideNavigation") {
            await verifySpecimenViewportOwnership("initial");
          }

          await drawerToggle.focus();
          await drawerToggle.press("Enter");
          await page.waitForFunction(() => document.querySelector(".pc-nav > .bf-side-navigation")?.classList.contains("is-drawer-expanded"));
          assert(await page.locator(".pc-nav .bf-side-navigation-drawer").getAttribute("aria-hidden") === "false", `Expected ${pageSpec.label}/mobile the shared BF drawer toggle to expose the catalog.`);
          await page.keyboard.press("Escape");
          assert(await page.locator(".pc-nav .bf-side-navigation-drawer").getAttribute("aria-hidden") === "true" && await drawerToggle.getAttribute("aria-expanded") === "false" && await drawerToggle.evaluate(node => document.activeElement === node), `Expected ${pageSpec.label}/mobile Escape to close the shared BF catalog drawer and restore focus.`);

          if (pageSpec.label === "SideNavigation") {
            await specimenToggle.focus();
            await specimenToggle.press("Space");
            await page.waitForFunction(() => document.querySelector("#component-side-navigation-docs")?.classList.contains("is-drawer-expanded"));
            assert(await page.locator(".pc-nav").evaluate(node => getComputedStyle(node).display === "none") && !await page.locator(".pc-nav > .bf-side-navigation").evaluate(node => node.classList.contains("is-drawer-expanded")), "Expected the specimen and shared page-navigation toggles to preserve independent drawer state.");
            await verifySpecimenViewportOwnership("reopened");
          }

          await page.locator("main, .pc-content").first().scrollIntoViewIfNeeded();
          await versionSelect.focus();
          await page.keyboard.press("End");
          await page.waitForFunction(() => document.querySelector<HTMLLinkElement>("link[data-bundle-version]")?.dataset.bundleVersion === "after");
          await page.keyboard.press("Home");
          await page.waitForFunction(() => document.querySelector<HTMLLinkElement>("link[data-bundle-version]")?.dataset.bundleVersion === "before");
          await tierSelect.focus();
          await page.keyboard.press("End");
          await page.waitForFunction(() => document.querySelector<HTMLLinkElement>("link[data-bundle-tier]")?.dataset.bundleTier === "os");
          await page.keyboard.press("Home");
          await page.waitForFunction(() => document.querySelector<HTMLLinkElement>("link[data-bundle-tier]")?.dataset.bundleTier === "editorial");
        }

        for (const version of versions) {
          await versionSelect.selectOption(version);
          for (const tier of tiers) {
            await tierSelect.selectOption(tier);
            await page.waitForFunction(({ expectedTier, expectedVersion }) => {
              const link = document.querySelector<HTMLLinkElement>("link[data-bundle-version]");
              return link?.dataset.bundleTier === expectedTier && link.dataset.bundleVersion === expectedVersion && document.body.dataset.bfTier === expectedTier;
            }, { expectedTier: tier, expectedVersion: version });
            await waitForFonts(page);

            const state = await page.evaluate(async ({ expectedVersion, expectedWidth }) => {
              const link = document.querySelector<HTMLLinkElement>("link[data-bundle-version]");
              const footer = document.querySelector<HTMLElement>("[data-page-chrome].pc-footer");
              const nav = document.querySelector<HTMLElement>("[data-page-chrome].pc-nav");
              const response = link ? await fetch(link.href, { cache: "no-store" }) : null;
              const bytes = response ? new Uint8Array(await response.arrayBuffer()) : new Uint8Array();
              const digest = bytes.length > 0 ? await crypto.subtle.digest("SHA-256", bytes) : null;
              const sha256 = digest ? Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("") : "";
              const footerRect = footer?.getBoundingClientRect();
              const versionControl = document.querySelector<HTMLElement>("[data-page-chrome-version-select]");
              const versionRect = versionControl?.getBoundingClientRect();
              const versionHit = versionRect ? document.elementFromPoint(versionRect.left + (versionRect.width / 2), versionRect.top + (versionRect.height / 2)) : null;
              const tierControl = document.querySelector<HTMLElement>("[data-page-chrome-tier-select]");
              const tierRect = tierControl?.getBoundingClientRect();
              const tierHit = tierRect ? document.elementFromPoint(tierRect.left + (tierRect.width / 2), tierRect.top + (tierRect.height / 2)) : null;
              return {
                bodyTier: document.body.dataset.bfTier,
                documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                footerBottom: footerRect ? window.innerHeight - footerRect.bottom : null,
                footerPosition: footer ? getComputedStyle(footer).position : null,
                href: link?.href,
                innerWidth: window.innerWidth,
                navPosition: nav ? getComputedStyle(nav).position : null,
                pageLinksPreserveVersion: Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-page-chrome] a[href]"))
                  .filter(anchor => anchor.href.startsWith(window.location.origin))
                  .every(anchor => new URL(anchor.href).searchParams.get("bundle") === expectedVersion),
                selectedTier: (document.querySelector("[data-page-chrome-tier-select]") as HTMLSelectElement | null)?.value,
                selectedVersion: (document.querySelector("[data-page-chrome-version-select]") as HTMLSelectElement | null)?.value,
                sha256,
                urlVersion: new URL(window.location.href).searchParams.get("bundle"),
                tierControlHit: Boolean(tierControl && tierHit && (tierHit === tierControl || tierHit.closest("[data-page-chrome-tier-select]") === tierControl)),
                versionControlHit: Boolean(versionControl && versionHit && (versionHit === versionControl || versionHit.closest("[data-page-chrome-version-select]") === versionControl)),
                viewportMatches: window.matchMedia(`(width: ${expectedWidth}px)`).matches,
                wholePageUsesSharedChrome: document.querySelectorAll(".review-controls, .review-provenance, [data-review-canvas]").length === 0
              };
            }, { expectedVersion: version, expectedWidth: viewport.width });

            const expectedHref = version === "before" ? `/demo/spec-028/before/${tier}.css` : `/dist/tiers/${tier}/styles.css`;
            assert(state.innerWidth === viewport.width && state.viewportMatches, `Expected ${pageSpec.label}/${version}/${tier}/${viewport.label} to use a real ${viewport.width}px viewport; got ${JSON.stringify(state)}.`);
            assert(state.href?.includes(expectedHref) && (version === "after" || state.sha256 === provenance.before.bundles[tier]), `Expected ${pageSpec.label}/${version}/${tier}/${viewport.label} to load the tier stylesheet and preserve the frozen Before hash; got ${JSON.stringify(state)}.`);
            assert(state.bodyTier === tier && state.selectedTier === tier && state.selectedVersion === version && state.urlVersion === version, `Expected ${pageSpec.label}/${version}/${tier}/${viewport.label} controls, URL and body tier to stay synchronized; got ${JSON.stringify(state)}.`);
            assert(state.wholePageUsesSharedChrome && state.pageLinksPreserveVersion && state.versionControlHit && state.tierControlHit && state.footerPosition === "fixed" && Math.abs(state.footerBottom ?? Number.POSITIVE_INFINITY) <= 0.5, `Expected ${pageSpec.label}/${version}/${tier}/${viewport.label} to reuse hit-testable sticky shared BF chrome and preserve the selected bundle in navigation; got ${JSON.stringify(state)}.`);
            assert(state.documentOverflow <= 1 && state.navPosition === (viewport.label === "mobile" ? "static" : "fixed"), `Expected ${pageSpec.label}/${version}/${tier}/${viewport.label} to use the responsive BF layout without fake mobile framing or horizontal overflow; got ${JSON.stringify(state)}.`);
            assert(await sentinelHandle.evaluate(node => node.isConnected), `Expected ${pageSpec.label}/${version}/${tier}/${viewport.label} version switching to preserve the actual specimen node.`);

            if (version === "after") {
              if (pageSpec.label === "Tooltip") {
                const trigger = page.locator("[data-tooltip-positioned] > .bf-button");
                const message = page.locator("[data-tooltip-positioned] > .bf-tooltip-message");
                await page.mouse.move(0, 0);
                await trigger.blur();
                await page.waitForFunction(() => document.querySelector("[data-tooltip-positioned] > .bf-tooltip-message")?.getAttribute("aria-hidden") === "true");
                await trigger.focus();
                await page.waitForFunction(() => {
                  const tooltipMessage = document.querySelector("[data-tooltip-positioned] > .bf-tooltip-message");
                  return tooltipMessage?.getAttribute("aria-hidden") === "false" && getComputedStyle(tooltipMessage).visibility === "visible";
                });
                assert(await message.getAttribute("aria-hidden") === "false", `Expected ${tier}/${viewport.label} Tooltip focus to expose its real message.`);
                await trigger.blur();
                await trigger.hover();
                await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-tooltip-positioned] > .bf-tooltip-message") as Element).visibility === "visible");
              } else if (pageSpec.label === "Cards") {
                const toggle = page.locator("[data-card-popup-owner] .bf-contextual-menu-toggle");
                const popup = page.locator("[data-card-popup]");
                if (await popup.getAttribute("aria-hidden") === "true") {
                  await toggle.click();
                  assert(await popup.getAttribute("aria-hidden") === "false", `Expected ${tier}/${viewport.label} Card menu toggle to open the real popup.`);
                }
                await toggle.click();
                assert(await popup.getAttribute("aria-hidden") === "true", `Expected ${tier}/${viewport.label} Card menu toggle to close the real popup.`);
                await toggle.click();
                await page.keyboard.press("Escape");
                assert(await popup.getAttribute("aria-hidden") === "true" && await toggle.getAttribute("aria-expanded") === "false", `Expected ${tier}/${viewport.label} Escape to close the real Card popup.`);
                await toggle.click();
              } else if (pageSpec.label === "Form") {
                const field = page.locator("input:not([type='hidden']):not([disabled])").first();
                await field.focus();
                assert(await field.evaluate(node => document.activeElement === node), `Expected ${tier}/${viewport.label} the real Form field to remain interactive after bundle switching.`);
              }
            }
          }
        }

        const baselineToggle = page.locator("[data-page-chrome-baseline-toggle]");
        const beforeBaseline = await baselineToggle.isChecked();
        await baselineToggle.locator("..").click();
        assert(await page.locator("body").evaluate((body, before) => body.classList.contains("u-baseline-grid") !== before, beforeBaseline), `Expected ${pageSpec.label}/${viewport.label} the shared BF baseline toggle to control the real page.`);
        assert(runtimeErrors.length === 0, `Expected ${pageSpec.label}/${viewport.label} version matrix to avoid runtime errors; got ${runtimeErrors.join(" | ")}.`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

async function verifyHeadingWeightsAndEmphasis(origin: string): Promise<void> {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1440, height: 960 } });
    await page.goto(`${origin}/demo/components/headings.html`, { waitUntil: "networkidle" });
    await waitForFonts(page);
    const tierSelect = page.locator("[data-page-chrome-tier-select]");
    await tierSelect.waitFor({ state: "visible" });
    // Each direct bundle must switch nested Sites headings at the same width.
    for (const bundleTier of ["editorial", "documentation", "app", "os"] as const) {
      await tierSelect.selectOption(bundleTier);
      await page.waitForFunction(tier => document.body.dataset.bfTier === tier, bundleTier);
      await waitForFonts(page);
      const readings: Record<number, Array<{ tier: string; level: string; weight: number; strong: number; size: number; lineHeight: number }>> = {};
      for (const width of [1036, 1035]) {
        await page.setViewportSize({ width, height: 960 });
        readings[width] = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-heading-tier] [data-heading-level]")].map(heading => {
          const style = getComputedStyle(heading);
          return {
            tier: heading.closest<HTMLElement>("[data-heading-tier]")!.dataset.headingTier!,
            level: heading.dataset.headingLevel!,
            weight: Number(style.fontWeight),
            strong: Number(getComputedStyle(heading.querySelector("strong")!).fontWeight),
            size: Number.parseFloat(style.fontSize),
            lineHeight: Number.parseFloat(style.lineHeight)
          };
        }));
      }
      assert(readings[1036].length === 24, `Expected 24 heading specimens in the ${bundleTier} bundle.`);
      for (const [index, wide] of readings[1036].entries()) {
        const narrow = readings[1035][index];
        const label = `${bundleTier} bundle ${wide.tier} ${wide.level}`;
        for (const reading of [wide, narrow]) {
          assert(reading.strong === reading.weight + 200, `Expected ${label} strong emphasis at its weight + 200; got ${reading.weight}/${reading.strong}.`);
        }
        const compact = wide.tier === "editorial" && (wide.level === "h1" || wide.level === "h2");
        if (compact) {
          assert(wide.size === 42 && wide.lineHeight === 48 && narrow.size === 32 && narrow.lineHeight === 40, `Expected ${label} at 42/48 from 1036px and 32/40 below it; got ${wide.size}/${wide.lineHeight} and ${narrow.size}/${narrow.lineHeight}.`);
          assert(wide.weight === (wide.level === "h1" ? 400 : 200) && narrow.weight === wide.weight, `Expected ${label} to keep its Sites weight at both widths.`);
        } else {
          assert(wide.size === narrow.size && wide.lineHeight === narrow.lineHeight, `Expected ${label} to keep one size across the large breakpoint.`);
        }
      }
    }
    console.log("Heading weights passed: 4 bundles, 24 headings at 1036/1035px, strong emphasis +200 and compact Sites h1/h2.");
  } finally {
    await browser.close();
  }
}

async function main(): Promise<void> {
  const rootDir = path.resolve(".");
  const { server, origin } = await createStaticServer(rootDir);

  try {
    // Full verification stays the default; focused flags isolate changed
    // contracts while iterating on bounded regressions.
    if (process.argv.includes("--density-table")) {
      await verifyDenseTableEnrollment(origin);
      await verifyDensityPageGrid(origin);
      console.log("Table density behavior verification passed.");
      return;
    }
    if (process.argv.includes("--navigation-density")) {
      await verifyStaticNavigationIndicators(origin);
      console.log("Static navigation indicator behavior verification passed.");
      return;
    }
    if (process.argv.includes("--indicator-fit")) {
      await verifyIndicatorFit(origin);
      console.log("Indicator fit behavior verification passed.");
      return;
    }
    if (process.argv.includes("--plain-options")) {
      await verifyPlainOptionPitch(origin);
      return;
    }
    if (process.argv.includes("--review-frame")) {
      await verifyReviewFrame(origin);
      return;
    }
    if (process.argv.includes("--single-character")) {
      await verifySingleCharacterIndicators(origin);
      return;
    }
    if (process.argv.includes("--range-surfaces")) {
      await verifyRangeAndSurfaceRepair(origin);
      console.log("Range and surface repair behavior verification passed.");
      return;
    }
    if (process.argv.includes("--headings")) {
      await verifyHeadingWeightsAndEmphasis(origin);
      return;
    }
    await verifyDrawerElevation(origin);
    await verifyProseLinkAlignment(origin);
    await verifyBreadcrumbParagraphLeading(origin);
    await verifyCompactSurfaceContext(origin);
    await verifySurfacePartGaps(origin);
    await verifyCellProviderContext(origin);
    await verifyReviewFrame(origin);
    await verifySingleCharacterIndicators(origin);
    await verifyNativeNumberStepper(origin);
    await verifySideNavigationAccordionGeometry(origin);
    await verifySideNavigationPanelGeometry(origin);
    await verifyPageChromeNavigationScroll(origin);
    await verifyPageChromeHierarchyAndKeylines(origin);
    await verifyExamplePreferencesBeforePaint(origin);
    await verifyExampleMainClearsPageNavigation(origin);
    await verifyPinnedAsideResize(origin);
    await verifyDrawerOverlay(origin);
    await verifyApplicationLayout(origin);
    await verifyTopNavigation(origin);
    await verifyBodySizedUiTypography(origin);
    await verifyHeadingWeightsAndEmphasis(origin);
    await verifyInlineIconMetricAlignment(origin);
    await verifyInlineListSeparatorSpacing(origin);
    await verifyNestedAuxiliaryGeometry(origin);
    await verifyDenseTableEnrollment(origin);
    await verifyDensityPageGrid(origin);
    await verifyStaticNavigationIndicators(origin);
    await verifyIndicatorFit(origin);
    await verifyBlockDerivedInlineGeometry(origin);
    await verifyFractionalScaleBlockDerivedGeometry(origin);
    await verifyCommandPaintOwners(origin);
    await verifySurfacePaintOwners(origin);
    await verifyTooltipPaintBounds(origin);
    await verifyCardOverflowOwnership(origin);
    await verifyQualifiedAnchorStates(origin);
    await verifySemanticRoleClassPrecedence(origin);
    await verifyContainerOwnedSpacing(origin);
    await verifySharedReadableSplitThresholds(origin);
    await verifyRenewalCompositionContracts(origin);
    await verifyAdversarialResponsiveGeometry(origin);
    await verifyDirectAndClassSurfaceGeometry(origin);
    await verifyDtcgSpacingMatrix(origin);
    await verifyNarrowTierSwitchRangeGeometry(origin);
    await verifyRangeAndSurfaceRepair(origin);
    await verifyPlainOptionPitch(origin);
    await verifyNestedGridScoping(origin);
    await verifySkipLink(origin);
    await verifyParityInteractions(origin);
    await verifyReducedNavigationAndTableOfContents(origin);
    await verifyInteractiveTables(origin);
    await verifyPortedCompositionGeometry(origin);
    await verifyRichListsAndTabSectionGeometry(origin);
    await verifySitesRecipeCompositions(origin);
    await verifyContentCardGeometry(origin);
    await verifyLinkedLogoAndStickyFooterGeometry(origin);
    await verifySiteShellPrimitiveGeometry(origin);
    await verifySpec028ReviewDemo(origin);

    console.log("Component behavior verification passed.");
  } finally {
    await closeServer(server);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
