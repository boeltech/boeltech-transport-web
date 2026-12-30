/**
 * Letrero con dos postes, para pantallas sin campos: el tablero va de lado a
 * lado y debajo quedan el texto, la acción y los enlaces. En celular tiene un
 * poste, como los demás. Lo usan las pantallas a través de `AuthFunnelStatusBlock`.
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { signMotionRef } from "./signMotion";
import { signNameStyle, signTitleStyle } from "./signNameStyle";

export type AuthFunnelGantryScreen =
  | "check-email"
  | "open-session"
  | "activate"
  | "activate-used"
  | "verified"
  | "change-email"
  | "email-changed"
  | "email-taken"
  | "done"
  | "done-company"
  | "dead"
  | "unavailable"
  | "loading";

/** Teal: algo terminó. Lo demás va en blanco, sin color de estado. */
const TEAL_SCREENS: ReadonlySet<AuthFunnelGantryScreen> = new Set([
  "activate-used",
  "verified",
  "email-changed",
  "done",
  "done-company",
  "loading",
]);

/** Un dato ocupa el tablero y el título va encima. */
const DATA_SCREENS: ReadonlySet<AuthFunnelGantryScreen> = new Set([
  "done-company",
  "email-changed",
]);

export type AuthFunnelLoadingFor = Extract<
  AuthFunnelGantryScreen,
  "activate" | "verified"
>;

type AuthFunnelGantryProps = {
  /** Medidas de la pantalla en `signage.css`. */
  screen: AuthFunnelGantryScreen;
  /** Sin título solo durante la carga. Dos textos son dos renglones fijos. */
  title?: string | readonly [string, string];
  /** Nombre de empresa que termina el título, en grande. */
  name?: string;
  /** La pantalla reemplaza a otra que tenía el foco: pasa al título. */
  focusTitle?: boolean;
  /** Dentro del tablero, bajo el título. */
  board?: ReactNode;
  /** Advertencia colgada del tablero. */
  plate?: string;
  /**
   * Durante la carga, la pantalla que se espera: tablero blanco con sus
   * medidas, porque el teal diría «listo» antes de tiempo.
   */
  loadingFor?: AuthFunnelLoadingFor;
  /** Bajo el letrero. */
  children?: ReactNode;
  style?: CSSProperties;
};

export function AuthFunnelGantry({
  screen,
  title,
  name,
  focusTitle = false,
  board,
  plate,
  loadingFor,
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
      {name ? (
        <>
          <span className="auth-sign-title-lead">{title}</span>{" "}
          <span className="auth-sign-title-name">{name}</span>
        </>
      ) : typeof title === "string" ? (
        title
      ) : (
        <>
          <span>{title[0]}</span> <span>{title[1]}</span>
        </>
      )}
    </h1>
  ) : null;
  const titleOutside = DATA_SCREENS.has(screen);

  return (
    <div
      ref={signMotionRef}
      className="auth-sign-road auth-sign-gantry"
      data-screen={screen}
      data-loading-for={loadingFor}
      style={{
        ...(name
          ? signNameStyle(name, "gantry")
          : title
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
          data-tone={
            TEAL_SCREENS.has(screen) && !loadingFor ? undefined : "white"
          }
        >
          {screen === "dead" ? (
            <span className="auth-sign-strip" aria-hidden />
          ) : null}
          {titleOutside ? null : heading}
          {board}
        </div>
        {plate ? (
          <p className="auth-sign-plate auth-sign-plate-phrase">
            <b>{plate}</b>
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
