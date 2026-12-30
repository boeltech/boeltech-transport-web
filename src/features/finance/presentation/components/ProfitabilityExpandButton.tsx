import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@shared/ui/button";

/** Abre o cierra una fila de Margen. */
export function ProfitabilityExpandButton({
  expanded,
  label,
  onToggle,
}: {
  expanded: boolean;
  label: string;
  onToggle: () => void;
}) {
  const Icon = expanded ? ChevronUp : ChevronDown;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="h-11 w-11 text-muted-foreground lg:h-8 lg:w-8"
      aria-expanded={expanded}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <Icon aria-hidden />
    </Button>
  );
}
