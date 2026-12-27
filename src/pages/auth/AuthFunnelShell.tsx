/**
 * Shell visual del embudo auth: panel de marca (izq.) + área de formulario.
 * Láminas `Web-Acceso-*`: mismo panel en todas las pantallas; el registro
 * abierto lo reemplaza por su stepper vía brandSlot.
 * Celular: encabezado ink con «Volver al inicio»; soporte baja al pie.
 */

import type { ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";

import { BrandLockup } from "@shared/ui/brand";
import { useLightUnlessChosen } from "@shared/hooks/useLightUnlessChosen";
import { cn } from "@shared/lib/utils/cn";
import { authFunnelCopy as copy } from "./authFunnelCopy";
import { AuthFunnelProductPreview } from "./AuthFunnelProductPreview";
import {
  AuthFunnelShellProvider,
  useAuthFunnelShell,
} from "./AuthFunnelShellContext";
import { authFunnelPlainLink } from "./authFunnelStyles";
import "./authFunnel.css";

type AuthFunnelShellProps = {
  children?: ReactNode;
};

/**
 * Lockup sobre superficie ink (aside + encabezado de celular).
 * No usar `onBrand` aquí: es solo para `bg-primary`.
 */
function InkLockup() {
  return (
    <BrandLockup variant="onInk" markVariant="brand" markSize={28} decorative />
  );
}

function BrandPanel() {
  return (
    <>
      <div className="mt-9">
        <p className="auth-funnel-claim text-foreground">{copy.claimTitle}</p>
        <p className="auth-funnel-claim-body mt-3.5 text-base leading-6">
          {copy.claimBody}
        </p>
      </div>
      <AuthFunnelProductPreview />
    </>
  );
}

function AuthFunnelShellInner({ children }: AuthFunnelShellProps) {
  const location = useLocation();
  const { brandSlot } = useAuthFunnelShell();
  const isRegisterWizard =
    location.pathname.startsWith("/register") && Boolean(brandSlot);

  useLightUnlessChosen();

  return (
    <div className="auth-funnel-root bg-background flex min-h-screen flex-col lg:flex-row">
      <a
        href="#auth-form"
        className={cn(
          "auth-funnel-skip sr-only focus:not-sr-only",
          "focus:absolute focus:left-4 focus:top-4 focus:z-50",
          "focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium",
          "focus:text-foreground focus:shadow-md focus:outline-none focus:ring-2 focus:ring-ring",
        )}
      >
        {copy.skipLink}
      </a>

      <aside
        className={cn(
          "auth-funnel-brand hidden w-full flex-col overflow-hidden lg:flex",
          "lg:sticky lg:top-0 lg:h-screen lg:w-[min(460px,42vw)] lg:shrink-0",
        )}
      >
        <div className="auth-funnel-brand-atmosphere" aria-hidden />

        <div className="auth-funnel-brand-stagger relative z-10 flex flex-1 flex-col gap-7 p-10">
          <InkLockup />

          {isRegisterWizard ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4">
              <div className="min-h-0 flex-1 overflow-y-auto">{brandSlot}</div>
              <AuthFunnelProductPreview className="auth-funnel-trip-tall-only" />
            </div>
          ) : (
            <BrandPanel />
          )}
        </div>
      </aside>

      <section className="flex flex-1 flex-col lg:min-h-screen">
        {/* Visibilidad lg en authFunnel.css — no confiar solo en lg:hidden */}
        <div className="auth-funnel-mobile-header">
          <InkLockup />
          <Link
            to={copy.backHomeHref}
            className="inline-flex min-h-11 items-center text-sm font-medium"
          >
            {copy.backHome}
          </Link>
        </div>

        <div className="hidden items-center justify-between px-10 pt-7 lg:flex">
          <Link
            to={copy.backHomeHref}
            className={cn(
              authFunnelPlainLink,
              "inline-flex min-h-11 items-center text-sm",
            )}
          >
            {copy.backHome}
          </Link>
          <a
            href={copy.helpHref}
            className={cn(
              authFunnelPlainLink,
              "inline-flex min-h-11 items-center text-sm",
            )}
          >
            {copy.helpLink}
          </a>
        </div>

        <div className="flex flex-1 flex-col items-center px-5 pt-8 pb-5 sm:justify-center sm:px-10 sm:py-7">
          <div
            id="auth-form"
            key={location.pathname}
            tabIndex={-1}
            className={cn(
              "auth-funnel-panel-enter w-full scroll-mt-6 outline-none",
              isRegisterWizard ? "max-w-lg" : "max-w-[420px]",
            )}
          >
            {children ?? <Outlet />}
          </div>
        </div>

        <nav
          aria-label={copy.legal.ariaLabel}
          className="text-muted-foreground flex justify-center gap-5 px-5 pb-3 text-[13px] lg:pb-7"
        >
          <Link
            to={copy.legal.termsHref}
            className="hover:text-foreground inline-flex min-h-11 items-center"
          >
            {copy.legal.terms}
          </Link>
          <Link
            to={copy.legal.privacyHref}
            className="hover:text-foreground inline-flex min-h-11 items-center"
          >
            {copy.legal.privacy}
          </Link>
          <a
            href={copy.helpHref}
            className="hover:text-foreground inline-flex min-h-11 items-center lg:hidden"
          >
            {copy.helpLinkShort}
          </a>
        </nav>
      </section>
    </div>
  );
}

export function AuthFunnelShell({ children }: AuthFunnelShellProps) {
  return (
    <AuthFunnelShellProvider>
      <AuthFunnelShellInner>{children}</AuthFunnelShellInner>
    </AuthFunnelShellProvider>
  );
}

export default AuthFunnelShell;
