/**
 * Registro cerrado: las cuentas nuevas se abren con ventas.
 * Lámina `Web-Acceso-Registro-Cerrado`.
 */
import { Link } from "react-router-dom";
import { Button } from "@shared/ui/button";
import type { SalesContactLinkState } from "@features/sales-contact";
import { AuthFunnelFormHeader } from "../AuthFunnelFormHeader";
import { authFunnelCopy } from "../authFunnelCopy";
import { registerFunnelCopy } from "./registerFunnelCopy";

const copy = registerFunnelCopy.closed;

const salesLinkState: SalesContactLinkState = {
  salesContactSource: "register_closed",
};

export function RegisterClosed() {
  return (
    <div className="w-full">
      <AuthFunnelFormHeader title={copy.title} description={copy.description} />

      <div className="auth-funnel-form">
        <ol className="grid gap-3.5">
          {copy.steps.map((step, index) => (
            <li key={step.title} className="flex gap-3.5">
              <span
                className="bg-muted flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                aria-hidden
              >
                {index + 1}
              </span>
              <div className="space-y-0.5">
                <p className="text-[15px] leading-5 font-semibold">
                  {step.title}
                </p>
                <p className="text-muted-foreground text-sm">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <Button asChild size="lg" className="auth-funnel-cta">
          <Link to={authFunnelCopy.salesHref} state={salesLinkState}>
            {copy.contact}
          </Link>
        </Button>

        <div className="bg-muted space-y-0.5 rounded-lg px-4 py-3.5">
          <h2 className="text-[15px] leading-5 font-semibold">
            {copy.existing.title}
          </h2>
          <p className="text-muted-foreground text-sm">{copy.existing.body}</p>
        </div>

        <p className="text-muted-foreground text-center text-sm">
          {registerFunnelCopy.loginPrompt}{" "}
          <Link
            to="/login"
            className="text-primary font-medium underline-offset-4 hover:underline"
          >
            {registerFunnelCopy.loginLink}
          </Link>
        </p>
      </div>
    </div>
  );
}
