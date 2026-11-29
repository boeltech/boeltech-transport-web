import { useId, useState, type ReactNode } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { CircleHelp } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";
import { useOpsResolvedTheme } from "../OpsThemeProvider";
import { opsCopy } from "../opsCopy";
import { useOpsPortalContainer } from "./opsPortalContext";

export interface OpsHintProps {
  /** Término que se explica (p. ej. «Saldo vencido»). Arma el `aria-label`. */
  term: string;
  /** Definición: qué mide y, si aplica, cómo se calcula (glosario `opsCopy`). */
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  className?: string;
}

/**
 * Ayuda contextual (ops-ds 0.2 · POL-07). Tooltip al pasar el mouse o enfocar;
 * popover fijo al hacer clic o tap. Escape cierra. La definición también va en
 * `aria-describedby`, así el lector de pantalla la lee al enfocar el botón.
 */
export function OpsHint({ term, children, side = "top", className }: OpsHintProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const descriptionId = useId();
  const container = useOpsPortalContainer();
  const resolved = useOpsResolvedTheme();

  const close = () => {
    setOpen(false);
    setPinned(false);
  };

  return (
    <PopoverPrimitive.Root
      open={open}
      onOpenChange={(next) => (next ? setOpen(true) : close())}
    >
      <PopoverPrimitive.Trigger
        type="button"
        className={cn("ops-hint-trigger", className)}
        aria-label={opsCopy.glossary.hintAria(term)}
        aria-describedby={descriptionId}
        data-ops-hint-state={open ? (pinned ? "pinned" : "open") : "closed"}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse" && !pinned) setOpen(false);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (!pinned) setOpen(false);
        }}
        onClick={(event) => {
          // Clic/tap fija o suelta el popover; no usamos el toggle de Radix.
          event.preventDefault();
          if (pinned) {
            close();
          } else {
            setOpen(true);
            setPinned(true);
          }
        }}
      >
        <CircleHelp className="ops-hint-icon" strokeWidth={2} aria-hidden />
      </PopoverPrimitive.Trigger>
      <span id={descriptionId} hidden>
        {children}
      </span>
      <PopoverPrimitive.Portal container={container ?? undefined}>
        <PopoverPrimitive.Content
          side={side}
          sideOffset={6}
          collisionPadding={16}
          role="tooltip"
          data-testid="ops-hint-content"
          data-ops-theme={!container ? resolved : undefined}
          className={cn("ops-hint-content", !container && "platform-ops")}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <p className="ops-hint-term">{term}</p>
          <p className="ops-hint-body">{children}</p>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
