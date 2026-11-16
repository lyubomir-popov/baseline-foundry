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
      const seatVariants = [
        { key: "before", label: "Before · text keeps its metric nudge only" },
        { key: "adopted", label: "Adopted · root-size text takes the control seat" }
      ];
      const gapVariants = [
        ...seatVariants,
        { key: "retuned", label: "Adopted + gaps 4/12/32 · group and section gaps less the 8px seat" }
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
      seatIntro.innerHTML = '<h2 class="bf-h6">Text seat · adopted 2026-11-16</h2><p class="bucket-intro">Root-size text adds the control block inset to both metric edges, so one line occupies exactly a control’s seat; larger roles keep their metric seat. Before resets the private seat to 0rem on the same markup. Every specimen follows a horizontal rule in its own parent, so the browser cannot baseline-align across them. Captions give each peer’s baseline offset from the Button and its occupied block.</p>';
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

      // Evidence for the adopted seat: titles beside actions, heading proximity,
      const problemLorem = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore.";
      const problems = [
        {
          key: "title",
          title: "Title beside actions",
          note: "Red = title baseline, blue = Button baseline. Root-size text joins the Button baseline; 18px titles (Docs h5/h6, App h3/h4 and the App panel title) keep the alignment they already had. Seating every role would have moved them about 4px off.",
          html: `<div class="bucket-problem" data-problem="pair"><div class="bf-panel-header"><h2 class="bf-panel-title">Settings</h2><div class="bf-panel-controls"><button class="bf-button" type="button">Save</button></div></div><span class="bucket-caption bucket-problem-reading"></span></div>
            <div class="bucket-problem" data-problem="pair"><div class="bf-cluster"><h6>Section title</h6><button class="bf-button is-base" type="button">Edit</button></div><span class="bucket-caption bucket-problem-reading"></span></div>
            <div class="bucket-problem" data-problem="pair"><div class="bf-cluster"><p>3 items selected</p><button class="bf-button" type="button">Delete</button></div><span class="bucket-caption bucket-problem-reading"></span></div>`
        },
        {
          key: "proximity",
          title: "Heading proximity",
          note: "Gapless flow. Lines mark every baseline; labels give the baseline distance above and below each heading. A heading should sit closer to the text it introduces than to the text before it.",
          html: `<article class="bucket-seat-article bucket-problem" data-problem="proximity"><p>${problemLorem}</p><h4>Heading 4</h4><p>${problemLorem}</p><h6>Heading 6</h6><p>${problemLorem}</p></article><span class="bucket-caption bucket-problem-reading"></span>`
        },
        {
          key: "component",
          title: "Component arithmetic · repaired",
          note: "Shipped metric-flush Notification. Its end padding now subtracts only the unseated metric nudges, so the whole-unit seat keeps the shell on the grid instead of clamping its padding to zero.",
          html: `<div class="bucket-problem" data-problem="component"><section class="bf-notification is-information" aria-label="Seat specimen notification"><span class="bf-icon bf-notification-icon" aria-hidden="true"></span><div class="bf-notification-content bf-stack is-metric-flush"><h2 class="bf-notification-title bf-h6">Permissions changed</h2><p class="bf-notification-message">Anyone with project access can now view invited collaborators.</p></div></section><span class="bucket-caption bucket-problem-reading"></span></div>`
        }
      ];
      const problemsIntro = document.createElement("section");
      problemsIntro.className = "bucket-row";
      problemsIntro.innerHTML = '<h2 class="bf-h6">Seat evidence</h2><p class="bucket-intro">Each specimen renders the same shipped markup Before and Adopted. Density cost is the blog column above; the gap sequence row below shows a candidate retune.</p>';
      container.append(problemsIntro);
      for (const problem of problems) {
        const row = document.createElement("section");
        row.className = "bucket-row";
        row.innerHTML = `<h3 class="bf-h6">${problem.title}</h3><p class="bucket-caption bucket-problem-note">${problem.note}</p><div class="bucket-track bucket-seat-flows"></div>`;
        const problemTrack = row.querySelector(".bucket-track");
        for (const variant of seatVariants) {
          const root = document.createElement("div");
          root.className = "bf-theme bucket-seat-root bucket-seat-flow bucket-problem-root";
          root.dataset.seatVariant = variant.key;
          root.innerHTML = `<span class="bucket-caption">${variant.label.split(" · ")[0]}</span>${problem.html}`;
          problemTrack.append(root);
          seatRoots.push(root);
        }
        container.append(row);
      }

      const gapLorem = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";
      const gapSpecimen = `<div class="bf-stack is-section bucket-gap-specimen">
          <div class="bf-stack"><h3>Install</h3><p>${gapLorem}</p><p>${gapLorem}</p><div class="bf-cluster"><button class="bf-button" type="button">Install</button><button class="bf-button is-base" type="button">Read more</button></div></div>
          <div class="bf-stack"><h4>Configure</h4><p>${gapLorem}</p><div class="bf-field"><label class="bf-form-label">Channel</label><div class="bf-control"><span class="bf-field-boundary"><input class="bf-input" type="text" value="latest/stable" aria-label="Channel" /></span></div></div></div>
        </div>`;
      const gapRow = document.createElement("section");
      gapRow.className = "bucket-row";
      gapRow.innerHTML = '<h3 class="bf-h6">Gap sequence · real stacks</h3><p class="bucket-caption bucket-problem-note">A section stack of two default pattern stacks. Docs/App ship item/group/section gaps of 4/20/40; the third column subtracts the 8px text seat from the group and section gaps (4/12/32). Site and OS have no seat, so every column matches there.</p><div class="bucket-track bucket-seat-flows"></div>';
      const gapTrack = gapRow.querySelector(".bucket-track");
      for (const variant of gapVariants) {
        const root = document.createElement("div");
        root.className = "bf-theme bucket-seat-root bucket-seat-flow bucket-gap-root";
        root.dataset.seatVariant = variant.key;
        root.innerHTML = `<span class="bucket-caption">${variant.label}</span><span class="bucket-caption bucket-seat-reading"></span>${gapSpecimen}`;
        gapTrack.append(root);
        seatRoots.push(root);
      }
      container.append(gapRow);

      function addTextMarkers(element) {
        if (element.dataset.textMarkers) return;
        const text = [...element.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        if (!text) return;
        const label = document.createElement("span");
        label.className = "bucket-measured-text";
        const first = document.createElement("span");
        const last = document.createElement("span");
        first.className = "bucket-baseline-marker is-first";
        last.className = "bucket-baseline-marker is-last";
        first.setAttribute("aria-hidden", "true");
        last.setAttribute("aria-hidden", "true");
        text.replaceWith(label);
        label.append(first, text, last);
        element.dataset.textMarkers = "true";
      }
      const firstBaseline = element => element.querySelector(".bucket-baseline-marker.is-first").getBoundingClientRect().top;
      const lastBaseline = element => element.querySelector(".bucket-baseline-marker.is-last").getBoundingClientRect().top;
      function drawProblemLine(host, y, kind, label) {
        const line = document.createElement("span");
        line.className = `bucket-problem-line is-${kind}`;
        line.style.insetBlockStart = `${y}px`;
        host.append(line);
        if (!label) return;
        const tag = document.createElement("span");
        tag.className = "bucket-problem-label";
        tag.style.insetBlockStart = `${y}px`;
        tag.textContent = label;
        host.append(tag);
      }

      function measureProblems() {
        const signedPx = value => `${value > 0 ? "+" : ""}${format(value)}`;
        for (const specimen of document.querySelectorAll(".bucket-problem")) {
          specimen.querySelectorAll(".bucket-problem-line, .bucket-problem-label").forEach(node => node.remove());
          const top = specimen.getBoundingClientRect().top;
          const reading = specimen.dataset.problem === "proximity" ? specimen.nextElementSibling : specimen.querySelector(".bucket-problem-reading");
          if (specimen.dataset.problem === "pair") {
            const title = specimen.querySelector(".bf-panel-title, h6, p");
            const button = specimen.querySelector(".bf-button:last-of-type");
            addTextMarkers(title);
            addTextMarkers(button);
            const titleBaseline = lastBaseline(title) - top;
            const buttonBaseline = lastBaseline(button) - top;
            drawProblemLine(specimen, buttonBaseline, "button");
            drawProblemLine(specimen, titleBaseline, "title");
            const role = title.matches(".bf-panel-title") ? "panel title (h4 role)" : title.tagName.toLowerCase();
            reading.textContent = `${role} ${getComputedStyle(title).fontSize}: ${signedPx(titleBaseline - buttonBaseline)} from Button baseline`;
          } else if (specimen.dataset.problem === "proximity") {
            const blocks = [...specimen.children];
            blocks.forEach(addTextMarkers);
            const notes = [];
            blocks.forEach((block, index) => {
              drawProblemLine(specimen, firstBaseline(block) - top, "button");
              if (lastBaseline(block) !== firstBaseline(block)) drawProblemLine(specimen, lastBaseline(block) - top, "button");
              if (!/^H[1-6]$/.test(block.tagName)) return;
              const above = firstBaseline(block) - lastBaseline(blocks[index - 1]);
              const below = firstBaseline(blocks[index + 1]) - lastBaseline(block);
              drawProblemLine(specimen, firstBaseline(block) - top, "title", `↑${format(above)} ↓${format(below)}`);
              notes.push(`${block.tagName.toLowerCase()} above ${format(above)} / below ${format(below)} (ratio ${Math.round((below / above) * 100) / 100})`);
            });
            reading.textContent = notes.join(" · ");
          } else if (specimen.dataset.problem === "component") {
            const shell = specimen.querySelector(".bf-notification");
            const style = getComputedStyle(shell);
            const baseline = parseFloat(getComputedStyle(specimen.closest(".bf-theme")).getPropertyValue("--bf-baseline")) * parseFloat(getComputedStyle(document.documentElement).fontSize);
            const height = shell.getBoundingClientRect().height + (parseFloat(style.marginBlockEnd) || 0);
            const remainder = Math.round((height % baseline) * 100) / 100;
            const offGrid = Math.min(remainder, Math.round((baseline - remainder) * 100) / 100);
            reading.textContent = `end padding ${style.paddingBlockEnd} · occupied ${format(height)} · ${offGrid < 0.05 ? "on grid" : `off grid by ${format(offGrid)}`}`;
          }
        }
      }

      function syncSeatRoots() {
        const inherited = [...document.body.classList].filter(name => /^bf-tier-|^is-(dark|light)$/.test(name));
        for (const root of seatRoots) {
          root.classList.remove(...[...root.classList].filter(name => /^bf-tier-|^is-(dark|light)$/.test(name)));
          root.classList.add(...inherited);
          root.style.cssText = "";
          if (root.dataset.seatVariant === "before") {
            root.style.setProperty("--_bf-text-seat-inset", "0rem");
            continue;
          }
          if (root.dataset.seatVariant !== "retuned") continue;
          const style = getComputedStyle(root);
          for (const name of ["--bf-section-space-shallow", "--bf-section-space"]) {
            root.style.setProperty(name, `calc(${style.getPropertyValue(name).trim()} - (2 * var(--bf-control-block-inset)))`);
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
        measureProblems();
        measureGaps();
      }

      function measureGaps() {
        const roots = [...gapTrack.querySelectorAll(".bucket-gap-root")];
        const readings = roots.map(root => {
          const [first, second] = root.querySelectorAll(".bucket-gap-specimen > .bf-stack:first-child > p");
          addTextMarkers(first);
          addTextMarkers(second);
          const button = root.querySelector(".bucket-gap-specimen .bf-cluster .bf-button");
          return {
            height: root.querySelector(".bucket-gap-specimen").getBoundingClientRect().height,
            textToText: firstBaseline(second) - lastBaseline(first),
            textToControl: button.getBoundingClientRect().top - lastBaseline(second)
          };
        });
        roots.forEach((root, index) => {
          const { height, textToText, textToControl } = readings[index];
          const delta = height - readings[0].height;
          root.querySelector(".bucket-seat-reading").textContent = `Stack ${format(height)}${index ? ` (${delta >= 0 ? "+" : ""}${format(delta)})` : ""} · p→p baseline ${format(textToText)} · p baseline→Button top ${format(textToControl)}`;
        });
      }
      const stylesheet = document.querySelector("#spec-tier-stylesheet");
      stylesheet.addEventListener("load", () => document.fonts.ready.then(() => requestAnimationFrame(updateMeasurements)));
      window.addEventListener("resize", updateMeasurements, { passive: true });
      new MutationObserver(() => requestAnimationFrame(updateMeasurements)).observe(document.body, { attributes: true, attributeFilter: ["class"] });
      await initSpecRuntime();
      await document.fonts.ready;
      requestAnimationFrame(updateMeasurements);
