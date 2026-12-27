/**
 * Empresa en las pantallas de acceso. El valor vive siempre en el formulario de
 * la página: la recordada se muestra en `AuthFunnelCompanyPlate`, colgada del
 * tablero, y `AuthFunnelCompanyInput` la pide en el formulario.
 */
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Input } from "@shared/ui/input";
import { getRegisterFieldErrorProps } from "@shared/ui/form";
import { authFunnelCopy } from "./authFunnelCopy";
import { AuthFunnelSignField } from "./AuthFunnelSignField";
import { signTextWidth } from "./signTextFit";

const copy = authFunnelCopy.company;

/** A 390 px, lo que deja «Cambiar» para el identificador, y su tamaño ahí. */
const PLATE_VALUE_SPACE = 203;
const PLATE_VALUE_SIZE = 20;

export function AuthFunnelCompanyPlate({
  company,
  onChangeCompany,
}: {
  company: string;
  onChangeCompany: () => void;
}) {
  const width = signTextWidth(company, "hanken");
  return (
    <div
      className="auth-sign-plate"
      data-long={width * PLATE_VALUE_SIZE > PLATE_VALUE_SPACE || undefined}
      style={{ "--sign-plate-em": width.toFixed(2) } as CSSProperties}
    >
      <span className="auth-sign-plate-label">{copy.label}</span>
      <b className="auth-sign-plate-value">{company}</b>
      <button
        type="button"
        className="auth-sign-link"
        aria-label={copy.changeAria}
        onClick={onChangeCompany}
      >
        {copy.change}
      </button>
    </div>
  );
}

export function AuthFunnelCompanyInput({
  registration,
  errorMessage,
}: {
  registration: UseFormRegisterReturn;
  errorMessage?: string;
}) {
  return (
    <AuthFunnelSignField
      id="subdomain"
      label={copy.label}
      errorMessage={errorMessage}
      // Se conserva con error: es cuando más hace falta.
      help={
        <>
          {copy.hint}{" "}
          <Link to="/login/find-company" className="auth-sign-link">
            {copy.findCompany}
          </Link>
        </>
      }
    >
      <Input
        id="subdomain"
        type="text"
        placeholder={copy.placeholder}
        autoComplete="organization"
        autoCapitalize="none"
        spellCheck={false}
        className="auth-sign-input"
        data-testid="login-subdomain"
        {...registration}
        {...getRegisterFieldErrorProps("subdomain", errorMessage)}
      />
    </AuthFunnelSignField>
  );
}
