import { cellProviderContextPolicy } from "./component-density-policy.js";

export function cellProviderContextCss(): string {
  const policy = cellProviderContextPolicy;
  // Only the unused private channel is layered. Existing component geometry
  // remains unlayered and keeps its current enrollment and cascade.
  // Explicit :scope also selects a product root that is itself a cell.
  return `@layer bf.cell-context-defaults, bf.cell-context-providers;

@layer bf.cell-context-defaults {
  :where(.bf-theme) {
    ${policy.currentMember}: var(${policy.defaultMember});
  }
}

@layer bf.cell-context-providers {
  @scope (:where(.bf-theme)) to (:where(.bf-theme)) {
    :where(${policy.providers.join(", ")}),
    :where(:scope):where(${policy.providers.join(", ")}) {
      ${policy.currentMember}: var(${policy.denseMember});
    }
  }
}
`;
}
