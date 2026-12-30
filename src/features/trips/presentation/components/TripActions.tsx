/**
 * TripActions
 * Clean Architecture - Presentation Layer (Components)
 *
 * Menú de acciones para un viaje individual.
 * Soporta dos modos de uso:
 *
 * 1. Con objeto trip (para TripTable):
 *    <TripActions trip={trip} onView={...} onCancel={...} />
 *
 * 2. Con props individuales (para TripDetailPage):
 *    <TripActions tripId={id} tripCode={code} status={status} variant="detailMenu" />
 *
 * Ubicación: src/features/trips/presentation/components/TripActions.tsx
 */

import { useEffect, useState } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { Button } from "@shared/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@shared/ui/dialog";
import { Label } from "@shared/ui/label";
import { Textarea } from "@shared/ui/text-area";
import { AlertWithIcon } from "@shared/ui/alert";
import { SectionHeadingWithHint } from "@shared/ui/hint-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { cn } from "@shared/lib/utils/cn";
import { usePermissions } from "@shared/permissions";
import { useToast } from "@shared/hooks";
import {
  useCancelTrip,
  useDeleteTrip,
} from "../../application";
import {
  TripStatus,
  type CfdiEmissionIntent,
  type TripListItem,
  type Trip,
  type TripStatusType,
} from "../../domain";
import { tripsListCopy } from "../copy/listCopy";
import { tripDetailCopy, cloneTripCopy } from "../copy";
import { showTripDetailErrorToast } from "../helpers/toastTripDetailError";
import { CloneTripSheet } from "./CloneTripSheet";
import { utcIsoToLocalInput } from "@shared/utils/dateUtils";
import {
  MoreHorizontal,
  Eye,
  Trash2,
  XCircle,
  Loader2,
  ChevronDown,
  Copy,
  Users,
} from "lucide-react";

/** Ítem terciario fiscal en «Más» (D-HF2/D-HF3 — reparto ADR-0081). */
export type TripDetailRevenueSplitMenuItem = {
  label: string;
  disabled?: boolean;
  disabledTitle?: string;
  onSelect: () => void;
};

function cloneTripDefaultLocals(source: {
  scheduledDeparture?: Date | null;
  scheduledArrival?: Date | null;
}): { defaultDepartureLocal: string; defaultArrivalLocal: string } {
  const toLocal = (value?: Date | null) =>
    value ? utcIsoToLocalInput(value.toISOString()) : "";
  return {
    defaultDepartureLocal: toLocal(source.scheduledDeparture),
    defaultArrivalLocal: toLocal(source.scheduledArrival),
  };
}

// ============================================================================
// TYPES
// ============================================================================

/**
 * Props cuando se pasa el objeto trip completo (usado en TripTable)
 */
interface TripObjectProps {
  trip: TripListItem | Trip;
  tripId?: never;
  tripCode?: never;
  status?: never;
}

/**
 * Props cuando se pasan valores individuales (usado en TripDetailPage)
 */
interface TripIndividualProps {
  trip?: never;
  tripId: string;
  tripCode: string;
  status: TripStatusType;
}

/**
 * Props comunes
 */
interface CommonProps {
  /** Variante de visualización: dropdown (tabla), buttons (legacy), detailMenu (detalle con disparador «Más»). */
  variant?: "dropdown" | "buttons" | "detailMenu";
  /** PD3: aviso en Cancelar si hay llegada y no hay carga entregada. */
  hasRealArrival?: boolean;
  hasDeliveredCargo?: boolean;
  /**
   * Elegibilidad de viaje en falso. Default true (Con factura / callers legacy).
   * Si false o intent Sin factura → no mostrar «Ir a Seguimiento».
   */
  canDeclareFalseTrip?: boolean;
  /** ADR-0096 — para copy alternativo del dialog Cancelar. */
  cfdiEmissionIntent?: CfdiEmissionIntent | null;
  /** Puede regularizar Sin→Con (`canRegularizeSinCfdiTrip` + permiso). */
  canRegularizeSinCfdi?: boolean;
  /** Abre dialog Pasar a Con factura (opción a). */
  onRegularizeSinCfdi?: () => void;
  /** Precarga del sheet Clonar cuando no hay objeto `trip` (detalle). */
  scheduledDeparture?: Date;
  scheduledArrival?: Date | null;
  /** Unidad y operador para el sheet Clonar cuando no hay objeto `trip` (detalle). */
  vehicleId?: string;
  driverId?: string;
  /** Callback para ver detalles (solo en modo dropdown desde tabla) */
  onView?: (id: string) => void;
  /** Callback para eliminar (solo en modo dropdown desde tabla) */
  onDelete?: (id: string) => void;
  /** Callback para programar (solo en modo dropdown desde tabla) */
  onSchedule?: (id: string) => void;
  /** Callback para cancelar (solo en modo dropdown desde tabla) */
  onCancel?: (id: string) => void;
  /** Callback después de una acción exitosa; recibe el viaje actualizado cuando aplique. */
  onActionComplete?: (trip?: Trip) => void;
  /** Clase del trigger ⋯ (p. ej. entityListCardMenuTriggerClassName en cards). */
  menuTriggerClassName?: string;
  /** aria-label / sr-only del trigger ⋯. */
  menuAriaLabel?: string;
  /**
   * F3b: cuando el nonce cambia, abre el dialog Cancelar viaje
   * (mismo confirm del shell desde Qué sigue).
   */
  openCancelSignal?: number;
  /**
   * D5 / D-HF2: overflow fiscal (Repartir flete…) en «Más», no hermano de Facturar.
   */
  revenueSplitMenuItem?: TripDetailRevenueSplitMenuItem | null;
}

type TripActionsProps = CommonProps & (TripObjectProps | TripIndividualProps);

// ============================================================================
// CONSTANTS
// ============================================================================

const VALID_TRANSITIONS: Record<TripStatusType, string[]> = {
  [TripStatus.DRAFT]: ["schedule", "cancel", "delete"],
  [TripStatus.SCHEDULED]: ["cancel"],
  [TripStatus.IN_PROGRESS]: ["cancel"],
  [TripStatus.COMPLETED]: [],
  [TripStatus.CANCELLED]: [],
};

// ============================================================================
// COMPONENT
// ============================================================================

export function TripActions(props: TripActionsProps) {
  const {
    variant = "dropdown",
    onView,
    onDelete,
    onCancel,
    onActionComplete,
    hasRealArrival = false,
    hasDeliveredCargo = false,
    canDeclareFalseTrip = true,
    cfdiEmissionIntent = null,
    canRegularizeSinCfdi = false,
    onRegularizeSinCfdi,
    scheduledDeparture,
    scheduledArrival,
    vehicleId,
    driverId,
    openCancelSignal = 0,
    menuTriggerClassName,
    menuAriaLabel = "Abrir menú de acciones",
    revenueSplitMenuItem = null,
  } = props;

  // Extraer valores del trip o de props individuales
  const id = props.trip?.id ?? props.tripId!;
  const code = props.trip?.tripCode ?? props.tripCode!;
  const currentStatus = props.trip?.status ?? props.status!;
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { hasPermission } = usePermissions();

  // ---------------------------------------------------------------------------
  // DIALOG STATES (variant "buttons" y "detailMenu")
  // ---------------------------------------------------------------------------

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    action: "delete" | null;
    title: string;
    description: string;
  }>({
    open: false,
    action: null,
    title: "",
    description: "",
  });

  const [cancelDialog, setCancelDialog] = useState<{
    open: boolean;
    reason: string;
  }>({
    open: false,
    reason: "",
  });

  const [cloneSheetOpen, setCloneSheetOpen] = useState(false);

  // ---------------------------------------------------------------------------
  // MUTATIONS (variant "buttons" y "detailMenu")
  // ---------------------------------------------------------------------------

  const cancelMutation = useCancelTrip({
    onSuccess: (trip) => {
      toast({
        title: "Viaje cancelado",
        description: code,
        variant: "success",
      });
      onActionComplete?.(trip);
    },
    onError: (error) => {
      showTripDetailErrorToast(toast, error, "Error al cancelar");
    },
  });

  const deleteMutation = useDeleteTrip({
    onSuccess: () => {
      toast({ title: "Viaje eliminado", variant: "success" });
      // N02: preservar filtro de vista del listado (`?status=…`) si venimos de allí.
      const from =
        typeof (location.state as { from?: unknown } | null)?.from === "string"
          ? (location.state as { from: string }).from
          : undefined;
      const listHref =
        from && (from === "/trips" || from.startsWith("/trips?"))
          ? from
          : "/trips";
      navigate(listHref);
    },
    onError: (error) => {
      showTripDetailErrorToast(toast, error, "Error al eliminar");
    },
  });

  const isLoading =
    cancelMutation.isPending ||
    deleteMutation.isPending;

  // ---------------------------------------------------------------------------
  // PERMISSIONS & AVAILABLE ACTIONS
  // ---------------------------------------------------------------------------

  const canUpdate = hasPermission("trips", "update");
  const canDelete = hasPermission("trips", "delete");
  const canCreate = hasPermission("trips", "create");

  const validTransitions = VALID_TRANSITIONS[currentStatus] || [];

  const canCancelTrip = validTransitions.includes("cancel") && canUpdate;

  /** W1: al cambiar de viaje, no arrastrar dialogs/sheets del anterior. */
  useEffect(() => {
    setCancelDialog({ open: false, reason: "" });
    setConfirmDialog({
      open: false,
      action: null,
      title: "",
      description: "",
    });
    setCloneSheetOpen(false);
  }, [id]);

  /**
   * W1: solo un bump del nonce abre Cancelar (y solo si cancelable).
   * No listar `canCancelTrip` como dep: si el viaje pasa a cancelable con
   * nonce stale (p. ej. clon draft), no debe reabrir el dialog.
   */
  useEffect(() => {
    if (!openCancelSignal) return;
    if (!canCancelTrip) return;
    setCancelDialog({ open: true, reason: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- signal-driven open
  }, [openCancelSignal]);
  const intentFromTrip =
    props.trip && "cfdiEmissionIntent" in props.trip
      ? props.trip.cfdiEmissionIntent
      : null;
  const resolvedIntent = cfdiEmissionIntent ?? intentFromTrip ?? null;
  const isSinCfdi = resolvedIntent === "sin_cfdi_efectivo";
  const patioCancelHintEligible =
    canCancelTrip &&
    currentStatus === TripStatus.IN_PROGRESS &&
    hasRealArrival &&
    !hasDeliveredCargo;
  /** Con factura + elegible a falso: aviso ámbar → Seguimiento. */
  const showFalseTripCancelHint =
    patioCancelHintEligible && canDeclareFalseTrip && !isSinCfdi;
  /**
   * Sin factura: no hay falso en Seguimiento. Copy de pérdida + CTA regularizar.
   */
  const showSinCfdiCancelHint = patioCancelHintEligible && isSinCfdi;
  const canDeleteTrip = validTransitions.includes("delete") && canDelete;
  const canCloneTrip = canCreate;

  const cloneDefaults = props.trip
    ? cloneTripDefaultLocals(props.trip)
    : cloneTripDefaultLocals({
        scheduledDeparture,
        scheduledArrival,
      });

  const openCloneSheet = () => {
    setTimeout(() => setCloneSheetOpen(true), 0);
  };

  // ---------------------------------------------------------------------------
  // HANDLERS
  // ---------------------------------------------------------------------------

  const handleConfirm = () => {
    if (confirmDialog.action === "delete") {
      deleteMutation.mutate(id);
    }
    setConfirmDialog({ ...confirmDialog, open: false });
  };

  const handleCancelConfirm = () => {
    cancelMutation.mutate({
      id,
      reason: cancelDialog.reason || undefined,
    });
    setCancelDialog({ open: false, reason: "" });
  };

  const hasNoActions = !canCancelTrip && !canDeleteTrip && !canCloneTrip;

  const cloneTripSheet = canCloneTrip ? (
    <CloneTripSheet
      tripId={id}
      tripCode={code}
      open={cloneSheetOpen}
      onOpenChange={setCloneSheetOpen}
      vehicleId={props.trip?.vehicle?.id ?? vehicleId}
      driverId={props.trip?.driver?.id ?? driverId}
      defaultDepartureLocal={cloneDefaults.defaultDepartureLocal}
      defaultArrivalLocal={cloneDefaults.defaultArrivalLocal}
    />
  ) : null;

  const tripActionDialogs = (
    <>
      <AlertDialog
        open={confirmDialog.open}
        onOpenChange={(open) => setConfirmDialog({ ...confirmDialog, open })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              <SectionHeadingWithHint
                noTitleWrap
                title={<span>{confirmDialog.title}</span>}
                hintLabel={confirmDialog.title}
                hint={confirmDialog.description}
              />
            </AlertDialogTitle>
            <AlertDialogDescription className="sr-only">
              {confirmDialog.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirm}
              className={
                confirmDialog.action === "delete"
                  ? "bg-destructive hover:bg-destructive/90"
                  : ""
              }
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={cancelDialog.open}
        onOpenChange={(open) => setCancelDialog({ ...cancelDialog, open })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <SectionHeadingWithHint
                title="Cancelar viaje"
                titleClassName="text-lg font-semibold leading-none tracking-tight"
                hintLabel="Cancelar viaje"
                hint={<>El viaje {code} será cancelado. Esta acción no se puede deshacer.</>}
              />
            </DialogTitle>
            <DialogDescription className="sr-only">
              Cancelación permanente del viaje.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {showFalseTripCancelHint ? (
              <AlertWithIcon
                variant="warning"
                title={tripsListCopy.dialog.falseTripInsteadTitle}
              >
                <p>{tripsListCopy.dialog.falseTripInsteadBody}</p>
                <Link
                  to={`/trips/${id}?tab=tracking`}
                  className="mt-2 inline-flex text-sm font-medium text-primary hover:underline"
                  onClick={() => setCancelDialog({ open: false, reason: "" })}
                >
                  {tripsListCopy.dialog.falseTripInsteadCta}
                </Link>
              </AlertWithIcon>
            ) : null}
            {showSinCfdiCancelHint ? (
              <AlertWithIcon
                variant="warning"
                title={tripsListCopy.dialog.sinCfdiCancelLossTitle}
              >
                <p>
                  {canRegularizeSinCfdi
                    ? tripsListCopy.dialog.sinCfdiCancelLossBody
                    : tripsListCopy.dialog.sinCfdiCancelLossBodyNoRegularize}
                </p>
                {canRegularizeSinCfdi && onRegularizeSinCfdi ? (
                  <button
                    type="button"
                    className="mt-2 inline-flex text-sm font-medium text-primary hover:underline"
                    onClick={() => {
                      setCancelDialog({ open: false, reason: "" });
                      onRegularizeSinCfdi();
                    }}
                  >
                    {tripsListCopy.dialog.sinCfdiCancelRegularizeCta}
                  </button>
                ) : canRegularizeSinCfdi ? (
                  <Link
                    to={`/trips/${id}?tab=billing&intent=regularize`}
                    className="mt-2 inline-flex text-sm font-medium text-primary hover:underline"
                    onClick={() => setCancelDialog({ open: false, reason: "" })}
                  >
                    {tripsListCopy.dialog.sinCfdiCancelRegularizeCta}
                  </Link>
                ) : null}
              </AlertWithIcon>
            ) : null}
            <div>
            <Label htmlFor="cancel-reason">
              Motivo de cancelación (opcional)
            </Label>
            <Textarea
              id="cancel-reason"
              placeholder="Ingrese el motivo de la cancelación..."
              value={cancelDialog.reason}
              onChange={(e) =>
                setCancelDialog({ ...cancelDialog, reason: e.target.value })
              }
              className="mt-2"
            />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCancelDialog({ open: false, reason: "" })}
            >
              Volver
            </Button>
            <Button
              variant="destructive"
              onClick={handleCancelConfirm}
              disabled={cancelMutation.isPending}
            >
              {cancelMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              <XCircle className="mr-2 h-4 w-4" />
              Cancelar viaje
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  // ---------------------------------------------------------------------------
  // RENDER: DROPDOWN MODE (para TripTable)
  // ---------------------------------------------------------------------------

  if (variant === "dropdown") {
    const hasMutationMenuItems =
      canCloneTrip ||
      (canCancelTrip && Boolean(onCancel)) ||
      (canDeleteTrip && Boolean(onDelete));

    // Read-only (p. ej. portal client): la fila ya navega al detalle; sin ⋯ vacío.
    if (!hasMutationMenuItems) {
      return null;
    }

    const hasStateActions = Boolean(canCancelTrip && onCancel);

    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn("h-8 w-8", menuTriggerClassName)}
            >
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">{menuAriaLabel}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {onView && (
              <DropdownMenuItem onClick={() => onView(id)}>
                <Eye className="mr-2 h-4 w-4" />
                Ver detalles
              </DropdownMenuItem>
            )}

            {canCloneTrip ? (
              <>
                {onView ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem
                  onSelect={() => {
                    openCloneSheet();
                  }}
                >
                  <Copy className="mr-2 h-4 w-4" />
                  {cloneTripCopy.action.label}
                </DropdownMenuItem>
              </>
            ) : null}

            {hasStateActions && (
              <>
                {onView || canCloneTrip ? <DropdownMenuSeparator /> : null}

                {canCancelTrip && onCancel && (
                  <DropdownMenuItem
                    onClick={() => onCancel(id)}
                    className="text-warning focus:text-warning"
                  >
                    <XCircle className="mr-2 h-4 w-4" />
                    Cancelar
                  </DropdownMenuItem>
                )}
              </>
            )}

            {canDeleteTrip && onDelete && (
              <>
                {onView || canCloneTrip || hasStateActions ? (
                  <DropdownMenuSeparator />
                ) : null}
                <DropdownMenuItem
                  onClick={() => onDelete(id)}
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Eliminar
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        {cloneTripSheet}
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER: DETAIL HEADER MENU (Facturación + Más en detalle de viaje)
  // ---------------------------------------------------------------------------

  if (variant === "detailMenu") {
    const hasRevenueSplitItem = Boolean(revenueSplitMenuItem);
    const hasMenuContent =
      canCancelTrip || canDeleteTrip || canCloneTrip || hasRevenueSplitItem;
    if (!hasMenuContent) {
      return null;
    }

    const showOpsSeparator =
      hasRevenueSplitItem && (canCloneTrip || canCancelTrip || canDeleteTrip);

    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="gap-1 shrink-0"
              disabled={isLoading}
              data-testid="trip-detail-more-menu"
            >
              <MoreHorizontal className="h-4 w-4 shrink-0" />
              <span className="mx-0.5">{tripDetailCopy.shell.action.more}</span>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {revenueSplitMenuItem ? (
              <DropdownMenuItem
                disabled={revenueSplitMenuItem.disabled || isLoading}
                title={
                  revenueSplitMenuItem.disabled
                    ? revenueSplitMenuItem.disabledTitle
                    : undefined
                }
                onSelect={() => {
                  if (revenueSplitMenuItem.disabled) return;
                  setTimeout(() => revenueSplitMenuItem.onSelect(), 0);
                }}
                data-testid="trip-detail-more-revenue-split"
              >
                <Users className="mr-2 h-4 w-4" />
                {revenueSplitMenuItem.label}
              </DropdownMenuItem>
            ) : null}

            {showOpsSeparator ? <DropdownMenuSeparator /> : null}

            {canCloneTrip ? (
              <DropdownMenuItem
                onSelect={() => {
                  openCloneSheet();
                }}
                disabled={isLoading}
              >
                <Copy className="mr-2 h-4 w-4" />
                {cloneTripCopy.action.label}
              </DropdownMenuItem>
            ) : null}

            {canCancelTrip ? (
              <>
                {canCloneTrip ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem
                  onSelect={() => setCancelDialog({ open: true, reason: "" })}
                  disabled={isLoading}
                  className="text-warning focus:text-warning"
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  Cancelar viaje
                </DropdownMenuItem>
              </>
            ) : null}

            {canDeleteTrip ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() =>
                    setConfirmDialog({
                      open: true,
                      action: "delete",
                      title: "¿Eliminar este viaje?",
                      description:
                        "Esta acción no se puede deshacer. El viaje será eliminado permanentemente.",
                    })
                  }
                  disabled={isLoading}
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Eliminar
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
        {tripActionDialogs}
        {cloneTripSheet}
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER: BUTTONS MODE (legacy / otras pantallas)
  // ---------------------------------------------------------------------------

  if (hasNoActions) {
    return null;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {canCloneTrip && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCloneSheetOpen(true)}
            disabled={isLoading}
          >
            <Copy className="mr-2 h-4 w-4" />
            {cloneTripCopy.action.label}
          </Button>
        )}

        {/* Cancelar viaje */}
        {canCancelTrip && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCancelDialog({ open: true, reason: "" })}
            disabled={isLoading}
          >
            <XCircle className="mr-2 h-4 w-4" />
            Cancelar viaje
          </Button>
        )}

        {/* Eliminar */}
        {canDeleteTrip && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() =>
              setConfirmDialog({
                open: true,
                action: "delete",
                title: "¿Eliminar este viaje?",
                description:
                  "Esta acción no se puede deshacer. El viaje será eliminado permanentemente.",
              })
            }
            disabled={isLoading}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Eliminar
          </Button>
        )}
      </div>
      {tripActionDialogs}
      {cloneTripSheet}
    </>
  );
}

export default TripActions;
