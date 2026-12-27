/**
 * Letrero con un poste, para pantallas con campos: el tablero lleva el título y
 * de él cuelga la placa; los campos van a su derecha y, en celular, debajo.
 * El orden del HTML es el de lectura: título, empresa, formulario y apoyo.
 */
import type { ReactNode } from "react";

type AuthFunnelSignpostProps = {
  /** Medidas de la pantalla en `signage.css`. */
  screen: "enter" | "enter-company" | "two-step";
  /** Título por renglón. */
  title: readonly [string, string];
  plate?: ReactNode;
  /** Un texto bajo el letrero; en celular, después del formulario. */
  support?: string;
  /** El formulario. */
  children: ReactNode;
};

export function AuthFunnelSignpost({
  screen,
  title,
  plate,
  support,
  children,
}: AuthFunnelSignpostProps) {
  return (
    <div className="auth-sign-road" data-screen={screen}>
      <span className="auth-sign-post" aria-hidden />
      <div className="auth-sign-sign">
        <div className="auth-sign-board">
          <h1 className="auth-sign-title">
            <span>{title[0]}</span> <span>{title[1]}</span>
          </h1>
        </div>
        {plate}
      </div>
      {children}
      {support ? (
        <p className="auth-sign-support auth-sign-text">{support}</p>
      ) : null}
    </div>
  );
}
