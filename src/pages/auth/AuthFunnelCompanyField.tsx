/**
 * Empresa en login y recuperar contraseña.
 * Recordada → dato con «Cambiar»; si no, campo. «Cambiar» vacía el valor y deja
 * el foco en el campo, con «No sé cuál es» debajo. El valor vive siempre en el formulario de la página.
 */
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { FieldInlineError, getRegisterFieldErrorProps } from "@shared/ui/form";
import { cn } from "@shared/lib/utils/cn";
import { authFunnelCopy } from "./authFunnelCopy";
import { AuthFunnelDataBox } from "./AuthFunnelDataBox";
import {
  authFunnelField,
  authFunnelFieldError,
  authFunnelInlineLink,
  authFunnelLink,
} from "./authFunnelStyles";

const copy = authFunnelCopy.company;

type AuthFunnelCompanyFieldProps = {
  /** Empresa recordada; `null` muestra el campo. */
  remembered: string | null;
  onChangeCompany: () => void;
  registration: UseFormRegisterReturn;
  errorMessage?: string;
};

export function AuthFunnelCompanyField({
  remembered,
  onChangeCompany,
  registration,
  errorMessage,
}: AuthFunnelCompanyFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const focusOnShow = useRef(false);

  useEffect(() => {
    if (remembered || !focusOnShow.current) return;
    focusOnShow.current = false;
    inputRef.current?.focus();
  }, [remembered]);

  if (remembered) {
    return (
      <AuthFunnelDataBox
        label={copy.label}
        value={remembered}
        action={
          <button
            type="button"
            className={cn(
              authFunnelLink,
              "focus-visible:ring-ring -my-3 inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-sm text-sm focus-visible:ring-2 focus-visible:outline-none",
            )}
            aria-label={copy.changeAria}
            onClick={() => {
              focusOnShow.current = true;
              onChangeCompany();
            }}
          >
            {copy.change}
          </button>
        }
      />
    );
  }

  const { ref: registerRef, ...field } = registration;

  return (
    <div className={authFunnelField}>
      <Label htmlFor="subdomain">{copy.label}</Label>
      <Input
        id="subdomain"
        type="text"
        placeholder={copy.placeholder}
        autoComplete="organization"
        autoCapitalize="none"
        spellCheck={false}
        data-testid="login-subdomain"
        // Encima del área para el dedo del enlace de la ayuda.
        className="relative z-[1]"
        {...field}
        ref={(node) => {
          registerRef(node);
          inputRef.current = node;
        }}
        {...getRegisterFieldErrorProps("subdomain", errorMessage)}
      />
      <FieldInlineError
        fieldId="subdomain"
        message={errorMessage}
        className={authFunnelFieldError}
      />
      {/* Se conserva con error: es cuando más hace falta. */}
      <p className="text-muted-foreground text-[13px]">
        {copy.hint}{" "}
        <Link to="/login/find-company" className={authFunnelInlineLink}>
          {copy.findCompany}
        </Link>
      </p>
    </div>
  );
}
