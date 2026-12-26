/**
 * Empresa en login y recuperar contraseña.
 * Recordada → dato con «Cambiar»; si no, campo. «Cambiar» vacía el valor y deja
 * el foco en el campo. El valor vive siempre en el formulario de la página.
 */
import { useEffect, useRef, type ReactNode } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { FieldInlineError, getRegisterFieldErrorProps } from "@shared/ui/form";
import { authFunnelCopy } from "./authFunnelCopy";
import { AuthFunnelDataBox } from "./AuthFunnelDataBox";

const copy = authFunnelCopy.company;

type AuthFunnelCompanyFieldProps = {
  /** Empresa recordada; `null` muestra el campo. */
  remembered: string | null;
  onChangeCompany: () => void;
  registration: UseFormRegisterReturn;
  errorMessage?: string;
  /** Se conserva con error: es cuando más hace falta. */
  hint?: ReactNode;
};

export function AuthFunnelCompanyField({
  remembered,
  onChangeCompany,
  registration,
  errorMessage,
  hint,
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
            className="text-primary focus-visible:ring-ring -my-3 inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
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
    <div className="space-y-1.5">
      <Label htmlFor="subdomain">{copy.label}</Label>
      <Input
        id="subdomain"
        type="text"
        placeholder={copy.placeholder}
        autoComplete="organization"
        autoCapitalize="none"
        spellCheck={false}
        data-testid="login-subdomain"
        {...field}
        ref={(node) => {
          registerRef(node);
          inputRef.current = node;
        }}
        {...getRegisterFieldErrorProps("subdomain", errorMessage)}
      />
      <FieldInlineError fieldId="subdomain" message={errorMessage} />
      {hint ? (
        <p className="text-muted-foreground text-[13px]">{hint}</p>
      ) : null}
    </div>
  );
}
