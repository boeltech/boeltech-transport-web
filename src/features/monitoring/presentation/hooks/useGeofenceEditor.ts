import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { useToast, useUnsavedChangesGuard } from "@shared/hooks";
import type { LocationSearchResult } from "@shared/ui/location";
import { isMapboxCityCandidate } from "@shared/ui/location";
import { useCreateGeofence, useUpdateGeofence } from "../../application";
import type { Geofence, GeofencesList } from "../../domain";
import type {
  GeofenceMapFocus,
  GeofenceMapForm,
} from "../components/GeofenceMapView";
import { toGeofencePoint } from "../components/GeofenceMarkerLayer";
import { monitoringCopy } from "../copy/monitoringCopy";
import {
  formatCoordinates,
  geofenceFormSchema,
  GEOFENCE_RADIUS,
  isUsablePoint,
  parseCoordinates,
  parseRadius,
  toFormValues,
  toGeofenceName,
  type GeofenceFormPoint,
  type GeofenceFormResult,
  type GeofenceFormValues,
} from "../utils/geofenceForm";
import { crossingCircles } from "../utils/geofenceGeometry";

const copy = monitoringCopy.geofences.form;
const NEW_KEY = "new";

/** Por qué no se guardó. `conflict` y `gone` impiden volver a intentarlo. */
export type GeofenceSaveIssue =
  | { readonly kind: "failed" | "limit" | "gone" }
  | { readonly kind: "conflict"; readonly person: string | null };

export type GeofenceAddressIssue =
  | { readonly kind: "invalid" }
  | { readonly kind: "taken"; readonly id: string; readonly name: string };

interface Session {
  /** Cambia en cada apertura: el formulario se monta de nuevo. */
  readonly id: number;
  readonly key: string;
  /** Como estaba al abrir; su versión se manda al guardar. */
  readonly base: Geofence | null;
  /** Ya no cabe otra: en vez del formulario se explica el tope. */
  readonly isFull: boolean;
  readonly placeLabel: string;
  readonly isBilling: boolean;
  readonly pointNotice: "review" | "addressWithoutPoint" | null;
  readonly addressIssue: GeofenceAddressIssue | null;
  readonly saveIssue: GeofenceSaveIssue | null;
  /** Último radio válido: es el que se dibuja. */
  readonly radiusM: number;
  readonly focus: GeofenceMapFocus | null;
  /** Lo que llenó el domicilio; lo escrito por la persona no se sustituye. */
  readonly filledName: string;
  readonly filledType: GeofenceFormValues["type"];
}

export interface GeofenceEditorParams {
  readonly mode: "create" | "edit" | null;
  readonly geofenceId: string | null;
  /** Lista ya cargada; `null` si todavía no se puede abrir el formulario. */
  readonly list: GeofencesList | null;
  readonly isMapReady: boolean;
  /** Vuelve a consultar la lista; `null` si no respondió. */
  readonly reload: () => Promise<GeofencesList | null>;
  readonly onSaved: (geofenceId: string) => void;
}

function readFieldErrors(error: unknown): Record<string, string> {
  if (!isApiError(error)) return {};
  const fields = error.details?.fieldErrors;
  if (!fields || typeof fields !== "object") return {};
  return Object.fromEntries(
    Object.entries(fields as Record<string, unknown>).flatMap(
      ([field, messages]) =>
        Array.isArray(messages) && typeof messages[0] === "string"
          ? [[field, messages[0]]]
          : [],
    ),
  );
}

const API_FIELDS = {
  latitude: "coordinates",
  longitude: "coordinates",
  name: "name",
  type: "type",
  radius_m: "radius",
} as const;

/**
 * Estado de crear y editar. Vive en la página y no en el panel: el mapa lo dibuja y no se
 * pierde si el mapa falla o la ventana se hace angosta.
 */
export function useGeofenceEditor({
  mode,
  geofenceId,
  list,
  isMapReady,
  reload,
  onSaved,
}: GeofenceEditorParams) {
  const { toast } = useToast();
  const [session, setSession] = useState<Session | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  const form = useForm<GeofenceFormValues, unknown, GeofenceFormResult>({
    resolver: zodResolver(geofenceFormSchema),
    defaultValues: toFormValues(null),
  });
  const { control, getValues, setValue, setError, clearErrors, reset } = form;
  const { isDirty } = form.formState;
  const { blocker, allowLeave, resetAllowLeave } = useUnsavedChangesGuard({
    isDirty,
    enabled: session != null,
  });

  /** La apertura vigente: una respuesta de otra anterior no debe mover la pantalla. */
  const sessionIdRef = useRef(0);
  const update = useCallback((changes: Partial<Session>) => {
    setSession((current) => current && { ...current, ...changes });
  }, []);

  const open = useCallback(
    (key: string, base: Geofence | null, isFull: boolean) => {
      const values = toFormValues(base);
      sessionIdRef.current += 1;
      reset(values);
      resetAllowLeave();
      setSession({
        id: sessionIdRef.current,
        key,
        base,
        isFull,
        placeLabel: values.source?.owner ?? "",
        isBilling: false,
        pointNotice: null,
        addressIssue: null,
        saveIssue: null,
        radiusM: base?.radiusM ?? GEOFENCE_RADIUS.initial,
        focus: base ? { kind: "circle" } : null,
        filledName: "",
        filledType: null,
      });
    },
    [reset, resetAllowLeave],
  );

  const key = mode === "edit" ? geofenceId : mode === "create" ? NEW_KEY : null;
  const openKey = session?.key ?? null;
  const stored = list?.geofences.find((g) => g.id === geofenceId) ?? null;
  useEffect(() => {
    if (key === openKey) return;
    if (key == null || !list || (key !== NEW_KEY && !stored)) {
      if (openKey == null) return;
      sessionIdRef.current += 1;
      reset(toFormValues(null));
      setSession(null);
      return;
    }
    open(
      key,
      key === NEW_KEY ? null : stored,
      key === NEW_KEY && list.geofences.length >= list.limit,
    );
  }, [key, openKey, list, stored, open, reset]);

  const [name, type, radius, point, source] = useWatch({
    control,
    name: ["name", "type", "radius", "point", "source"],
  });
  const base = session?.base ?? null;
  const radiusM = session?.radiusM ?? GEOFENCE_RADIUS.initial;
  const isRadiusValid = parseRadius(radius) != null;

  const others = useMemo(
    () => (list?.geofences ?? []).filter((g) => g.id !== base?.id),
    [list, base],
  );
  /** Con el radio fuera de rango no se sabe con cuáles se cruzaría. */
  const crossing = useMemo(() => {
    if (!point || !isRadiusValid) return [];
    const circle = { lng: point.longitude, lat: point.latitude, radiusM };
    return crossingCircles(
      circle,
      others.map((geofence) => ({ ...toGeofencePoint(geofence), geofence })),
    ).map(({ geofence }) => geofence);
  }, [others, point, isRadiusValid, radiusM]);

  const focus = session?.focus ?? null;
  const isOpen = session != null && !session.isFull;
  const map = useMemo<GeofenceMapForm | null>(() => {
    if (!isOpen) return null;
    const isUnchanged =
      base != null &&
      point?.latitude === base.latitude &&
      point.longitude === base.longitude &&
      radiusM === base.radiusM;
    return {
      geofenceId: base?.id ?? null,
      name,
      point,
      radiusM,
      isRadiusValid,
      previous: base && !isUnchanged ? toGeofencePoint(base) : null,
      crossingIds: new Set(crossing.map((g) => g.id)),
      focus,
    };
  }, [isOpen, base, name, point, radiusM, isRadiusValid, crossing, focus]);

  const setPoint = (next: GeofenceFormPoint | null) => {
    setValue("point", next, { shouldDirty: true });
    setValue("coordinates", next ? formatCoordinates(next) : "", {
      shouldDirty: true,
    });
    clearErrors("coordinates");
  };

  /** Clic en el mapa o pin arrastrado. El domicilio de origen no cambia. */
  const placePoint = (next: GeofenceFormPoint) => {
    setPoint(next);
    update({ pointNotice: null });
  };

  /** `stop`: lo escrito acaba de cambiar el mapa y falta verlo antes de guardar. */
  const commitCoordinates = (): "ok" | "stop" => {
    const text = getValues("coordinates").trim();
    const current = getValues("point");
    // Sin punto y sin texto se queda el aviso que hubiera: se va al poner un punto.
    if (!text && !current) return "ok";
    if (current && text === formatCoordinates(current)) {
      clearErrors("coordinates");
      return "ok";
    }
    if (!text) {
      setPoint(null);
      setError("coordinates", { message: copy.errors.pointMissing });
      update({ pointNotice: null });
      return "stop";
    }
    const next = parseCoordinates(text);
    if (!next) {
      setError("coordinates", { message: copy.errors.coordinates });
      return "ok";
    }
    setPoint(next);
    update({ pointNotice: null, focus: { kind: "circle" } });
    return "stop";
  };

  const changeRadius = (text: string) => {
    setValue("radius", text, { shouldDirty: true });
    const next = parseRadius(text);
    if (next == null) return;
    clearErrors("radius");
    update({ radiusM: next });
  };
  /** Mientras se escribe no se marca: «3» es el inicio de «300». */
  const checkRadius = () => {
    if (parseRadius(getValues("radius")) == null) {
      setError("radius", { message: copy.errors.radius });
    }
  };

  const selectPlace = (result: LocationSearchResult) => {
    const { internal, mapbox } = result;
    if (mapbox) {
      if (isMapboxCityCandidate(mapbox)) {
        update({ focus: { kind: "area", point: mapbox.position } });
        return;
      }
      setPoint(mapbox.position);
      setValue("source", null, { shouldDirty: true });
      update({
        placeLabel: result.label,
        isBilling: false,
        pointNotice: "review",
        addressIssue: null,
        focus: { kind: "circle" },
      });
      return;
    }
    if (!internal || !session) return;

    const taken = others.find((g) => g.sourceAddress?.id === internal.id);
    if (taken) {
      update({
        addressIssue: { kind: "taken", id: taken.id, name: taken.name },
      });
      return;
    }
    const { latitude, longitude } = internal;
    const hasPoint =
      latitude != null && longitude != null && isUsablePoint(latitude, longitude);
    setPoint(hasPoint ? { latitude, longitude } : null);
    setValue(
      "source",
      { id: internal.id, owner: internal.ownerLabel?.trim() || result.label },
      { shouldDirty: true },
    );

    const nextName = toGeofenceName(result.label);
    const nextType = internal.ownerType === "client" ? "client" : "yard";
    const currentName = getValues("name").trim();
    const currentType = getValues("type");
    const fillsName = !currentName || currentName === session.filledName;
    const fillsType = !currentType || currentType === session.filledType;
    if (fillsName) {
      setValue("name", nextName, { shouldDirty: true });
      clearErrors("name");
    }
    if (fillsType) {
      setValue("type", nextType, { shouldDirty: true });
      clearErrors("type");
    }
    update({
      placeLabel: result.label,
      isBilling: internal.addressType === "billing",
      pointNotice: hasPoint ? "review" : "addressWithoutPoint",
      addressIssue: null,
      ...(fillsName ? { filledName: nextName } : {}),
      ...(fillsType ? { filledType: nextType } : {}),
      ...(hasPoint ? { focus: { kind: "circle" } as const } : {}),
    });
  };

  const clearPlace = () => {
    setValue("source", null, { shouldDirty: true });
    update({
      placeLabel: "",
      isBilling: false,
      pointNotice: null,
      addressIssue: null,
    });
  };

  const handleSaved = (saved: Geofence | null, startedIn: number) => {
    toast({ title: base ? copy.updated : copy.created, variant: "success" });
    const savedId = saved?.id ?? base?.id;
    // Si mientras tanto abrió otra cosa, no se le mueve de lugar.
    if (sessionIdRef.current !== startedIn || !savedId) return;
    allowLeave();
    onSaved(savedId);
  };

  const handleSaveError = (error: Error, startedIn: number) => {
    if (sessionIdRef.current !== startedIn) return;
    const code = isApiError(error) ? error.code : undefined;
    const details = isApiError(error) ? error.details : undefined;
    switch (code) {
      case "GPS_GEOFENCE_NAME_TAKEN":
        setError(
          "name",
          { message: copy.errors.nameTaken },
          { shouldFocus: true },
        );
        return;
      case "GPS_GEOFENCE_ADDRESS_TAKEN":
        if (typeof details?.id === "string" && typeof details.name === "string") {
          update({
            addressIssue: { kind: "taken", id: details.id, name: details.name },
          });
        } else {
          // La que lo tenía ya no existe: volver a guardar sí funciona.
          update({ saveIssue: { kind: "failed" } });
        }
        return;
      case "GPS_GEOFENCE_ADDRESS_INVALID":
        update({ addressIssue: { kind: "invalid" } });
        return;
      case "GPS_GEOFENCE_LIMIT":
        update({ saveIssue: { kind: "limit" } });
        return;
      case "GPS_GEOFENCE_NOT_FOUND":
        update({ saveIssue: { kind: "gone" } });
        return;
      case "GPS_GEOFENCE_VERSION_CONFLICT":
        update({
          saveIssue: {
            kind: "conflict",
            person:
              typeof details?.updated_by_name === "string"
                ? details.updated_by_name
                : null,
          },
        });
        return;
    }

    const fieldErrors = readFieldErrors(error);
    let isShown = false;
    if (code === "VALIDATION_ERROR") {
      for (const [apiField, field] of Object.entries(API_FIELDS)) {
        const message = fieldErrors[apiField];
        if (!message) continue;
        setError(field, { message }, { shouldFocus: !isShown });
        isShown = true;
      }
      if (fieldErrors.source_address_id) {
        update({ addressIssue: { kind: "invalid" } });
        isShown = true;
      }
    }
    if (!isShown) update({ saveIssue: { kind: "failed" } });
  };

  const createMutation = useCreateGeofence();
  const updateMutation = useUpdateGeofence(base?.id ?? "");
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const submit = (values: GeofenceFormResult) => {
    const payload = {
      name: values.name,
      type: values.type,
      latitude: values.point.latitude,
      longitude: values.point.longitude,
      radiusM: values.radius,
    };
    const startedIn = sessionIdRef.current;
    const callbacks = {
      onSuccess: (saved: Geofence | null) => handleSaved(saved, startedIn),
      onError: (error: Error) => handleSaveError(error, startedIn),
    };
    update({ saveIssue: null, addressIssue: null });
    const sourceAddressId = values.source?.id ?? null;
    if (!base) {
      createMutation.mutate({ ...payload, sourceAddressId }, callbacks);
      return;
    }
    const isSameSource = sourceAddressId === (base.sourceAddress?.id ?? null);
    updateMutation.mutate(
      {
        ...payload,
        expectedVersion: base.version,
        // Omitirlo conserva el que tiene; `null` lo quita.
        ...(isSameSource ? {} : { sourceAddressId }),
      },
      callbacks,
    );
  };

  const issue = session?.saveIssue?.kind;
  const canSave =
    isOpen &&
    point != null &&
    isMapReady &&
    !isSaving &&
    issue !== "conflict" &&
    issue !== "gone";

  const save = () => {
    if (!canSave) return;
    if (commitCoordinates() === "stop") {
      if (getValues("point")) update({ pointNotice: "review" });
      return;
    }
    void form.handleSubmit(submit)();
  };

  /** Descarta lo escrito y abre lo que guardó la otra persona. */
  const openCurrentVersion = async () => {
    if (!base) return;
    const startedIn = sessionIdRef.current;
    setIsReloading(true);
    const fresh = await reload();
    setIsReloading(false);
    if (sessionIdRef.current !== startedIn) return;
    if (!fresh) {
      toast({
        title: monitoringCopy.geofences.loadError,
        variant: "destructive",
      });
      return;
    }
    const current = fresh.geofences.find((g) => g.id === base.id);
    if (current) open(current.id, current, false);
    else update({ saveIssue: { kind: "gone" } });
  };

  return {
    form,
    session,
    map,
    blocker,
    allowLeave,
    values: { type, radius, source },
    crossing,
    limit: list?.limit ?? 0,
    canSave,
    isSaving,
    isReloading,
    placePoint,
    commitCoordinates,
    changeRadius,
    checkRadius,
    selectPlace,
    clearPlace,
    save,
    openCurrentVersion,
  };
}

export type GeofenceEditor = ReturnType<typeof useGeofenceEditor>;
