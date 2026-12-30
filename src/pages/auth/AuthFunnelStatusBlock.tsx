/**
 * Pantalla de estado del acceso, sin campos: elige el letrero según lo que pasó.
 * - `neutral`: informa, pregunta o espera un clic, sin decir si algo salió bien
 *   o mal.
 * - `done`: terminó; con `company` o `newEmail`, ese dato ocupa el tablero.
 * - `dead`: el enlace ya no sirve. Es la única con ámbar.
 * - `unavailable`: no se pudo revisar; el enlace puede seguir sirviendo.
 * - `loading`: el lector lo sabe desde el inicio; el letrero vacío aparece a los
 *   300 ms.
 */
import { Fragment, type ReactNode } from "react";
import {
  AuthFunnelGantry,
  type AuthFunnelGantryScreen,
  type AuthFunnelLoadingFor,
} from "./AuthFunnelGantry";
import { signDataStyle } from "./signNameStyle";

/** Dato destacado, con su etiqueta. */
type BoardData = { label: string; value: string };

type ContentProps = {
  /** Dos textos son dos renglones fijos. */
  title: string | readonly [string, string];
  /** Al llegar por una acción de la persona: el foco pasa al título. */
  focusTitle?: boolean;
  /** Bajo el letrero. */
  description?: ReactNode;
  /** Bajo la descripción, si no es un párrafo. */
  details?: ReactNode;
  /** Botones: primero el sólido. */
  action?: ReactNode;
  /** Enlaces, después de la acción. */
  links?: ReactNode;
};

type AuthFunnelStatusBlockProps =
  | {
      variant: "loading";
      loadingLabel: string;
      loadingFor?: AuthFunnelLoadingFor;
    }
  | (ContentProps & { variant: "dead" | "unavailable" })
  | (ContentProps & {
      variant: "done";
      screen?: Extract<AuthFunnelGantryScreen, "activate-used" | "verified">;
      /** Identificador de la empresa. */
      company?: BoardData;
      /** El correo con el que se entra desde ahora. */
      newEmail?: BoardData;
    })
  | (ContentProps & {
      variant: "neutral";
      screen: Extract<
        AuthFunnelGantryScreen,
        | "check-email"
        | "open-session"
        | "activate"
        | "change-email"
        | "email-taken"
      >;
      /** Nombre de empresa que termina el título. */
      name?: string;
      /** Dentro del tablero, bajo el título. */
      board?: ReactNode;
      /** Advertencia colgada del tablero: se lee antes de confirmar. */
      plate?: string;
      /** Correo que `board` destaca con `auth-sign-email`. */
      email?: string;
    });

export function AuthFunnelStatusBlock(props: AuthFunnelStatusBlockProps) {
  if (props.variant === "loading") {
    return (
      <>
        <p role="status" aria-busy="true" className="sr-only">
          {props.loadingLabel}
        </p>
        <AuthFunnelGantry screen="loading" loadingFor={props.loadingFor} />
      </>
    );
  }

  const { title, focusTitle, description, details, action, links } = props;
  const neutral = props.variant === "neutral" ? props : undefined;
  const done = props.variant === "done" ? props : undefined;
  const data = done?.company ?? done?.newEmail;

  let screen: AuthFunnelGantryScreen;
  if (props.variant === "neutral") screen = props.screen;
  else if (done?.company) screen = "done-company";
  else if (done?.newEmail) screen = "email-changed";
  else screen = done?.screen ?? props.variant;

  return (
    <AuthFunnelGantry
      // Otra pantalla es otro letrero: así entra desde el anterior.
      key={screen}
      screen={screen}
      title={title}
      name={neutral?.name}
      focusTitle={focusTitle}
      plate={neutral?.plate}
      style={
        data
          ? signDataStyle(data.value, done?.company ? "company" : "new-email")
          : neutral?.email
            ? signDataStyle(neutral.email, "email")
            : undefined
      }
      board={
        data ? (
          <>
            <p className="auth-sign-company-label">{data.label}</p>
            <p className="auth-sign-company">
              {/* Un correo que no cabe se parte antes de la arroba. */}
              {data.value.split(/(?=@)/).map((part, index) => (
                <Fragment key={part}>
                  {index > 0 ? <wbr /> : null}
                  {part}
                </Fragment>
              ))}
            </p>
          </>
        ) : neutral?.board ? (
          <div className="auth-sign-phrase">{neutral.board}</div>
        ) : null
      }
    >
      <div className="auth-sign-below">
        {description || details ? (
          <div className="auth-sign-below-text auth-sign-text">
            {description ? <p>{description}</p> : null}
            {details}
          </div>
        ) : null}
        {action ? <div className="auth-sign-actions">{action}</div> : null}
        {links ? <div className="auth-sign-links">{links}</div> : null}
      </div>
    </AuthFunnelGantry>
  );
}
