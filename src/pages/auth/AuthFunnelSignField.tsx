/** Campo de una pantalla con letrero: etiqueta, control, error y ayuda. */
import type { ReactNode } from "react";
import { Label } from "@shared/ui/label";
import { FieldInlineError } from "@shared/ui/form";

export function AuthFunnelSignField({
  id,
  label,
  labelAction,
  errorMessage,
  help,
  details,
  children,
}: {
  id: string;
  label: string;
  /** A la derecha de la etiqueta. */
  labelAction?: ReactNode;
  errorMessage?: string;
  help?: ReactNode;
  /** Bajo el control cuando no es un párrafo: los requisitos. */
  details?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="auth-sign-label-row">
        <Label htmlFor={id}>{label}</Label>
        {labelAction}
      </div>
      <div className="auth-sign-control">{children}</div>
      <FieldInlineError
        fieldId={id}
        message={errorMessage}
        className="auth-sign-error"
      />
      {help ? <p className="auth-sign-help">{help}</p> : null}
      {details}
    </div>
  );
}
