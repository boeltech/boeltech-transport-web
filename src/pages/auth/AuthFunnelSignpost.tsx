/**
 * Letrero con un poste, para pantallas con campos: el tablero lleva el título y
 * de él cuelga la placa; los campos van a su derecha y, en celular, debajo.
 * El orden del HTML es el de lectura: título, empresa, descripción, formulario
 * y apoyo.
 */
import type { ReactNode } from "react";
import { signMotionRef } from "./signMotion";
import { signNameStyle } from "./signNameStyle";

type AuthFunnelSignpostProps = {
  /** Medidas de la pantalla en `signage.css`. */
  screen:
    | "enter"
    | "enter-company"
    | "two-step"
    | "request"
    | "request-company"
    | "new-password"
    | "invite"
    | "closed";
  /** Título; con dos partes, una por renglón. */
  title: string | readonly [string, string];
  /** Final de `title` que va en grande y con su tamaño según lo que mida. */
  name?: string;
  plate?: ReactNode;
  /** Bajo el letrero; en celular, antes del formulario. */
  description?: string;
  /** Bajo el letrero; en celular, después del formulario. */
  support?: ReactNode;
  /** El formulario. */
  children: ReactNode;
};

function TitleText({
  title,
  name,
}: Pick<AuthFunnelSignpostProps, "title" | "name">) {
  if (typeof title !== "string") {
    return (
      <>
        <span>{title[0]}</span> <span>{title[1]}</span>
      </>
    );
  }
  if (!name) return <span>{title}</span>;
  return (
    <>
      <span className="auth-sign-title-lead">
        {title.slice(0, -name.length).trimEnd()}
      </span>{" "}
      <span className="auth-sign-title-name">{name}</span>
    </>
  );
}

export function AuthFunnelSignpost({
  screen,
  title,
  name,
  plate,
  description,
  support,
  children,
}: AuthFunnelSignpostProps) {
  return (
    <div
      ref={signMotionRef}
      className="auth-sign-road"
      data-screen={screen}
      style={name ? signNameStyle(name) : undefined}
    >
      <span className="auth-sign-post" aria-hidden />
      <div className="auth-sign-sign">
        <div className="auth-sign-board">
          <h1 className="auth-sign-title">
            <TitleText title={title} name={name} />
          </h1>
        </div>
        {plate}
      </div>
      {description ? (
        <p className="auth-sign-description auth-sign-text">{description}</p>
      ) : null}
      {children}
      {support ? (
        <p className="auth-sign-support auth-sign-text">{support}</p>
      ) : null}
    </div>
  );
}
