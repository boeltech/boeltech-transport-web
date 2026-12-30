/**
 * FA11 — aviso de timbrado en Facturas / Por facturar (uno a la vez, el más grave).
 * Coherente con Datos para facturar + stamping-readiness (F0 D.3 / F5).
 */

import { Link } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { usePermissions } from "@shared/permissions";
import { ROLES } from "@shared/constants/roles";
import {
  useStampingReadiness,
  type StampingReadiness,
} from "@features/invoicing";
import {
  isStampsBagLow,
  resolveStampPlanBlock,
  stampsRemainingInBag,
} from "@features/invoicing/domain";
import { financeCopy } from "../copy";

const copy = financeCopy.invoices.readiness;

type AlertActionMode = "cta" | "askAdmin" | "textOnly";

type AlertModel = {
  variant: "destructive" | "warning" | "default";
  title: string;
  body: string;
  actionLabel: string;
  actionHref: string;
  actionMode: AlertActionMode;
};

type RoleCaps = {
  isAdmin: boolean;
  hasBillingRead: boolean;
  canUpdateSettings: boolean;
};

function resolveAlert(
  readiness: StampingReadiness,
  roles: RoleCaps,
): AlertModel | null {
  const { preparation, stamps, canStamp } = readiness;

  if (!canStamp || preparation.certificate === "expired") {
    const planBlock = resolveStampPlanBlock(readiness);
    if (planBlock) {
      const planCopy = planBlock.code
        ? copy.planBlocked[planBlock.code]
        : { title: copy.stampsBlockedTitle, body: copy.stampsBlockedBody };
      return {
        variant: "destructive",
        ...planCopy,
        actionLabel: copy.viewPlan,
        actionHref: "/settings/subscription",
        actionMode: roles.hasBillingRead ? "cta" : "askAdmin",
      };
    }

    if (preparation.certificate === "expired") {
      return {
        variant: "destructive",
        title: copy.certificateExpiredTitle,
        body: copy.certificateExpiredBody,
        actionLabel: copy.loadCertificate,
        actionHref: "/settings/billing",
        actionMode: roles.isAdmin ? "cta" : "askAdmin",
      };
    }

    if (preparation.certificate === "missing") {
      return {
        variant: "destructive",
        title: copy.certificateMissingTitle,
        body: copy.certificateMissingBody,
        actionLabel: copy.loadCertificate,
        actionHref: "/settings/billing",
        actionMode: roles.isAdmin ? "cta" : "askAdmin",
      };
    }

    if (
      preparation.identity === "pending" ||
      preparation.identity === "blocked"
    ) {
      return {
        variant: "destructive",
        title: copy.identityPendingTitle,
        body: copy.identityPendingBody,
        actionLabel: copy.goBillingSettings,
        actionHref: "/settings/general",
        actionMode: roles.canUpdateSettings ? "cta" : "askAdmin",
      };
    }

    if (preparation.numbering === "pending") {
      return {
        variant: "destructive",
        title: copy.numberingPendingTitle,
        body: copy.numberingPendingBody,
        actionLabel: copy.goBillingSettings,
        actionHref: "/settings/billing",
        actionMode: roles.canUpdateSettings ? "cta" : "askAdmin",
      };
    }

    if (
      preparation.finkokEmitter === "blocked" ||
      preparation.finkokEmitter === "pending"
    ) {
      return {
        variant: "destructive",
        title: copy.finkokBlockedTitle,
        body: copy.finkokBlockedBody,
        actionLabel: copy.goBillingSettings,
        actionHref: "/settings/billing",
        actionMode: roles.isAdmin ? "cta" : "askAdmin",
      };
    }

    if (preparation.pacPing === "fail") {
      return {
        variant: "destructive",
        title: copy.pacFailTitle,
        body: copy.pacFailBody,
        actionLabel: copy.goBillingSettings,
        actionHref: "/settings/billing",
        actionMode: roles.canUpdateSettings ? "cta" : "askAdmin",
      };
    }

    // Bloqueo genérico (block_reasons sin detalle mapeado).
    // stamps=null + !billing:read → «Pide a un administrador» (TEC D.3).
    return {
      variant: "destructive",
      title: copy.cannotStampTitle,
      body: copy.cannotStampBody,
      actionLabel: copy.goBillingSettings,
      actionHref: "/settings/billing",
      actionMode:
        stamps == null && !roles.hasBillingRead
          ? "askAdmin"
          : roles.canUpdateSettings || roles.isAdmin
            ? "cta"
            : "askAdmin",
    };
  }

  if (preparation.certificate === "expiring") {
    const days = preparation.certificateDaysRemaining ?? 0;
    return {
      variant: "warning",
      title: copy.certificateExpiringTitle(days),
      body: copy.certificateExpiringBody,
      actionLabel: copy.replaceCertificate,
      actionHref: "/settings/billing",
      // FA11: aviso → admin CTA; otros roles solo texto.
      actionMode: roles.isAdmin ? "cta" : "textOnly",
    };
  }

  // 5b: CSD sin vigencia conocida → aviso ámbar «Sin verificar» (no bloquea).
  if (preparation.certificate === "unverified") {
    return {
      variant: "warning",
      title: copy.certificateUnverifiedTitle,
      body: copy.certificateUnverifiedBody,
      actionLabel: copy.reviewCertificate,
      actionHref: "/settings/billing",
      actionMode: roles.isAdmin ? "cta" : "textOnly",
    };
  }

  // W18 (P1-N3): pocos timbres o bolsa agotada → aviso ámbar (avisa, no bloquea).
  if (stamps && isStampsBagLow(stamps)) {
    const remaining = stampsRemainingInBag(stamps);
    return {
      variant: "warning",
      title:
        remaining === 0
          ? copy.stampsExhaustedTitle(stamps.included)
          : copy.stampsRemaining(remaining, stamps.included),
      body: copy.stampsRemainingBody,
      actionLabel: copy.viewUsage,
      actionHref: "/settings/subscription",
      actionMode: roles.hasBillingRead ? "cta" : "textOnly",
    };
  }

  // W18: modo de prueba — la prioridad más baja del artboard (`-Estados`).
  if (readiness.testMode) {
    return {
      variant: "warning",
      title: copy.testModeTitle,
      body: copy.testModeBody,
      actionLabel: copy.goBillingSettings,
      actionHref: "/settings/billing",
      // El tenant no lo cambia (Datos para facturar: «Lo cambia Boeltech»).
      actionMode: "textOnly",
    };
  }

  // Sin billing:read → stamps=null: no inventamos conteo ni aviso vacío.
  return null;
}

export function StampingReadinessAlert({
  readiness,
  compact = false,
}: {
  /** R9 — si se pasa, no vuelve a consultar (detalle borrador). */
  readiness?: StampingReadiness | null;
  /** R9 — aviso debajo del Qué sigue. */
  compact?: boolean;
} = {}) {
  const { hasPermission, hasRole } = usePermissions();
  const roles: RoleCaps = {
    isAdmin: hasRole(ROLES.ADMIN),
    hasBillingRead: hasPermission("billing", "read"),
    canUpdateSettings: hasPermission("settings", "update"),
  };
  const query = useStampingReadiness({
    enabled: readiness == null,
  });
  const data = readiness ?? query.data;

  if (readiness == null && (query.isLoading || query.isError || !data)) {
    return null;
  }
  if (!data) return null;

  const model = resolveAlert(data, roles);
  if (!model) return null;

  return (
    <Alert
      variant={model.variant}
      // Q-7: separación respecto a la tarjeta/buckets de abajo.
      className={compact ? "mb-0 py-2" : "mb-4"}
    >
      <AlertTitle className={compact ? "text-sm" : undefined}>
        {model.title}
      </AlertTitle>
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className={compact ? "text-xs" : undefined}>{model.body}</span>
        {model.actionMode === "askAdmin" ? (
          <span className="text-sm text-muted-foreground">{copy.askAdmin}</span>
        ) : model.actionMode === "cta" ? (
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link to={model.actionHref}>{model.actionLabel}</Link>
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
