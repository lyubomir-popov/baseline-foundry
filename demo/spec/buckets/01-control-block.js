      import { initSpecRuntime } from "../../spec-runtime.js";
      import { installBaselineMarker, renderGuides } from "./bucket-guides.js";

      const peers = [
        ["Body paragraph", '<p>Body paragraph</p>'],
        ["Plain Button", '<button class="bf-button" type="button">Button</button>'],
        ["Leading icon Button", '<button class="bf-button is-icon" type="button"><span class="bf-icon is-search" aria-hidden="true"></span><span class="bf-button-label">Search</span></button>'],
        ["Icon-only Button", '<button class="bf-button is-icon" type="button" aria-label="Search"><span class="bf-icon is-search" aria-hidden="true"></span></button>'],
        ["Standalone Chip", '<button class="bf-chip" type="button"><span class="bf-chip-value">Chip</span></button>'],
        ["Text input", '<span class="bf-field-boundary"><input class="bf-input" type="text" value="Text input" aria-label="Text input" /></span>', "calc(10ch + 2rem)"],
        ["Password", '<span class="bf-field-boundary"><input class="bf-input" type="password" value="password" aria-label="Password input" /></span>', "calc(9ch + 2rem)"],
        ["Number", '<span class="bf-field-boundary"><input class="bf-input" type="number" value="42" aria-label="Number input" /></span>', "calc(4ch + 3rem)"],
        ["Select", '<span class="bf-field-boundary"><select aria-label="Select"><option>Select an option</option></select></span>', "calc(16ch + 3rem)"],
        ["Tabs · active/inactive", '<div class="bf-tabs"><ul class="bf-tabs-list" role="tablist"><li class="bf-tabs-item"><button class="bf-tabs-link is-active" type="button" role="tab" aria-selected="true" tabindex="0">Active</button></li><li class="bf-tabs-item"><button class="bf-tabs-link" type="button" role="tab" aria-selected="false" tabindex="-1">Inactive</button></li></ul></div>'],
        ["Segmented", '<div class="bf-segmented-control"><ul class="bf-segmented-control-list"><li class="bf-segmented-control-item"><button class="bf-segmented-control-button" type="button">Segment</button></li></ul></div>'],
        ["Pagination", '<nav class="bf-pagination" aria-label="Bucket pagination"><ul class="bf-pagination-items"><li class="bf-pagination-item"><a class="bf-pagination-link" href="#bucket-rows">1</a></li></ul></nav>'],
        ["Menu set", '<ul class="bf-contextual-menu-dropdown" aria-hidden="false"><li class="bf-contextual-menu-group"><button class="bf-contextual-menu-link" type="button">Open</button></li></ul>'],
        ["Nav menu", '<ul class="bf-top-navigation-dropdown" aria-hidden="false"><li><a class="bf-top-navigation-dropdown-item" href="#bucket-rows">Open</a></li></ul>']
      ];
      const container = document.querySelector("#bucket-rows");
      const section = document.createElement("section");
      section.className = "bucket-row";
      section.innerHTML = '<h2 class="bf-h6">Shipped peers</h2><div class="bucket-track"><div class="bucket-guide-layer" aria-hidden="true"></div></div>';
      const track = section.querySelector(".bucket-track");
      peers.forEach(([caption, html, width]) => {
        const sample = document.createElement("div");
        sample.className = "bucket-sample";
        sample.innerHTML = `<div class="bucket-probe">${html}</div><span class="bucket-caption">${caption}</span><pre hidden aria-label="Computed geometry"></pre>`;
        if (width) sample.style.setProperty("--sample-width", width);
        track.append(sample);
      });
      container.append(section);

      const format = value => `${Math.round(value * 100) / 100}px`;
      function updateMeasurements() {
        const paragraph = document.querySelector(".bucket-row .bucket-sample p");
        const nudge = parseFloat(getComputedStyle(paragraph).paddingBlockStart);
        const insetProbe = document.createElement("div");
        insetProbe.style.cssText = "position:absolute;visibility:hidden;padding-block-start:var(--bf-control-block-inset);";
        document.body.append(insetProbe);
        const controlInset = parseFloat(getComputedStyle(insetProbe).paddingBlockStart);
        insetProbe.remove();
        const observations = [];
        for (const sample of track.querySelectorAll(".bucket-sample")) {
          const probe = sample.querySelector(".bucket-probe");
          const element = probe.firstElementChild;
          const target = element.matches(".bf-field-boundary, .bf-tabs, .bf-segmented-control, .bf-pagination, .bf-contextual-menu-dropdown, .bf-top-navigation-dropdown")
            ? element.querySelector("input, select, .bf-tabs-link, .bf-segmented-control-button, .bf-pagination-link, .bf-contextual-menu-link, .bf-top-navigation-dropdown-item") : element;
          const owner = element.matches(".bf-field-boundary, .bf-contextual-menu-dropdown, .bf-top-navigation-dropdown")
            ? element : element.matches(".bf-tabs") ? element.querySelector(".bf-tabs-list") : target;
          const style = getComputedStyle(target);
          const ownerStyle = getComputedStyle(owner);
          const box = target.getBoundingClientRect();
          const ownerBox = owner.getBoundingClientRect();
          const margin = parseFloat(ownerStyle.marginBlockEnd) || 0;
          const inset = target.matches("p") ? 0 : controlInset;
          const groupedRows = element.matches(".bf-contextual-menu-dropdown, .bf-top-navigation-dropdown")
            ? [...element.querySelectorAll(".bf-contextual-menu-link, .bf-top-navigation-dropdown-item")]
            : element.matches(".bf-tabs") ? [target] : [];
          const closure = groupedRows.length ? ownerBox.height + margin - groupedRows.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0) : 0;
          const metrics = `font ${style.fontSize} / ${style.lineHeight}\ninset ${format(inset)} · nudge ${format(nudge)}\npad ${style.paddingBlockStart} / ${style.paddingBlockEnd}\nend margin ${format(margin)}${owner === target ? "" : " (owner)"}\nvisible ${format(box.height)} · occupied ${format(ownerBox.height + margin)}${groupedRows.length ? `\nset closure ${format(closure)} (group)` : ""}\nborders ${style.borderBlockStartWidth} / ${style.borderBlockEndWidth}`;
          if (!sample.dataset.markerInstalled) {
            installBaselineMarker(target);
            sample.dataset.markerInstalled = "true";
          }
          observations.push({ sample, target, owner, metrics });
        }
        renderGuides(track, observations, 1);
        updateSeatPrototype();
      }

      // Text seat prototype: real BF CSS, with the private seat knob set on a
      // nested product root. Current keeps the shipped 0rem default.
      const SEAT_HEADING_ROLES = ["h1", "h2", "h3", "h4", "h5", "h6"];
      const seatVariants = [
        { key: "current", label: "Current · text keeps its metric nudge only" },
        { key: "all", label: "Prototype A · every text role adds the control inset to both edges" },
        { key: "body", label: "Prototype B · only body-size text adds the control inset" }
      ];
      const seatPeers = [
        ["Body paragraph", "<p>Body paragraph</p>"],
        ["Form label", '<label class="bf-form-label">Form label</label>'],
        ["H6", "<h6>Heading 6</h6>"],
        ["H4", "<h4>Heading 4</h4>"],
        ["H2", "<h2>Heading 2</h2>"],
        ["Button", '<button class="bf-button" type="button">Button</button>'],
        ["Text input", '<span class="bf-field-boundary"><input class="bf-input" type="text" value="Text input" aria-label="Text input" /></span>', "calc(10ch + 2rem)"]
      ];
      const SEAT_REFERENCE = seatPeers.findIndex(([caption]) => caption === "Button");
      const lorem = [
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua, ut enim ad minim veniam.",
        "Quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse.",
        "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum. Curabitur pretium tincidunt lacus.",
        "Nulla gravida orci a odio, et tempus feugiat. Pellentesque habitant morbi tristique senectus et netus et malesuada fames ac turpis egestas.",
        "Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere cubilia curae. Donec velit neque, auctor sit amet aliquam vel.",
        "Praesent sapien massa, convallis a pellentesque nec, egestas non nisi. Vivamus suscipit tortor eget felis porttitor volutpat."
      ];
      // A zero-gap article: every pixel of height comes from the text seats.
      const seatFlow = `<article class="bucket-seat-article">${["h1", "h2", "h3", "h4", "h5", "h6"]
        .map((tag, index) => `<${tag}>Heading ${index + 1} lorem ipsum</${tag}><p>${lorem[index]}</p>`).join("")}</article>`;

      const seatRoots = [];
      const seatTracks = [];
      const seatIntro = document.createElement("section");
      seatIntro.className = "bucket-row";
      seatIntro.innerHTML = '<h2 class="bf-h6">Text seat prototype</h2><p class="bucket-intro">Every specimen follows a horizontal rule and sits in its own parent, so the browser cannot baseline-align across them. Lines come from the Button in each row; ticks show each peer. Captions give the peer’s baseline offset from the Button’s baseline and its occupied block.</p>';
      container.append(seatIntro);
      for (const variant of seatVariants) {
        const row = document.createElement("section");
        row.className = "bucket-row";
        row.innerHTML = `<h3 class="bf-h6">${variant.label}</h3><div class="bucket-track"><div class="bucket-guide-layer" aria-hidden="true"></div></div>`;
        const seatTrack = row.querySelector(".bucket-track");
        const root = document.createElement("div");
        root.className = "bf-theme bucket-seat-root";
        root.dataset.seatVariant = variant.key;
        for (const [caption, html, width] of seatPeers) {
          const sample = document.createElement("div");
          sample.className = "bucket-sample";
          sample.innerHTML = `<div class="bucket-probe"><hr />${html}</div><span class="bucket-caption">${caption}</span><span class="bucket-caption bucket-seat-reading"></span><pre hidden aria-label="Computed geometry"></pre>`;
          if (width) sample.style.setProperty("--sample-width", width);
          root.append(sample);
        }
        seatTrack.append(root);
        container.append(row);
        seatRoots.push(root);
        seatTracks.push(seatTrack);
      }
      const flowRow = document.createElement("section");
      flowRow.className = "bucket-row";
      flowRow.innerHTML = '<h3 class="bf-h6">Blog column · h1–h6 with paragraphs, zero container gaps</h3><div class="bucket-track bucket-seat-flows"></div>';
      const flowTrack = flowRow.querySelector(".bucket-track");
      for (const variant of seatVariants) {
        const root = document.createElement("div");
        root.className = "bf-theme bucket-seat-root bucket-seat-flow";
        root.dataset.seatVariant = variant.key;
        root.innerHTML = `<span class="bucket-caption">${variant.label.split(" · ")[0]}</span><span class="bucket-caption bucket-seat-reading"></span>${seatFlow}`;
        flowTrack.append(root);
        seatRoots.push(root);
      }
      container.append(flowRow);

      function syncSeatRoots() {
        const inherited = [...document.body.classList].filter(name => /^bf-tier-|^is-(dark|light)$/.test(name));
        for (const root of seatRoots) {
          root.classList.remove(...[...root.classList].filter(name => /^bf-tier-|^is-(dark|light)$/.test(name)));
          root.classList.add(...inherited);
          root.style.cssText = "";
          if (root.dataset.seatVariant === "current") continue;
          root.style.setProperty("--_bf-text-seat-inset", "var(--bf-control-block-inset)");
          if (root.dataset.seatVariant !== "body") continue;
          const style = getComputedStyle(root);
          const bodySize = style.getPropertyValue("--bf-body-font-size").trim();
          for (const role of SEAT_HEADING_ROLES) {
            if (style.getPropertyValue(`--bf-${role}-font-size`).trim() !== bodySize) root.style.setProperty(`--_bf-${role}-seat-inset`, "0rem");
          }
        }
      }

      function updateSeatPrototype() {
        syncSeatRoots();
        seatTracks.forEach(seatTrack => {
          const observations = [...seatTrack.querySelectorAll(".bucket-sample")].map(sample => {
            const probe = sample.querySelector(".bucket-probe");
            const element = probe.querySelector(":scope > :not(hr)");
            const target = element.matches(".bf-field-boundary") ? element.querySelector("input") : element;
            if (!sample.dataset.markerInstalled) {
              installBaselineMarker(target);
              sample.dataset.markerInstalled = "true";
            }
            return { sample, target, owner: element, metrics: "" };
          });
          renderGuides(seatTrack, observations, SEAT_REFERENCE);
          const reference = seatTrack.querySelectorAll(".bucket-sample")[SEAT_REFERENCE];
          const referenceBaseline = parseFloat(reference.dataset.guideBaseline);
          observations.forEach(({ sample, owner }) => {
            const ownerBox = owner.getBoundingClientRect();
            const occupied = ownerBox.height + (parseFloat(getComputedStyle(owner).marginBlockEnd) || 0);
            const rule = sample.querySelector("hr").getBoundingClientRect();
            const baseline = parseFloat(sample.dataset.guideBaseline);
            const delta = Number.isFinite(baseline) ? Math.round((baseline - referenceBaseline) * 100) / 100 : null;
            sample.dataset.seatBaselineDelta = delta === null ? "unavailable" : String(delta);
            sample.dataset.seatOccupied = format(occupied);
            sample.dataset.seatRuleToBaseline = Number.isFinite(baseline) ? format(baseline - (rule.bottom - seatTrack.getBoundingClientRect().top)) : "unavailable";
            sample.querySelector(".bucket-seat-reading").textContent = `Δ ${delta === null ? "–" : `${delta > 0 ? "+" : ""}${delta}px`} · occ ${format(occupied)} · rule→base ${sample.dataset.seatRuleToBaseline}`;
          });
        });
        const flows = [...flowTrack.querySelectorAll(".bucket-seat-flow")];
        const occupiedBy = (root, selector) => [...root.querySelectorAll(selector)]
          .reduce((sum, element) => sum + element.getBoundingClientRect().height + (parseFloat(getComputedStyle(element).marginBlockEnd) || 0), 0);
        const readings = flows.map(root => ({
          total: root.querySelector(".bucket-seat-article").getBoundingClientRect().height,
          headings: occupiedBy(root, ".bucket-seat-article > :is(h1, h2, h3, h4, h5, h6)"),
          paragraphs: occupiedBy(root, ".bucket-seat-article > p")
        }));
        const signed = value => `${value >= 0 ? "+" : ""}${format(value)}`;
        flows.forEach((root, index) => {
          const { total, headings, paragraphs } = readings[index];
          const base = readings[0];
          root.dataset.seatFlowHeight = format(total);
          root.querySelector(".bucket-seat-reading").textContent = index === 0
            ? `Column ${format(total)} (headings ${format(headings)}, paragraphs ${format(paragraphs)})`
            : `Column ${format(total)} · ${signed(total - base.total)} (${Math.round(((total - base.total) / base.total) * 1000) / 10}%) · headings ${signed(headings - base.headings)}, paragraphs ${signed(paragraphs - base.paragraphs)}`;
        });
      }
      const stylesheet = document.querySelector("#spec-tier-stylesheet");
      stylesheet.addEventListener("load", () => document.fonts.ready.then(() => requestAnimationFrame(updateMeasurements)));
      window.addEventListener("resize", updateMeasurements, { passive: true });
      new MutationObserver(() => requestAnimationFrame(updateMeasurements)).observe(document.body, { attributes: true, attributeFilter: ["class"] });
      await initSpecRuntime();
      await document.fonts.ready;
      requestAnimationFrame(updateMeasurements);
