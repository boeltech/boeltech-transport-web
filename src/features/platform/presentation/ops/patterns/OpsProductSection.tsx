import type { ReactNode } from "react";
import { opsProductCopy } from "../opsProductCopy";

export interface OpsProductSectionProps {
  code: string;
  name: string;
  monogram: string;
  children: ReactNode;
}

/**
 * `ProductSection` (rail, multi-product.md §3/§5): encabezado de sección por
 * producto + sus enlaces. Va después del nivel transversal.
 */
export function OpsProductSection({
  code,
  name,
  monogram,
  children,
}: OpsProductSectionProps) {
  const headingId = `ops-product-section-${code}`;
  return (
    <nav
      data-testid="ops-product-section"
      data-product={code}
      aria-labelledby={headingId}
      className="flex flex-col gap-0.5 border-t ops-border px-2 pb-2 pt-2"
    >
      <div
        id={headingId}
        className="flex items-center gap-1.5 px-2 pb-1 ops-type-caption ops-text-muted font-semibold"
      >
        <span className="sr-only">{opsProductCopy.nav.productSectionAria(name)}</span>
        <span aria-hidden className="flex items-center gap-1.5" data-testid="ops-product-chip">
          <span className="ops-font-mono ops-rounded border ops-border px-1">{monogram}</span>
          {name}
        </span>
      </div>
      {children}
    </nav>
  );
}
