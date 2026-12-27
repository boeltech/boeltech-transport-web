/**
 * Pantalla de estado del acceso, sin campos: elige el letrero según lo que pasó.
 * - `neutral`: informa o pregunta, sin decir si algo salió bien o mal.
 * - `done`: terminó; con `company`, el identificador ocupa el tablero.
 * - `dead`: el enlace ya no sirve. Es la única con ámbar.
 * - `unavailable`: no se pudo revisar; el enlace puede seguir sirviendo.
 * - `loading`: el lector lo sabe desde el inicio; el letrero vacío aparece a los
 *   300 ms.
 */
import type { ReactNode } from "react";
import {
  AuthFunnelGantry,
  type AuthFunnelGantryScreen,
} from "./AuthFunnelGantry";
import { signDataStyle } from "./signNameStyle";

type ContentProps = {
  title: string;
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
  | { variant: "loading"; loadingLabel: string }
  | (ContentProps & { variant: "dead" | "unavailable" })
  | (ContentProps & {
      variant: "done";
      /** Identificador destacado, con su etiqueta. */
      company?: { label: string; value: string };
    })
  | (ContentProps & {
      variant: "neutral";
      screen: Extract<
        AuthFunnelGantryScreen,
        "check-email" | "open-session" | "activate"
      >;
      /** Dentro del tablero, bajo el título. */
      board: ReactNode;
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
        <AuthFunnelGantry screen="loading" />
      </>
    );
  }

  const { title, focusTitle, description, details, action, links } = props;
  const company = props.variant === "done" ? props.company : undefined;
  const email = props.variant === "neutral" ? props.email : undefined;

  const screen =
    props.variant === "neutral"
      ? props.screen
      : company
        ? "done-company"
        : props.variant;

  return (
    <AuthFunnelGantry
      // Otra pantalla es otro letrero: así entra desde el anterior.
      key={screen}
      screen={screen}
      title={title}
      focusTitle={focusTitle}
      style={
        company
          ? signDataStyle(company.value, "company")
          : email
            ? signDataStyle(email, "email")
            : undefined
      }
      board={
        company ? (
          <>
            <p className="auth-sign-company-label">{company.label}</p>
            <p className="auth-sign-company">{company.value}</p>
          </>
        ) : props.variant === "neutral" ? (
          <div className="auth-sign-phrase">{props.board}</div>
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
