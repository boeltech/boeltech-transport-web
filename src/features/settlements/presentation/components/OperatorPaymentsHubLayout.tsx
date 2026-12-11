import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Plus, ShieldCheck, Users } from "lucide-react";
import { HubPageShell } from "@shared/ui/page-shells";
import { usePermissions } from "@shared/permissions";
import { useIncomingFrom } from "@shared/utils/listQueueFrom";
import {
  COMPENSATION_CORRIDORS_PATH,
  COMPENSATION_TEMPLATES_PATH,
} from "@features/compensation/application";
import type {
  CompensationHubCreateAction,
  CompensationHubOutletContext,
} from "@features/compensation/presentation/hooks/useRegisterCompensationHubCreateAction";
import type { ApprovalConcept } from "@features/approval-policies/domain";
import { approvalPoliciesPath } from "@features/approval-policies/application";
import {
  SETTLEMENTS_ADVANCES_PATH,
  SETTLEMENTS_LIST_PATH,
  isOperatorPaymentsRegistryPath,
  resolveOperatorPaymentsHubTab,
  type OperatorPaymentsHubTab,
} from "../../application/settlementsRoutes";
import { useSettlementsReadiness } from "../../application/hooks/useSettlementsReadiness";
import { settlementsCopy } from "../copy/settlementsCopy";
import { isSettlementCreateHref } from "../utils/settlementWayfinding";

const copy = settlementsCopy.hub;
const readinessCopy = settlementsCopy.workbench.readiness;

/** Regla de autorización que gobierna cada pestaña; Tarifas no tiene. */
const APPROVAL_CONCEPT_BY_TAB: Partial<
  Record<OperatorPaymentsHubTab, ApprovalConcept>
> = {
  "por-pagar": "settlement",
  adelantos: "driver_advance",
};

/**
 * @deprecated F2 retira el Hub con tabs. No montar en `routes.tsx`.
 * Conservado solo para smokes legacy hasta que se actualicen.
 */
export function OperatorPaymentsHubLayout() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const fromState = { from: `${pathname}${search}` };
  const incomingFrom = useIncomingFrom();
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("settlements", "create");
  const canReadApprovalPolicies = hasPermission("approval_policies", "read");
  const [createAction, setCreateAction] =
    useState<CompensationHubCreateAction | null>(null);

  const {
    items: readinessItems,
    isLoading: readinessLoading,
  } = useSettlementsReadiness();

  const handleSetCreateAction = useCallback<
    CompensationHubOutletContext["setCreateAction"]
  >((action) => {
    setCreateAction(action);
  }, []);

  const outletContext = useMemo<CompensationHubOutletContext>(
    () => ({ setCreateAction: handleSetCreateAction }),
    [handleSetCreateAction],
  );

  const activeTab = resolveOperatorPaymentsHubTab(pathname);
  const onRegistry = isOperatorPaymentsRegistryPath(pathname);
  const approvalConcept = APPROVAL_CONCEPT_BY_TAB[activeTab];
  // F5 R1: Hub legacy no soporta disabled+motivo → ocultar (Workbench sí lo muestra).
  // TB3-P3-3: hub legacy ya no enlaza `/cuts/new`; manda al workbench.
  const porPagarCreate =
    activeTab === "por-pagar" && !onRegistry && canCreate
      ? {
          id: "create-cut",
          label: copy.createCut,
          onClick: () => navigate(SETTLEMENTS_LIST_PATH, { state: fromState }),
          icon: <Plus className="mr-2 h-4 w-4" />,
          dataHelpAnchor: "stl-liquidar-periodo",
        }
      : null;

  const registeredCreate = createAction
    ? {
        id: "create",
        label: createAction.label,
        onClick: createAction.onClick,
        icon: <Plus className="mr-2 h-4 w-4" />,
      }
    : null;

  // Historial → por pagar. Alta → Tarifas/empleado: relatedConfig vuelve al mismo create.
  const relatedConfig = onRegistry
    ? {
        label: copy.registryRelated.label,
        href: SETTLEMENTS_LIST_PATH,
        description: copy.registryRelated.description,
      }
    : incomingFrom && isSettlementCreateHref(incomingFrom)
      ? {
          label: copy.createRelated.label,
          href: incomingFrom,
          description: copy.createRelated.description,
        }
      : undefined;

  const secondaryActions = useMemo(() => {
    const queueState = { from: `${pathname}${search}` };
    const actions: Array<{
      id: string;
      label: string;
      onClick: () => void;
      variant: "outline";
      icon: ReactNode;
    }> = [];
    if (activeTab === "por-pagar" && !onRegistry) {
      actions.push({
        id: "employees-salary",
        label: copy.employeesSalaryAction,
        onClick: () => navigate("/employees", { state: queueState }),
        variant: "outline",
        icon: <Users className="mr-2 h-4 w-4" />,
      });
    }
    if (canReadApprovalPolicies && approvalConcept) {
      actions.push({
        id: "approval-policies",
        label: copy.approvalPoliciesAction,
        onClick: () =>
          navigate(approvalPoliciesPath(approvalConcept), {
            state: queueState,
          }),
        variant: "outline",
        icon: <ShieldCheck className="mr-2 h-4 w-4" />,
      });
    }
    return actions.length > 0 ? actions : undefined;
  }, [
    activeTab,
    approvalConcept,
    canReadApprovalPolicies,
    navigate,
    onRegistry,
    pathname,
    search,
  ]);

  return (
    <HubPageShell
      title={copy.title}
      description={copy.description}
      readiness={
        !readinessLoading && activeTab === "por-pagar" && !onRegistry
          ? readinessItems
          : undefined
      }
      readinessAriaLabel={readinessCopy.chipsAriaLabel}
      relatedConfig={relatedConfig}
      primaryActions={
        porPagarCreate
          ? [porPagarCreate]
          : registeredCreate
            ? [registeredCreate]
            : undefined
      }
      secondaryActions={secondaryActions}
      nav={[
        {
          id: "por-pagar",
          label: copy.tabs.porPagar,
          href: SETTLEMENTS_LIST_PATH,
        },
        {
          id: "adelantos",
          label: copy.tabs.adelantos,
          href: SETTLEMENTS_ADVANCES_PATH,
        },
        {
          id: "como-te-pago",
          label: copy.tabs.comoTePago,
          href: COMPENSATION_TEMPLATES_PATH,
        },
        {
          id: "tabla-de-rutas",
          label: copy.tabs.tablaRutas,
          href: COMPENSATION_CORRIDORS_PATH,
        },
      ]}
      activeNavId={activeTab}
      navAriaLabel={copy.navAriaLabel}
    >
      <Outlet context={outletContext} />
    </HubPageShell>
  );
}
