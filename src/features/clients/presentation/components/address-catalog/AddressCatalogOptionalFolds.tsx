import { type ReactNode, useState } from "react";
import { ChevronDown } from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@shared/ui/collapsible";
import { cn } from "@shared/lib/utils/cn";

import { addressCatalogCopy } from "../../copy/addressCatalogCopy";

const copy = addressCatalogCopy.optional;

export interface AddressCatalogFoldItem {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly content: ReactNode;
  readonly defaultOpen?: boolean;
}

export interface AddressCatalogOptionalFoldsProps {
  readonly folds: readonly AddressCatalogFoldItem[];
  readonly className?: string;
  readonly groupLabel?: string;
}

function FoldRow({ fold }: { fold: AddressCatalogFoldItem }) {
  const [open, setOpen] = useState(fold.defaultOpen ?? false);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex w-full items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5 text-left text-sm transition-colors",
            "hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <span className="min-w-0 flex-1 space-y-0.5">
            <span className="block font-semibold text-foreground">
              {fold.title}
            </span>
            <span className="block text-xs text-muted-foreground">
              {fold.summary}
            </span>
          </span>
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              open ? "rotate-180" : null,
            )}
            aria-hidden
          />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 px-1 pt-2">
        {fold.content}
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Bloque «Opcional · se puede completar después» con 3 Collapsible cerrados.
 */
export function AddressCatalogOptionalFolds({
  folds,
  className,
  groupLabel = copy.groupLabel,
}: AddressCatalogOptionalFoldsProps) {
  if (folds.length === 0) return null;

  return (
    <div className={cn("space-y-2", className)}>
      <p className="text-xs font-semibold text-muted-foreground">{groupLabel}</p>
      <div className="space-y-2">
        {folds.map((fold) => (
          <FoldRow key={fold.id} fold={fold} />
        ))}
      </div>
    </div>
  );
}
