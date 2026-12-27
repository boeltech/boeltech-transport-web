/**
 * Aviso de error de una pantalla de acceso. Cada intento monta un aviso nuevo:
 * así el lector de pantalla lo anuncia aunque el texto se repita.
 */
import { Alert, AlertWithIcon } from "@shared/ui/alert";
import { cn } from "@shared/lib/utils/cn";

/** Un objeto por intento; el texto puede ser el mismo. */
export type AuthFunnelErrorState = { message: string; attempt: number } | null;

export function AuthFunnelError({
  error,
  title,
  plain = false,
  className,
}: {
  error: AuthFunnelErrorState;
  title?: string;
  /** Solo título y texto, sin ícono ni color de fondo: el aviso del letrero. */
  plain?: boolean;
  className?: string;
}) {
  if (!error) return null;
  if (plain) {
    return (
      <Alert key={error.attempt} className={className}>
        {title ? (
          <div>
            <b className="auth-sign-alert-title">{title}</b> {error.message}
          </div>
        ) : (
          error.message
        )}
      </Alert>
    );
  }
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
