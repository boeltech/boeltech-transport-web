/**
 * ClientAddressMasterDetail
 * Clean Architecture - Presentation Layer
 *
 * Layout master-detail para gestionar las direcciones de un cliente.
 * Reemplaza al antiguo `<ClientAddressSection>` que usaba un Modal por
 * dirección (rompía el flujo de edición del detalle del cliente).
 *
 * Estructura:
 *   ┌─────────────────┬────────────────────────────────┐
 *   │ Lista master    │ Panel detail                   │
 *   │ (compacta,      │ (read-only o form inline)      │
 *   │  selectable)    │                                │
 *   └─────────────────┴────────────────────────────────┘
 *
 * Modos del panel detail (estado interno):
 *   - "view"   → ClientAddressDetailView con botones Editar / Eliminar
 *   - "edit"   → ClientAddressForm con botones Cancelar / Guardar
 *   - "create" → ClientAddressForm vacío (mismo flujo que edit)
 *   - "empty"  → cliente sin direcciones todavía
 *
 * El delete dispara un AlertDialog de confirmación. Las mutations
 * (create/update/delete) se guardan inmediatamente — esto es intencional
 * porque las direcciones son sub-recursos persistentes con CRUD propio.
 *
 * Ubicación: src/features/clients/presentation/components/ClientAddressMasterDetail.tsx
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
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
import { EmptyState } from "@shared/ui/feedback-states";
import { cn } from "@shared/lib/utils/cn";
import { isApiError } from "@shared/api/interceptors/error-handler";

import {
  useClientAddress,
  useClientAddresses,
  useCreateClientAddress,
  useDeleteClientAddress,
  useSetPrimaryClientAddress,
  useUpdateClientAddress,
} from "../../application";
import type { ClientAddressListItem as ClientAddressListItemEntity } from "../../domain";
import {
  ClientAddressForm,
  type ClientAddressFormRef,
} from "./ClientAddressForm";
import { ClientAddressListRow } from "./ClientAddressListItem";
import { ClientAddressDetailView } from "./ClientAddressDetailView";
import {
  AddressCatalogMasterDetail,
  AddressCatalogSheet,
} from "./address-catalog";
import {
  clientAddressFormDataToCreateDto,
  clientAddressFormDataToUpdateDto,
  validateClientAddressFormComplete,
  type ClientAddressFormData,
} from "../validation/clientAddressSchema";
import {
  countTripPlacesMissingPin,
  groupClientAddressesByPurpose,
  requiresCatalogPin,
} from "../config/clientAddressPurpose";
import { clientDetailCopy } from "../copy/clientDetailCopy";
import { addressCatalogCopy } from "../copy/addressCatalogCopy";

const copy = clientDetailCopy.address;
const catalogSheetCopy = addressCatalogCopy.sheet;
const catalogMasterCopy = addressCatalogCopy.master;

// ============================================================================
// TYPES
// ============================================================================

export interface ClientAddressMasterDetailProps {
  clientId: string;
  /** RFC del cliente (para pre-llenar el remitente/destinatario en el form). */
  clientRfc?: string;
  /** Razón social del cliente (para pre-llenar el nombre del remitente). */
  clientName?: string;
  /**
   * Solo lectura: lista + detalle sin CRUD (pestaña de detalle de cliente).
   * En edición de cliente se omite o se pasa `false`.
   */
  readOnly?: boolean;
  className?: string;
}

type Mode = "view" | "edit" | "create";

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Sort: principal primero, luego activas, luego por addressType.
 */
function sortAddresses(
  list: ClientAddressListItemEntity[],
): ClientAddressListItemEntity[] {
  return [...list].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    return a.addressType.localeCompare(b.addressType);
  });
}

// ============================================================================
// COMPONENT
// ============================================================================

export function ClientAddressMasterDetail({
  clientId,
  clientRfc,
  clientName,
  readOnly = false,
  className,
}: ClientAddressMasterDetailProps) {
  const {
    data: addresses,
    isLoading,
    isError: isAddressesError,
    refetch: refetchAddresses,
  } = useClientAddresses(clientId);
  const sorted = useMemo(
    () => (addresses ? sortAddresses(addresses) : []),
    [addresses],
  );
  const grouped = useMemo(
    () => groupClientAddressesByPurpose(sorted),
    [sorted],
  );

  // ── Estado del master-detail ─────────────────────────────────────────────
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  /**
   * true mientras el Sheet anima el cierre: `mode` sigue create/edit (sin parpadeo)
   * y `open` ya es false.
   */
  const [sheetClosing, setSheetClosing] = useState(false);
  const [pendingDelete, setPendingDelete] =
    useState<ClientAddressListItemEntity | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** «Fijar en el mapa» abre Editar con scroll al bloque del mapa. */
  const [sheetAutoFocus, setSheetAutoFocus] = useState<"default" | "map">(
    "default",
  );

  const formRef = useRef<ClientAddressFormRef>(null);
  /** Evita que el mouseup del CTA de apertura cierre el Sheet en el mismo gesto. */
  const ignoreSheetDismissRef = useRef(false);
  const effectiveMode: Mode = readOnly ? "view" : mode;

  /**
   * Selección efectiva en modo vista: si `selectedId` no existe en la lista
   * (p. ej. tras borrar) o es null, se muestra la primera dirección — sin
   * `useEffect` (evita react-hooks/set-state-in-effect).
   */
  const resolvedViewId = useMemo(() => {
    if (sorted.length === 0) return null;
    if (selectedId != null && sorted.some((a) => a.id === selectedId)) {
      return selectedId;
    }
    return sorted[0].id;
  }, [sorted, selectedId]);

  /** En create se conserva el detalle de detrás (no cortar el fetch). */
  const detailFetchId = useMemo(() => {
    if (effectiveMode === "edit") return selectedId ?? resolvedViewId ?? undefined;
    return resolvedViewId ?? undefined;
  }, [effectiveMode, selectedId, resolvedViewId]);

  const listHighlightId =
    effectiveMode === "edit" ? (selectedId ?? resolvedViewId) : resolvedViewId;

  // ── Mutations ────────────────────────────────────────────────────────────
  const createMutation = useCreateClientAddress({ suppressErrorToast: true });
  const updateMutation = useUpdateClientAddress({ suppressErrorToast: true });
  const setPrimaryMutation = useSetPrimaryClientAddress();
  const deleteMutation = useDeleteClientAddress();
  const isPending =
    createMutation.isPending ||
    updateMutation.isPending ||
    setPrimaryMutation.isPending ||
    deleteMutation.isPending;

  // ── Detalle full de la dirección seleccionada ────────────────────────────
  const {
    data: selectedAddressFull,
    isLoading: isLoadingDetail,
    isError: isDetailError,
    refetch: refetchDetail,
  } = useClientAddress(clientId, detailFetchId);

  const showDetailUnavailable =
    !isLoadingDetail &&
    detailFetchId != null &&
    (isDetailError || selectedAddressFull == null);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSheetClosing(false);
    setMode("view");
  };

  const openSheet = (nextMode: "create" | "edit") => {
    ignoreSheetDismissRef.current = true;
    setSheetClosing(false);
    setMode(nextMode);
    window.setTimeout(() => {
      ignoreSheetDismissRef.current = false;
    }, 400);
  };

  const requestCloseSheet = () => {
    ignoreSheetDismissRef.current = false;
    setSheetClosing(true);
  };

  const handleStartCreate = () => {
    if (readOnly) return;
    setSaveError(null);
    setSheetAutoFocus("default");
    // Conservar selectedId: el detalle de detrás no debe vaciarse.
    openSheet("create");
  };

  const handleStartEdit = () => {
    setSaveError(null);
    setSheetAutoFocus("default");
    setSelectedId((prev) => prev ?? resolvedViewId);
    openSheet("edit");
  };

  const handleFixOnMap = () => {
    setSaveError(null);
    setSheetAutoFocus("map");
    setSelectedId((prev) => prev ?? resolvedViewId);
    openSheet("edit");
  };

  /** Solo cierra el Sheet; el modo se resetea en onExitComplete. */
  const handleCancelForm = () => {
    requestCloseSheet();
  };

  const handleSheetExitComplete = () => {
    setSaveError(null);
    setSheetAutoFocus("default");
    setSheetClosing(false);
    setMode("view");
    if (selectedId === null && sorted.length > 0) {
      setSelectedId(sorted[0].id);
    }
  };

  const handleOpenRegisteredDuplicate = (addressId: string) => {
    setSaveError(null);
    setSelectedId(addressId);
    requestCloseSheet();
    // mode → view en onExitComplete (evita parpadeo del encabezado al cerrar).
  };

  const handleSubmitForm = async () => {
    if (isPending) return;

    const valid = await formRef.current?.triggerValidation();
    if (!valid) return;

    const values = formRef.current?.getValues();
    if (!values) return;

    const packageResult = await validateClientAddressFormComplete(values, {
      context: "additional",
      requireCoordinates: requiresCatalogPin(values.addressType, "client"),
      intent: mode === "edit" ? "update" : "create",
    });
    if (!packageResult.ok) {
      formRef.current?.applySatFieldErrors(packageResult.fieldErrors);
      return;
    }

    const applyMutationError = (error: Error) => {
      if (isApiError(error) && error.hasValidationErrors()) {
        formRef.current?.applyApiValidationErrors(
          error.validationErrors.map((entry) => ({
            field: entry.field,
            message: entry.message,
          })),
        );
        setSaveError(null);
        return;
      }
      // Copy firmado en el Sheet; sin mensaje técnico del API.
      setSaveError(catalogSheetCopy.saveErrorBody);
    };

    try {
      if (mode === "create") {
        const created = await createMutation.mutateAsync({
          clientId,
          data: clientAddressFormDataToCreateDto(values, {
            context: "additional",
          }),
        });
        setSaveError(null);
        if (created && "id" in created && typeof created.id === "string") {
          setSelectedId(created.id);
        }
        requestCloseSheet();
      } else if (mode === "edit") {
        const addressId = selectedId ?? resolvedViewId;
        if (!addressId) return;
        await updateMutation.mutateAsync({
          clientId,
          addressId,
          data: clientAddressFormDataToUpdateDto(values, {
            context: "additional",
          }),
        });
        setSaveError(null);
        requestCloseSheet();
      }
    } catch (error) {
      applyMutationError(
        error instanceof Error ? error : new Error(catalogSheetCopy.saveErrorBody),
      );
    }
  };

  const handleSubmitFormRef = useRef(handleSubmitForm);
  const handleCancelFormRef = useRef(handleCancelForm);

  useEffect(() => {
    handleSubmitFormRef.current = handleSubmitForm;
    handleCancelFormRef.current = handleCancelForm;
  });

  // Atajos consistentes para formulario (guardar/cancelar).
  useEffect(() => {
    if (readOnly) return;
    if (effectiveMode !== "create" && effectiveMode !== "edit") return;
    const onKeydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void handleSubmitFormRef.current();
      }
      if (event.key === "Escape") {
        event.preventDefault();
        handleCancelFormRef.current();
      }
    };
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, [effectiveMode, readOnly]);

  const handleSetPrimary = () => {
    const addressId = selectedId ?? resolvedViewId;
    if (!addressId) return;
    setPrimaryMutation.mutate({ clientId, addressId });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    deleteMutation.mutate(
      { clientId, addressId: pendingDelete.id },
      {
        onSuccess: () => setPendingDelete(null),
      },
    );
  };

  // ── Empty / banner R7 ────────────────────────────────────────────────────
  const showListError = !isLoading && isAddressesError;
  const showEmptyState =
    !isLoading &&
    !isAddressesError &&
    sorted.length === 0 &&
    effectiveMode !== "create";
  const missingPinsCount = useMemo(
    () => countTripPlacesMissingPin(sorted),
    [sorted],
  );
  const missingPinsNotice =
    missingPinsCount > 0
      ? catalogMasterCopy.missingPinsNotice(missingPinsCount)
      : null;

  // Form defaults para modo "edit"
  const editFormDefaults = useMemo<
    Partial<ClientAddressFormData> | undefined
  >(() => {
    if (effectiveMode !== "edit" || !selectedAddressFull) return undefined;
    const a = selectedAddressFull;
    const additionalAddressTypes = [
      "billing",
      "shipping",
      "pickup",
      "warehouse",
      "office",
      "other",
    ] as const;
    const formAddressType = (
      additionalAddressTypes as readonly string[]
    ).includes(a.addressType)
      ? (a.addressType as ClientAddressFormData["addressType"])
      : "other";

    return {
      addressType: formAddressType,
      isPrimary: a.isPrimary,
      locationName: a.locationName ?? "",
      satCountryCode: a.satCountryCode ?? "MEX",
      satStateCode: a.satStateCode ?? "",
      satMunicipalityCode: a.satMunicipalityCode ?? "",
      satLocalityCode: a.satLocalityCode ?? null,
      localityName: a.localityName ?? null,
      satNeighborhoodCode: a.satNeighborhoodCode ?? null,
      neighborhoodName: a.neighborhoodName ?? null,
      postalCode: a.postalCode ?? "",
      street: a.street ?? "",
      exteriorNumber: a.exteriorNumber ?? "",
      interiorNumber:
        a.interiorNumber != null && a.interiorNumber !== ""
          ? a.interiorNumber
          : null,
      reference: a.reference != null && a.reference !== "" ? a.reference : null,
      rfcRemitenteDestinatario: a.rfcRemitenteDestinatario ?? "",
      nombreRemitenteDestinatario: a.nombreRemitenteDestinatario ?? "",
      latitude: a.latitude ?? null,
      longitude: a.longitude ?? null,
      contactName: a.contactName ?? "",
      contactPhone: a.contactPhone ?? "",
      contactEmail: a.contactEmail ?? "",
      businessHours: a.businessHours ?? "",
      notes: a.notes ?? "",
      specialInstructions: a.specialInstructions ?? "",
    };
  }, [effectiveMode, selectedAddressFull]);

  const sheetOpen =
    !readOnly &&
    !sheetClosing &&
    (effectiveMode === "create" ||
      (effectiveMode === "edit" &&
        Boolean(selectedId ?? resolvedViewId) &&
        !showDetailUnavailable &&
        Boolean(editFormDefaults)));

  const listContent = (
    <>
      {(
        [
          ["fiscal", grouped.fiscal],
          ["forTrips", grouped.forTrips],
          ["other", grouped.other],
        ] as const
      ).map(([groupKey, groupItems]) =>
        groupItems.length === 0 ? null : (
          <div key={groupKey} className="space-y-1.5">
            <p className="flex items-center justify-between gap-2 px-1 pt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <span>{copy.groups[groupKey]}</span>
              <span className="font-mono tabular-nums">{groupItems.length}</span>
            </p>
            {groupItems.map((address) => (
              <ClientAddressListRow
                key={address.id}
                address={address}
                selected={
                  listHighlightId === address.id && effectiveMode !== "create"
                }
                onClick={() => handleSelect(address.id)}
              />
            ))}
          </div>
        ),
      )}
    </>
  );

  const detailContent = resolvedViewId ? (
    showDetailUnavailable ? (
      <EmptyState
        icon={<MapPin />}
        title={copy.detailErrorTitle}
        description={copy.detailErrorDescription}
        cta={{
          label: copy.detailErrorRetry,
          onClick: () => {
            void refetchDetail();
          },
        }}
        size="md"
      />
    ) : isLoadingDetail || !selectedAddressFull ? (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    ) : (
      <ClientAddressDetailView
        address={selectedAddressFull}
        readOnly={readOnly || effectiveMode !== "view"}
        onSetPrimary={
          readOnly || effectiveMode !== "view" ? undefined : handleSetPrimary
        }
        onEdit={
          readOnly || effectiveMode !== "view" ? undefined : handleStartEdit
        }
        onFixOnMap={
          readOnly || effectiveMode !== "view" ? undefined : handleFixOnMap
        }
        onDelete={
          readOnly || effectiveMode !== "view"
            ? undefined
            : () => {
                const target = sorted.find((a) => a.id === resolvedViewId);
                if (target) setPendingDelete(target);
              }
        }
        isPending={isPending}
      />
    )
  ) : (
    <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
      {copy.selectPrompt}
    </div>
  );

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className={cn(className)}>
      <AddressCatalogMasterDetail
        title={copy.masterTitle}
        count={sorted.length}
        missingPinsNotice={
          !isLoading && !showListError && !showEmptyState
            ? missingPinsNotice
            : null
        }
        canEdit={!readOnly}
        createLabel={copy.newAddress}
        onCreate={handleStartCreate}
        createDisabled={isPending || effectiveMode === "create"}
        isLoading={isLoading}
        isError={showListError}
        onRetry={() => {
          void refetchAddresses();
        }}
        errorTitle={copy.listErrorTitle}
        errorDescription={copy.listErrorDescription}
        errorRetryLabel={copy.listErrorRetry}
        isEmpty={showEmptyState}
        emptyTitle={copy.emptyTitle}
        emptyDescription={
          readOnly ? copy.emptyDescriptionReadOnly : copy.emptyDescription
        }
        emptyCtaLabel={copy.emptyCta}
        emptyHints={[
          copy.emptyHints.fiscal,
          copy.emptyHints.trips,
          copy.emptyHints.other,
        ]}
        list={listContent}
        detail={detailContent}
      />

      <AddressCatalogSheet
        open={sheetOpen}
        onOpenChange={(open) => {
          if (open || ignoreSheetDismissRef.current) return;
          requestCloseSheet();
        }}
        onExitComplete={handleSheetExitComplete}
        contextLine={catalogSheetCopy.contextClient(
          clientName?.trim() || copy.masterTitle,
        )}
        title={
          effectiveMode === "create"
            ? catalogSheetCopy.createTitle
            : catalogSheetCopy.editTitle
        }
        description={
          effectiveMode === "create"
            ? catalogSheetCopy.createDescription
            : catalogSheetCopy.editDescription
        }
        isPending={isPending}
        saveError={saveError}
        showRetry={Boolean(saveError)}
        autoFocusTarget={sheetAutoFocus}
        onCancel={handleCancelForm}
        onSubmit={() => {
          void handleSubmitForm();
        }}
        submitLabel={
          effectiveMode === "create"
            ? catalogSheetCopy.saveCreate
            : catalogSheetCopy.saveEdit
        }
      >
        {effectiveMode === "create" ? (
          <ClientAddressForm
            ref={formRef}
            layout="catalog"
            catalogScope="client"
            formContext="additional"
            clientId={clientId}
            clientRfc={clientRfc}
            clientName={clientName}
            disabled={isPending}
            hidePrimarySwitch
            onOpenRegisteredDuplicate={handleOpenRegisteredDuplicate}
          />
        ) : isLoadingDetail || !editFormDefaults ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ClientAddressForm
            key={selectedId ?? resolvedViewId ?? "catalog-edit"}
            ref={formRef}
            layout="catalog"
            catalogScope="client"
            formContext="additional"
            clientId={clientId}
            excludeAddressId={selectedId ?? resolvedViewId}
            defaultValues={editFormDefaults}
            clientRfc={clientRfc}
            clientName={clientName}
            disabled={isPending}
            hidePrimarySwitch
            onOpenRegisteredDuplicate={handleOpenRegisteredDuplicate}
          />
        )}
      </AddressCatalogSheet>

      {/* ────────────────────────────────────────────────────────────────── */}
      {/* AlertDialog: confirmar eliminación                                  */}
      {/* ────────────────────────────────────────────────────────────────── */}
      <AlertDialog
        open={!readOnly && pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {copy.deleteDescription(
                pendingDelete?.locationName ||
                  pendingDelete?.addressType ||
                  "",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {copy.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {copy.deleting}
                </>
              ) : (
                copy.deleteConfirm
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default ClientAddressMasterDetail;
