/**
 * Registro cerrado: las cuentas nuevas se abren con ventas.
 * Letrero con los dos pasos en placas; al lado, la acción.
 */
import { Link } from "react-router-dom";
import { Button } from "@shared/ui/button";
import type { SalesContactLinkState } from "@features/sales-contact";
import { AuthFunnelSignpost } from "../AuthFunnelSignpost";
import { authFunnelCopy } from "../authFunnelCopy";
import { registerFunnelCopy } from "./registerFunnelCopy";

const copy = registerFunnelCopy.closed;

const salesLinkState: SalesContactLinkState = {
  salesContactSource: "register_closed",
};

export function RegisterClosed() {
  return (
    <AuthFunnelSignpost screen="closed" title={copy.title}>
      <ol className="auth-sign-steps">
        {copy.steps.map((step) => (
          <li key={step.title} className="auth-sign-plate">
            <h2>{step.title}</h2>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>

      <div className="auth-sign-side">
        <p className="auth-sign-text">{copy.description}</p>
        <Button asChild className="auth-sign-button">
          <Link to={authFunnelCopy.salesHref} state={salesLinkState}>
            {copy.contact}
          </Link>
        </Button>
        <p className="auth-sign-note">
          {registerFunnelCopy.loginPrompt}{" "}
          <Link to="/login" className="auth-sign-link">
            {registerFunnelCopy.loginLink}
          </Link>
        </p>
        <div className="auth-sign-existing">
          <h2>{copy.existing.title}</h2>
          <p>{copy.existing.body}</p>
        </div>
      </div>
    </AuthFunnelSignpost>
  );
}
