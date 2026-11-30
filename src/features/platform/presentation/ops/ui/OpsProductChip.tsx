import type { HTMLAttributes } from "react";
import { cn } from "@shared/lib/utils/cn";

export interface OpsProductChipProps extends HTMLAttributes<HTMLSpanElement> {
  name: string;
  monogram: string;
  /** Solo monograma (filas densas); el nombre queda en title/aria. */
  compact?: boolean;
}

/**
 * `ProductChip` (multi-product.md §5): monograma + nombre, neutro, tamaño pill
 * de metadata. MP4: los productos no tienen color en la consola.
 */
export function OpsProductChip({
  name,
  monogram,
  compact = false,
  className,
  ...props
}: OpsProductChipProps) {
  return (
    <span
      data-ops-product-chip=""
      data-testid="ops-product-chip"
      title={name}
      aria-label={compact ? name : undefined}
      className={cn(
        "ops-rounded inline-flex items-center gap-1 border ops-border px-1.5 py-0.5 ops-type-caption ops-text",
        className,
      )}
      {...props}
    >
      <span className="ops-font-mono ops-text-muted" aria-hidden={!compact ? true : undefined}>
        {monogram}
      </span>
      {compact ? null : <span className="truncate">{name}</span>}
    </span>
  );
}
