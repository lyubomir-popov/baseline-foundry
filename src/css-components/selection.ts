/**
 * Selected, pressed and current states outside navigation and tabs (owner
 * decision, 2026-11-28). Only Top Navigation, Side Navigation and Tabs carry
 * the bar-thickness selection mark. These components take Vanilla's active
 * background instead, which each component sets with its own rule.
 *
 * Forced colors flatten that fill, so the state becomes the system selection
 * pair, painted as a native selected option is: the owner opts out of the
 * text backplate and its content inherits SelectedItemText. A focus ring
 * inside the fill uses SelectedItemText, which contrasts with SelectedItem by
 * definition; Highlight may equal SelectedItem. Like a native option, the
 * pair applies without the component's colour transition.
 */
// [owner, state, focus]. The state sits outside :where() so these rules
// outrank each component's own selected fill, which Chip writes the same way.
const selected: Array<[string, string, string]> = [
  [".bf-button", "[aria-pressed='true']", ":focus-visible"],
  [".bf-chip", ":is([aria-pressed='true'], .is-selected)", ":focus-visible"],
  [".bf-choice-row", ":is(.is-active, :has(input[type='radio']:checked))", ":has(:focus-visible)"],
  [":is(.bf-segmented-control-button, .bf-tab-buttons-button)", ":is(.is-active, [aria-pressed='true'], [aria-selected='true'])", ":focus-visible"],
  [".bf-pagination-link", ":is(.is-active, [aria-current='page'], [aria-current='true'])", ":focus-visible"],
  [".bf-option-card", ".is-active", ":focus-visible"]
];
const owners = selected.map(([owner, state, focus]) => ({ owner: `:where(.bf-theme) :where(${owner})${state}`, focus }));

export function selectionCss(): string {
  return `@media (forced-colors: active) {
${owners.map(({ owner }) => `  ${owner}`).join(",\n")} {
    background-color: SelectedItem;
    color: SelectedItemText;
    forced-color-adjust: none;
    transition: none;
  }

${owners.map(({ owner }) => `  ${owner} :where(*)`).join(",\n")} {
    color: inherit;
  }

${owners.map(({ owner, focus }) => `  ${owner}:is(${focus}),\n  ${owner}:is(${focus})::after`).join(",\n")} {
    outline-color: SelectedItemText;
  }
}`;
}
