import type { ReactNode } from "react";
import { cn } from "@shared/lib/utils/cn";

const CONTROL_FOCUS =
  "outline-none focus-visible:z-10 focus-visible:shadow-[0_0_0_2px_var(--card),0_0_0_5px_var(--ring),0_0_0_7px_var(--card),0_0_0_8px_var(--foreground)]";

/** Botón sobre el mapa. */
export function MapControl({
  label,
  onClick,
  className,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "relative flex cursor-pointer items-center justify-center border border-muted-foreground bg-card text-foreground hover:bg-accent [&_svg]:size-4",
        CONTROL_FOCUS,
        className,
      )}
    >
      {children}
    </button>
  );
}
