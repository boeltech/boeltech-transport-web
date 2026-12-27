/**
 * Aviso de error de una pantalla de acceso. Cada intento monta un aviso nuevo:
 * así el lector de pantalla lo anuncia aunque el texto se repita.
 */
import { AlertWithIcon } from "@shared/ui/alert";
import { cn } from "@shared/lib/utils/cn";

/** Un objeto por intento; el texto puede ser el mismo. */
export type AuthFunnelErrorState = { message: string; attempt: number } | null;

export function AuthFunnelError({
  error,
  title,
  className,
}: {
  error: AuthFunnelErrorState;
  title?: string;
  className?: string;
}) {
  if (!error) return null;
  return (
    <AlertWithIcon
      key={error.attempt}
      variant="destructive"
      title={title}
      className={cn("text-pretty", className)}
    >
      {error.message}
    </AlertWithIcon>
  );
}
