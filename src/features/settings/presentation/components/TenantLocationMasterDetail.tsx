/**
 * Master-detail — directorio de Bodegas (tenant locations).
 * F3: chrome compartido AddressCatalog* + layout catalog con scope="tenant".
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
import { isApiError } from "@shared/api/interceptors/error-handler";
import type { DuplicateCandidate } from "@shared/location/detectPossibleDuplicates";
import type { LocationValue } from "@shared/ui/location";
import {
  AddressCatalogMasterDetail,
  AddressCatalogSheet,
  ClientAddressDetailView,
  ClientAddressForm,
  ClientAddressListRow,
  type ClientAddressFormRef,
} from "@features/clients/presentation";
import type {
  ClientAddress,
  ClientAddressListItem,
} from "@features/clients/domain";
import {
  defaultClientAddressFormValues,
  type ClientAddressFormData,
} from "@features/clients/presentation/validation/clientAddressSchema";
import { hasCatalogPin } from "@features/clients/presentation/config/clientAddressPurpose";
import { addressCatalogCopy } from "@features/clients/presentation/copy/addressCatalogCopy";
import {
  useCreateTenantLocation,
  useDeleteTenantLocation,
  useTenantLocation,
  useTenantLocations,
  useUpdateTenantLocation,
} from "../../application/hooks/useTenantLocations";
import { tenantLocationsCopy } from "../copy/tenantLocationsCopy";
import {
  defaultTenantLocationFormValues,
  TENANT_LOCATION_TYPES,
  tenantLocationFormDataToCreateDto,
  tenantLocationFormDataToUpdateDto,
  validateTenantLocationFormComplete,
  type TenantLocationFormData,
} from "../validation/tenantLocationSchema";

type Mode = "view" | "edit" | "create";

const catalogSheet = addressCatalogCopy.sheet;
const listCopy = tenantLocationsCopy.list;

function sortLocations(list: ClientAddressListItem[]): ClientAddressListItem[] {
  return [...list].sort((a, b) =>
    (a.locationName || a.postalCode || a.id).localeCompare(
      b.locationName || b.postalCode || b.id,
    ),
  );
}

function groupTenantLocations(list: ClientAddressListItem[]): {
  warehouses: ClientAddressListItem[];
  other: ClientAddressListItem[];
} {
  const warehouses: ClientAddressListItem[] = [];
  const other: ClientAddressListItem[] = [];
  for (const item of list) {
    if (item.addressType === "other") other.push(item);
    else warehouses.push(item);
  }
  return { warehouses, other };
}

function countMissingPins(list: readonly ClientAddressListItem[]): number {
  return list.filter((item) => !hasCatalogPin(item)).length;
}

function addressToFormData(address: ClientAddress): ClientAddressFormData {
  return {
    ...defaultClientAddressFormValues,
    id: address.id,
    addressType: address.addressType === "other" ? "other" : "warehouse",
    isPrimary: false,
    locationName: address.locationName ?? "",
    street: address.street ?? "",
    exteriorNumber: address.exteriorNumber ?? "",
    interiorNumber: address.interiorNumber ?? null,
    reference: address.reference ?? null,
    postalCode: address.postalCode ?? "",
    satCountryCode: address.satCountryCode ?? "MEX",
    satStateCode: address.satStateCode ?? "",
    satMunicipalityCode: address.satMunicipalityCode ?? "",
    satLocalityCode: address.satLocalityCode ?? null,
    localityName: address.localityName ?? null,
    satNeighborhoodCode: address.satNeighborhoodCode ?? null,
    neighborhoodName: address.neighborhoodName ?? null,
    latitude: address.latitude ?? null,
    longitude: address.longitude ?? null,
    rfcRemitenteDestinatario: address.rfcRemitenteDestinatario ?? "",
    nombreRemitenteDestinatario: address.nombreRemitenteDestinatario ?? "",
    contactName: address.contactName ?? "",
    contactPhone: address.contactPhone ?? "",
    contactEmail: address.contactEmail ?? "",
    businessHours: address.businessHours ?? "",
    notes: address.notes ?? "",
    specialInstructions: address.specialInstructions ?? "",
  };
}

function toDuplicateCandidate(
  item: ClientAddressListItem,
): DuplicateCandidate {
  return {
    id: item.id,
    postalCode: item.postalCode ?? null,
    street: item.address ?? null,
    exteriorNumber: null,
    latitude: item.latitude ?? null,
    longitude: item.longitude ?? null,
  };
}

function toDuplicateCard(item: ClientAddressListItem): LocationValue {
  return {
    locationName: item.locationName ?? null,
    postalCode: item.postalCode ?? null,
    street: item.address ?? null,
    latitude: item.latitude ?? null,
    longitude: item.longitude ?? null,
    isCartaPorteReady: item.isCartaPorteReady,
  };
}

export function TenantLocationMasterDetail() {
  const {
    data: locations = [],
    isLoading,
    isError: isLocationsError,
    refetch: refetchLocations,
  } = useTenantLocations();
  const createMutation = useCreateTenantLocation({ suppressErrorToast: true });
  const updateMutation = useUpdateTenantLocation({ suppressErrorToast: true });
  const deleteMutation = useDeleteTenantLocation();

  const sorted = useMemo(() => sortLocations(locations), [locations]);
  const grouped = useMemo(() => groupTenantLocations(sorted), [sorted]);
  const missingPinsCount = useMemo(() => countMissingPins(sorted), [sorted]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  /**
   * true mientras el Sheet anima el cierre: `mode` sigue create/edit (sin parpadeo)
   * y `open` ya es false.
   */
  const [sheetClosing, setSheetClosing] = useState(false);
  const [pendingDelete, setPendingDelete] =
    useState<ClientAddressListItem | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sheetAutoFocus, setSheetAutoFocus] = useState<"default" | "map">(
    "default",
  );
  const formRef = useRef<ClientAddressFormRef>(null);
  /** Evita que el mouseup del CTA de apertura cierre el Sheet en el mismo gesto. */
  const ignoreSheetDismissRef = useRef(false);

  const resolvedViewId = useMemo(() => {
    if (sorted.length === 0) return null;
    if (selectedId != null && sorted.some((a) => a.id === selectedId)) {
      return selectedId;
    }
    return sorted[0].id;
  }, [sorted, selectedId]);

  /** En create se conserva el detalle de detrás (no cortar el fetch). */
  const detailFetchId = useMemo(() => {
    if (mode === "edit") return selectedId ?? resolvedViewId ?? undefined;
    return resolvedViewId ?? undefined;
  }, [mode, selectedId, resolvedViewId]);

  const listHighlightId =
    mode === "edit" ? (selectedId ?? resolvedViewId) : resolvedViewId;

  const detailQuery = useTenantLocation(detailFetchId);
  const selectedListItem =
    sorted.find((a) => a.id === detailFetchId) ?? null;

  const showDetailUnavailable =
    !detailQuery.isLoading &&
    detailFetchId != null &&
    (detailQuery.isError || detailQuery.data == null);

  const editFormDefaults = useMemo(() => {
    if (mode !== "edit" || !detailQuery.data) return undefined;
    return addressToFormData(detailQuery.data);
  }, [mode, detailQuery.data]);

  const sheetOpen =
    !sheetClosing &&
    (mode === "create" ||
      (mode === "edit" &&
        Boolean(selectedId ?? resolvedViewId) &&
        !showDetailUnavailable));

  const duplicateCandidates = useMemo(() => {
    const exclude = mode === "edit" ? (selectedId ?? resolvedViewId) : null;
    return sorted
      .filter((item) => !exclude || item.id !== exclude)
      .map(toDuplicateCandidate);
  }, [sorted, mode, selectedId, resolvedViewId]);

  const resolveDuplicateCard = (id: string): LocationValue | null => {
    const hit = sorted.find((item) => item.id === id);
    return hit ? toDuplicateCard(hit) : null;
  };

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSheetClosing(false);
    setMode("view");
    setSaveError(null);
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

  const handleCreate = () => {
    setSaveError(null);
    setSheetAutoFocus("default");
    // Conservar selectedId: el detalle de detrás no debe vaciarse.
    openSheet("create");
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

  const handleEdit = () => {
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

  const handleOpenRegisteredDuplicate = (addressId: string) => {
    setSaveError(null);
    setSheetAutoFocus("default");
    setSelectedId(addressId);
    requestCloseSheet();
    // mode → view en onExitComplete (evita parpadeo del encabezado al cerrar).
  };

  const handleSubmitForm = async () => {
    if (
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending
    ) {
      return;
    }

    const valid = await formRef.current?.triggerValidation();
    if (!valid) return;

    const values = formRef.current?.getValues();
    if (!values) return;

    const asTenant: TenantLocationFormData = {
      ...defaultTenantLocationFormValues,
      ...values,
      addressType: values.addressType === "other" ? "other" : "warehouse",
      isPrimary: false,
    };

    const validation = await validateTenantLocationFormComplete(
      asTenant,
      mode === "create" ? "create" : "update",
    );
    if (!validation.ok) {
      formRef.current?.applySatFieldErrors(validation.fieldErrors);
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
      setSaveError(catalogSheet.saveErrorBody);
    };

    try {
      if (mode === "create") {
        const created = await createMutation.mutateAsync(
          tenantLocationFormDataToCreateDto(asTenant),
        );
        setSaveError(null);
        setSelectedId(created.id);
        requestCloseSheet();
        return;
      }

      const locationId = selectedId ?? resolvedViewId;
      if (!locationId) return;
      await updateMutation.mutateAsync({
        id: locationId,
        data: tenantLocationFormDataToUpdateDto(asTenant),
      });
      setSaveError(null);
      requestCloseSheet();
    } catch (error) {
      applyMutationError(
        error instanceof Error
          ? error
          : new Error(catalogSheet.saveErrorBody),
      );
    }
  };

  const handleSubmitFormRef = useRef(handleSubmitForm);
  const handleCancelFormRef = useRef(handleCancelForm);

  useEffect(() => {
    handleSubmitFormRef.current = handleSubmitForm;
    handleCancelFormRef.current = handleCancelForm;
  });

  useEffect(() => {
    if (mode !== "create" && mode !== "edit") return;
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
  }, [mode]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const deletedId = pendingDelete.id;
    await deleteMutation.mutateAsync(deletedId);
    setPendingDelete(null);
    if (selectedId === deletedId || selectedId === null) {
      setSelectedId(null);
      setMode("view");
    }
  };

  const isPending =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  const showListError = !isLoading && isLocationsError;
  const showEmptyState =
    !isLoading &&
    !isLocationsError &&
    sorted.length === 0 &&
    mode !== "create";
  const missingPinsNotice =
    missingPinsCount > 0 ? listCopy.missingPinsNotice(missingPinsCount) : null;

  const listContent = (
    <>
      {(
        [
          ["warehouses", grouped.warehouses],
          ["other", grouped.other],
        ] as const
      ).map(([groupKey, groupItems]) =>
        groupItems.length === 0 ? null : (
          <div key={groupKey} className="space-y-1.5">
            <p className="flex items-center justify-between gap-2 px-1 pt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <span>{listCopy.groups[groupKey]}</span>
              <span className="font-mono tabular-nums">{groupItems.length}</span>
            </p>
            {groupItems.map((item) => (
              <ClientAddressListRow
                key={item.id}
                address={item}
                catalogScope="tenant"
                selected={item.id === listHighlightId && mode !== "create"}
                onClick={() => handleSelect(item.id)}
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
        title={listCopy.detailErrorTitle}
        description={listCopy.detailErrorDescription}
        cta={{
          label: listCopy.detailErrorRetry,
          onClick: () => {
            void detailQuery.refetch();
          },
        }}
        size="md"
      />
    ) : detailQuery.isLoading || !detailQuery.data ? (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    ) : (
      <ClientAddressDetailView
        address={detailQuery.data}
        catalogScope="tenant"
        readOnly={mode !== "view"}
        onEdit={mode === "view" ? handleEdit : undefined}
        onFixOnMap={mode === "view" ? handleFixOnMap : undefined}
        onDelete={
          mode === "view" && selectedListItem
            ? () => setPendingDelete(selectedListItem)
            : undefined
        }
        isPending={isPending}
      />
    )
  ) : (
    <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
      {listCopy.selectPrompt}
    </div>
  );

  return (
    <div>
      <AddressCatalogMasterDetail
        title={listCopy.title}
        count={sorted.length}
        missingPinsNotice={
          !isLoading && !showListError && !showEmptyState
            ? missingPinsNotice
            : null
        }
        canEdit
        createLabel={listCopy.add}
        onCreate={handleCreate}
        createDisabled={isPending || mode === "create"}
        isLoading={isLoading}
        isError={showListError}
        onRetry={() => {
          void refetchLocations();
        }}
        errorTitle={listCopy.listErrorTitle}
        errorDescription={listCopy.listErrorDescription}
        errorRetryLabel={listCopy.listErrorRetry}
        isEmpty={showEmptyState}
        emptyTitle={listCopy.emptyTitle}
        emptyDescription={listCopy.emptyDescription}
        emptyCtaLabel={listCopy.emptyCta}
        list={listContent}
        detail={detailContent}
      />

      <AddressCatalogSheet
        open={sheetOpen}
        onOpenChange={(open) => {
          if (open) return;
          if (ignoreSheetDismissRef.current) return;
          requestCloseSheet();
        }}
        onExitComplete={handleSheetExitComplete}
        contextLine={catalogSheet.contextTenant}
        title={
          mode === "create"
            ? catalogSheet.createTitleTenant
            : catalogSheet.editTitleTenant
        }
        description={
          mode === "create"
            ? catalogSheet.createDescription
            : catalogSheet.editDescription
        }
        isPending={isPending}
        saveError={saveError}
        saveErrorTitle={catalogSheet.saveErrorTitleTenant}
        showRetry={Boolean(saveError)}
        autoFocusTarget={sheetAutoFocus}
        onCancel={handleCancelForm}
        onSubmit={() => {
          void handleSubmitForm();
        }}
        submitLabel={
          mode === "create"
            ? catalogSheet.saveCreateTenant
            : catalogSheet.saveEdit
        }
      >
        {mode === "create" ? (
          <ClientAddressForm
            ref={formRef}
            layout="catalog"
            catalogScope="tenant"
            formContext="additional"
            hidePrimarySwitch
            addressTypeOptions={TENANT_LOCATION_TYPES}
            locationOwnerTypes={["tenant"]}
            defaultValues={{
              ...defaultTenantLocationFormValues,
              isPrimary: false,
            }}
            duplicateCandidates={duplicateCandidates}
            resolveDuplicateCard={resolveDuplicateCard}
            onOpenRegisteredDuplicate={handleOpenRegisteredDuplicate}
            disabled={isPending}
          />
        ) : detailQuery.isLoading || !editFormDefaults ? (
          <div
            className="flex items-center justify-center py-12"
            aria-busy="true"
          >
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ClientAddressForm
            key={selectedId ?? resolvedViewId ?? "tenant-edit"}
            ref={formRef}
            layout="catalog"
            catalogScope="tenant"
            formContext="additional"
            hidePrimarySwitch
            addressTypeOptions={TENANT_LOCATION_TYPES}
            locationOwnerTypes={["tenant"]}
            excludeAddressId={selectedId ?? resolvedViewId}
            defaultValues={editFormDefaults}
            duplicateCandidates={duplicateCandidates}
            resolveDuplicateCard={resolveDuplicateCard}
            onOpenRegisteredDuplicate={handleOpenRegisteredDuplicate}
            disabled={isPending}
          />
        )}
      </AddressCatalogSheet>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tenantLocationsCopy.delete.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {tenantLocationsCopy.delete.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {tenantLocationsCopy.delete.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDelete()}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {tenantLocationsCopy.delete.confirm}
                </>
              ) : (
                tenantLocationsCopy.delete.confirm
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
