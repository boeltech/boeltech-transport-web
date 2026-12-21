import { type ReactNode, useState } from "react";
import { ChevronDown } from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@shared/ui/collapsible";
import { cn } from "@shared/lib/utils/cn";

export interface OptionalFoldItem {
  readonly id: string;
  readonly title: string;
  readonly summary: ReactNode;
  readonly content: ReactNode;
  readonly defaultOpen?: boolean;
  readonly tag?: ReactNode;
  readonly invalid?: boolean;
}

export interface OptionalFoldsProps {
  readonly folds: readonly OptionalFoldItem[];
  readonly className?: string;
  readonly groupLabel?: string;
  /** `card`: el plegable abierto envuelve trigger + cuerpo (sheet de parada). */
  readonly variant?: "plain" | "card";
  readonly openId?: string | null;
  readonly onOpenChange?: (id: string | null) => void;
}

function FoldRow({
  fold,
  variant,
  open,
  onOpenChange,
}: {
  fold: OptionalFoldItem;
  variant: "plain" | "card";
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const trigger = (
    <CollapsibleTrigger asChild>
      <button
        type="button"
        data-fold-id={fold.id}
        className={cn(
          "flex w-full items-center gap-2.5 text-left text-sm transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          variant === "card"
            ? cn(
                "px-3 py-2.5 hover:bg-muted/40",
                open ? "rounded-t-lg" : "rounded-lg border border-border bg-card",
              )
            : cn(
                "rounded-lg border border-border bg-card px-3 py-2.5",
                "hover:bg-muted/40",
              ),
          fold.invalid && variant === "card" && !open
            ? "border-destructive"
            : null,
        )}
      >
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block font-semibold text-foreground">{fold.title}</span>
          <span className="block text-xs text-muted-foreground">{fold.summary}</span>
        </span>
        {fold.tag ? <span className="shrink-0">{fold.tag}</span> : null}
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open ? "rotate-180" : null,
          )}
          aria-hidden
        />
      </button>
    </CollapsibleTrigger>
  );

  if (variant === "card") {
    return (
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <div
          className={cn(
            open
              ? "rounded-lg border border-border bg-card"
              : null,
            fold.invalid && open ? "border-destructive" : null,
          )}
        >
          {trigger}
          <CollapsibleContent className="space-y-3 px-3 pb-3 pt-1">
            {fold.content}
          </CollapsibleContent>
        </div>
      </Collapsible>
    );
  }

  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      {trigger}
      <CollapsibleContent className="space-y-3 px-1 pt-2">
        {fold.content}
      </CollapsibleContent>
    </Collapsible>
  );
}

function UncontrolledFoldRow({
  fold,
  variant,
}: {
  fold: OptionalFoldItem;
  variant: "plain" | "card";
}) {
  const [open, setOpen] = useState(fold.defaultOpen ?? false);
  return (
    <FoldRow
      fold={fold}
      variant={variant}
      open={open}
      onOpenChange={setOpen}
    />
  );
}

/**
 * Bloque de plegables opcionales. Sin `openId`/`onOpenChange` cada fila
 * guarda su propio estado (catálogo de ubicaciones).
 */
export function OptionalFolds({
  folds,
  className,
  groupLabel,
  variant = "plain",
  openId,
  onOpenChange,
}: OptionalFoldsProps) {
  if (folds.length === 0) return null;

  const controlled = onOpenChange != null;

  return (
    <div className={cn("space-y-2", className)}>
      {groupLabel ? (
        <p className="text-xs font-semibold text-muted-foreground">{groupLabel}</p>
      ) : null}
      <div className="space-y-2">
        {folds.map((fold) =>
          controlled ? (
            <FoldRow
              key={fold.id}
              fold={fold}
              variant={variant}
              open={openId === fold.id}
              onOpenChange={(next) => onOpenChange(next ? fold.id : null)}
            />
          ) : (
            <UncontrolledFoldRow key={fold.id} fold={fold} variant={variant} />
          ),
        )}
      </div>
    </div>
  );
}
