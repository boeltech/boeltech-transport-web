/**
 * Dato fijo de la persona (correo de la invitación): se muestra como texto, no
 * como campo por llenar (LA4).
 */
import { Fragment } from "react";

export function AuthFunnelDataBox({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="auth-sign-data">
      <span className="auth-sign-data-label">{label}</span>
      <b className="auth-sign-data-value">
        {/* Un correo que no cabe se parte antes de la arroba. */}
        {value.split(/(?=@)/).map((part, index) => (
          <Fragment key={part}>
            {index > 0 ? <wbr /> : null}
            {part}
          </Fragment>
        ))}
      </b>
    </div>
  );
}
