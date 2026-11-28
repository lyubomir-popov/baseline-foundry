const compoundEntryExclusions = ":not(.bf-color-control *):not(.bf-search-box *):not(.bf-search-and-filter-search-container *)";

const tableCellSingleLineEntrySubscribers = [
  `input.bf-input:not([type='hidden']):not([type='file']):not([type='color']):not([type='checkbox']):not([type='radio']):not([type='range'])${compoundEntryExclusions}`,
  `input:not([type])${compoundEntryExclusions}`,
  `input[type='text']${compoundEntryExclusions}`,
  `input[type='number']${compoundEntryExclusions}`,
  `input[type='search']${compoundEntryExclusions}`,
  `input[type='password']${compoundEntryExclusions}`,
  `input[type='email']${compoundEntryExclusions}`,
  `input[type='url']${compoundEntryExclusions}`,
  `select.bf-input${compoundEntryExclusions}`,
  `select${compoundEntryExclusions}`
] as const;

const tableCellTextareaSubscribers = [
  `textarea.bf-input${compoundEntryExclusions}`,
  `textarea${compoundEntryExclusions}`
] as const;

// F1: native cells, ARIA cells and .bf-table cells share one cell layout.
export const tableCellHosts = ["td", "th", "[role='cell']", "[role='gridcell']", "[role='rowheader']", "[role='columnheader']"] as const;

// Context selection is separate from the existing, geometry-bearing enrollment.
// No control consumes this channel until its own construction is adopted.
export const cellProviderContextPolicy = {
  currentMember: "--_bf-cell-control-block-current",
  defaultMember: "--bf-control-block-inset-comfortable",
  denseMember: "--bf-control-block-inset-dense",
  providers: tableCellHosts
} as const;

export const componentDensityPolicy = {
  version: 3,
  tableCell: {
    products: ["editorial", "documentation", "app", "os"],
    provider: `:is(${tableCellHosts.join(", ")})`,
    providerBoundaries: [...tableCellHosts, ".bf-theme"],
    subscribers: {
      chips: [".bf-chip"],
      boxedButtons: [".bf-button:not(.is-link)"],
      singleLineEntries: tableCellSingleLineEntrySubscribers,
      textareas: tableCellTextareaSubscribers
    },
    role: "spacing.inset.control.block",
    comfortableMember: "--bf-control-block-inset-comfortable",
    denseMember: "--bf-control-block-inset-dense",
    currentMember: "--bf-density-control-block-inset",
    componentBindings: {
      chip: "--bf-chip-control-block-inset",
      button: "--bf-button-control-block-inset",
      entry: "--bf-entry-control-block-inset"
    }
  },
  staticNavigationChip: {
    products: ["editorial", "documentation", "app", "os"],
    placements: {
      sideNavigationTrailing: {
        provider: ".bf-side-navigation :is(.bf-side-navigation-link, .bf-side-navigation-text)",
        providerBoundaries: [".bf-side-navigation-link", ".bf-side-navigation-text", ".bf-theme"],
        subscriber: ":where(.bf-side-navigation-status) span.bf-chip:not([role='button']):not(:has(.bf-chip-dismiss))",
        hostSubscriber: ":where(.bf-side-navigation-status) span.bf-chip:not([role='button'])"
      }
    },
    role: "spacing.inset.control.block",
    denseMember: "--bf-control-block-inset-dense",
    componentBinding: "--bf-chip-control-block-inset"
  }
} as const;

type ProviderDensityPolicy = {
  providerBoundaries: readonly string[];
};
type TableCellDensityPolicy = typeof componentDensityPolicy.tableCell;

export function boundedProviderSubscriberSelector(subscriber: string, policy: ProviderDensityPolicy): string {
  const boundaries = policy.providerBoundaries
    .map(boundary => `:scope ${boundary} ${subscriber}`)
    .join(", ");
  return `${subscriber}:not(.bf-theme):not(${boundaries})`;
}

export function tableCellDensityPolicySelectors(policy: TableCellDensityPolicy = componentDensityPolicy.tableCell): {
  boxedButtons: string;
  chips: string;
  fieldBoundaries: string;
  hosts: string;
  iconOnlyButtons: string;
  labeledIconButtons: string;
  singleLineEntries: string;
  textareas: string;
} {
  const bounded = (subscribers: readonly string[]): string => subscribers
    .map(subscriber => boundedProviderSubscriberSelector(subscriber, policy))
    .join(", ");
  const chips = bounded(policy.subscribers.chips);
  const boxedButtons = bounded(policy.subscribers.boxedButtons);
  const iconOnlyButtons = bounded(policy.subscribers.boxedButtons.map(button => `${button}:is(.is-icon:not(:has(.bf-button-label)))`));
  const labeledIconButtons = bounded(policy.subscribers.boxedButtons.map(button => `${button}:is(.is-icon:has(.bf-button-label))`));
  const singleLineEntries = bounded(policy.subscribers.singleLineEntries);
  const textareas = bounded(policy.subscribers.textareas);
  // Bound the leaf search as well as its owner: a nested cell or product root
  // cannot enroll an outer field boundary merely by containing its own input.
  const entryLeaves = [singleLineEntries, textareas].join(", ");
  const fieldBoundaries = boundedProviderSubscriberSelector(`.bf-field-boundary:has(:where(${entryLeaves}))`, policy);
  const members = [chips, boxedButtons, singleLineEntries, textareas].filter(Boolean).join(", ");

  return {
    boxedButtons,
    chips,
    fieldBoundaries,
    hosts: `:scope:has(${members})`,
    iconOnlyButtons,
    labeledIconButtons,
    singleLineEntries,
    textareas
  };
}

export function tableCellDensityScopedCss(densityScopes: string[], selector: string, declarations: string): string {
  const policy = componentDensityPolicy.tableCell;
  return providerScopedCss(densityScopes, policy.provider, policy.providerBoundaries, selector, declarations, { rootMayProvide: true });
}

// rootMayProvide adds an explicit :scope start, which also selects a product
// root that is itself the provider (brief 18: a cell carrying .bf-theme). A
// descendant product root stays a limit either way.
export function providerScopedCss(productScopes: string[], provider: string, boundaries: readonly string[], selector: string, declarations: string, options: { rootMayProvide?: boolean } = {}): string {
  const start = options.rootMayProvide ? `:where(${provider}), :where(:scope):where(${provider})` : `:where(${provider})`;
  return productScopes
    .map(scope => `@scope (${scope}) to (:where(.bf-theme)) {\n  @scope (${start}) to (:where(${boundaries.join(", ")})) {\n    ${selector} {\n${declarations.split("\n").map(line => `      ${line}`).join("\n")}\n    }\n  }\n}`)
    .join("\n\n");
}
