/**
 * Letrero con dos postes, para pantallas sin campos: el tablero va de lado a
 * lado y debajo quedan el texto, la acción y los enlaces. En celular tiene un
 * poste, como los demás. Lo usan las pantallas a través de `AuthFunnelStatusBlock`.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { signMotionRef } from "./signMotion";
import { signTitleStyle } from "./signNameStyle";

export type AuthFunnelGantryScreen =
  | "check-email"
  | "open-session"
  | "activate"
  | "done"
  | "done-company"
  | "dead"
  | "unavailable"
  | "loading";

/** Teal: algo terminó. Lo demás va en blanco, sin color de estado. */
const TEAL_SCREENS: ReadonlySet<AuthFunnelGantryScreen> = new Set([
  "done",
  "done-company",
  "loading",
]);

type AuthFunnelGantryProps = {
  /** Medidas de la pantalla en `signage.css`. */
  screen: AuthFunnelGantryScreen;
  /** Sin título solo durante la carga. */
  title?: string;
  /** La pantalla reemplaza a otra que tenía el foco: pasa al título. */
  focusTitle?: boolean;
  /** Dentro del tablero, bajo el título. */
  board?: ReactNode;
  /** Bajo el letrero. */
  children?: ReactNode;
  style?: CSSProperties;
};

export function AuthFunnelGantry({
  screen,
  title,
  focusTitle = false,
  board,
  children,
  style,
}: AuthFunnelGantryProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  const heading = title ? (
    <h1
      ref={titleRef}
      tabIndex={focusTitle ? -1 : undefined}
      className="auth-sign-title"
    >
      {title}
    </h1>
  ) : null;
  // El identificador ocupa el tablero y el título va encima.
  const titleOutside = screen === "done-company";

  return (
    <div
      ref={signMotionRef}
      className="auth-sign-road auth-sign-gantry"
      data-screen={screen}
      style={{
        ...(title
          ? signTitleStyle(title, screen === "check-email" ? 1 : 2)
          : undefined),
        ...style,
      }}
    >
      <span className="auth-sign-post" aria-hidden />
      <span className="auth-sign-post auth-sign-post-end" aria-hidden />
      {titleOutside ? heading : null}
      <div className="auth-sign-sign">
        <div
          className="auth-sign-board"
          data-tone={TEAL_SCREENS.has(screen) ? undefined : "white"}
        >
          {screen === "dead" ? (
            <span className="auth-sign-strip" aria-hidden />
          ) : null}
          {titleOutside ? null : heading}
          {board}
        </div>
      </div>
      {children}
    </div>
  );
}
