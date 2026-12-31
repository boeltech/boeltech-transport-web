import type { ReactNode } from "react";

import { cn } from "@shared/lib/utils/cn";

/** Enlace de una hora. En celular, área de 44 px. */
export function StopTimeLink({
  label,
  children,
  onClick,
  className,
}: {
  /** Nombre completo: el texto visible se repite en cada parada. */
  label: string;
  children: ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center rounded-sm text-xs font-medium text-primary-700 underline underline-offset-2",
        "hover:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "sm:inline sm:min-h-0",
        className,
      )}
    >
      {children}
    </button>
  );
}
