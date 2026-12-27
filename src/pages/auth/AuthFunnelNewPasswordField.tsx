/** Contraseña que se crea o se repite, con su botón para verla. */
import { useState, type ReactNode } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Input } from "@shared/ui/input";
import { getRegisterFieldErrorProps } from "@shared/ui/form";
import { AuthFunnelSignField } from "./AuthFunnelSignField";
import { PasswordVisibilityToggle } from "./PasswordVisibilityToggle";
import { authFunnelCopy } from "./authFunnelCopy";

export function AuthFunnelNewPasswordField({
  id,
  label,
  placeholder,
  registration,
  errorMessage,
  requirements,
}: {
  id: string;
  label: string;
  placeholder: string;
  registration: UseFormRegisterReturn;
  errorMessage?: string;
  requirements?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <AuthFunnelSignField
      id={id}
      label={label}
      errorMessage={errorMessage}
      details={requirements}
    >
      <Input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete="new-password"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={placeholder}
        className="auth-sign-input"
        {...registration}
        {...getRegisterFieldErrorProps(id, errorMessage)}
      />
      <PasswordVisibilityToggle
        visible={visible}
        onToggle={() => setVisible((v) => !v)}
        showLabel={authFunnelCopy.showPassword}
        hideLabel={authFunnelCopy.hidePassword}
        className="auth-sign-eye"
      />
    </AuthFunnelSignField>
  );
}
