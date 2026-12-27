/**
 * Bloque de estado (éxito / error / carga) del embudo auth.
 * Homologa chrome entre Operate token (forgot, reset, verify, invite, activate).
 * `auth-sign-plain` lo centra en el marco del letrero; en el de panel no hace nada.
 * F1: el título de la vista de estado es h1 (un heading principal por vista).
 */
import type { ReactNode, Ref } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";

type AuthFunnelStatusVariant = "success" | "error" | "info" | "loading";

/** La misma en carga y en resultado: el ícono no cambia de lugar. */
const ICON_BOX =
  "mb-[18px] flex h-12 w-12 items-center justify-center rounded-full [&_svg]:size-6";

const ICON_WRAP: Record<AuthFunnelStatusVariant, string> = {
  success: "bg-success-soft text-success",
  error: "bg-destructive-soft text-destructive",
  /** Estado neutro (p. ej. registro cerrado) — sin semántica de éxito/error. */
  info: "bg-muted text-muted-foreground",
  loading: "bg-muted text-primary",
};

/** «!» de la lámina, sin aro: el círculo ya lo pone el bloque. */
function ErrorGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M12 7v6M12 16.6v.4" />
    </svg>
  );
}

type AuthFunnelStatusBlockProps = {
  variant: AuthFunnelStatusVariant;
  /** `error` trae el suyo. */
  icon?: ReactNode;
  title?: string;
  /** Para llevar el foco al título, sin anillo. */
  titleRef?: Ref<HTMLHeadingElement>;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
  loadingLabel?: string;
};

export function AuthFunnelStatusBlock({
  variant,
  icon,
  title,
  titleRef,
  description,
  children,
  className,
  loadingLabel,
}: AuthFunnelStatusBlockProps) {
  if (variant === "loading") {
    return (
      <div className="auth-sign-plain">
        <div
          className={cn("flex w-full flex-col items-start", className)}
          role="status"
          aria-busy="true"
        >
          <div className={cn(ICON_BOX, ICON_WRAP.loading)}>
            <Loader2 className="animate-spin" aria-hidden />
          </div>
          {loadingLabel ? (
            <p className="text-muted-foreground text-sm">{loadingLabel}</p>
          ) : null}
        </div>
      </div>
    );
  }

  const shownIcon = variant === "error" ? <ErrorGlyph /> : icon;

  return (
    <div className="auth-sign-plain">
      <div className={cn("flex w-full flex-col items-start", className)}>
        {shownIcon ? (
          <div className={cn(ICON_BOX, ICON_WRAP[variant])}>{shownIcon}</div>
        ) : null}
        {title ? (
          <h1
            ref={titleRef}
            tabIndex={titleRef ? -1 : undefined}
            className="mb-1.5 text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-balance outline-none"
          >
            {title}
          </h1>
        ) : null}
        {description ? (
          <div className="text-muted-foreground mb-6 text-base leading-6 text-pretty wrap-anywhere">
            {description}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}
