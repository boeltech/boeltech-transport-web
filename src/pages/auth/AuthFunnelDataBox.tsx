/**
 * Dato ya conocido en el acceso (empresa recordada, correo de la invitación):
 * se muestra como texto, no como campo por llenar (LA4).
 */
import type { ReactNode } from "react";

export function AuthFunnelDataBox({
  label,
  value,
  action,
}: {
  label: string;
  value: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-muted flex items-center justify-between gap-3 rounded-lg px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-muted-foreground text-[13px] leading-5">{label}</p>
        <p className="text-foreground text-base leading-6 font-semibold wrap-anywhere">
          {value}
        </p>
      </div>
      {action}
    </div>
  );
}
