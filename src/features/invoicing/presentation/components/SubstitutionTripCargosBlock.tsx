import { useMemo, useState } from "react";
import { useTrip } from "@features/trips/application/hooks/trip/useTrip";
import { useTripCargos } from "@features/trips/application";
import {
  CargoStatus,
  TripStatus,
  type TripCargo,
} from "@features/trips/domain";
import { CargoFiscalCorrectionSheet } from "@features/trips/presentation/components/trip-fiscal/CargoFiscalCorrectionSheet";
import { tripCargoToFormValues } from "@features/trips/presentation/components/trip-cargos/tripCargoFormBridge";
import type { TripCargoFormValues } from "@features/trips/presentation/pages/create/components/validation";
import { useVehicle } from "@features/vehicles";
import type { InvoiceTripRef } from "@features/invoicing/domain";
import { Button } from "@shared/ui/button";
import { Badge } from "@shared/ui/badge";
import { invoicingCopy } from "../copy/invoicingCopy";
import type { TripCorrectionFormEntry } from "../validation/substitutionCorrectionsSchema";

const copy = invoicingCopy.detail.substitute.cargos;

function cargoPatchId(
  cargo: TripCorrectionFormEntry["cargo"],
): string | null {
  if (!cargo || typeof cargo !== "object") return null;
  const id = (cargo as { cargo_id?: unknown }).cargo_id;
  return typeof id === "string" ? id : null;
}

function asRecord(cargo: TripCorrectionFormEntry["cargo"]): Record<string, unknown> {
  if (!cargo || typeof cargo !== "object") return {};
  return cargo as Record<string, unknown>;
}

function readString(row: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function readNumber(row: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim()) {
      const n = Number(value);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

/** Resumen visible de una entrada guardada (K-9: valores nuevos, no los del viaje). */
function summarizeCargoEntry(
  entry: TripCorrectionFormEntry,
  fallback?: TripCargo | null,
): string {
  const row = asRecord(entry.cargo);
  const description =
    readString(row, "description") ??
    fallback?.description?.trim() ??
    "Carga";
  const units =
    readNumber(row, "units") ??
    fallback?.units ??
    null;
  const weight =
    readNumber(row, "weight_in_kg", "weightInKg") ??
    fallback?.weightInKg ??
    null;
  const unitsLabel =
    units != null ? `${units} u` : "sin cantidad";
  const weightLabel =
    weight != null
      ? `${weight.toLocaleString("es-MX")} kg`
      : "sin peso";
  return copy.cargoSummary(description, unitsLabel, weightLabel);
}

function summarizeCargo(cargo: TripCargo): string {
  const units =
    cargo.units != null ? `${cargo.units} u` : "sin cantidad";
  const weight =
    cargo.weightInKg != null
      ? `${cargo.weightInKg.toLocaleString("es-MX")} kg`
      : "sin peso";
  return copy.cargoSummary(cargo.description || "Carga", units, weight);
}

/** K-9: precargar el sheet con lo ya corregido (snake → form). */
function deferredValuesFromEntry(
  entry: TripCorrectionFormEntry,
  cargo: TripCargo | null,
): TripCargoFormValues | null {
  const row = asRecord(entry.cargo);
  if (Object.keys(row).length === 0) return null;
  const base = cargo
    ? tripCargoToFormValues(cargo)
    : ({
        description: "",
        satProductCode: "",
        satProductDescription: "",
        satUnitCode: "",
        satUnitName: "",
        units: 0,
        weightInKg: 0,
        currency: "MXN",
        isInsured: false,
        hazardousMaterial: false,
        requiresHazmat: false,
        hazardousMaterialCode: "",
        packagingType: "",
        packagingDescription: "",
        sectorRequirements: {},
        sectorCofepris: "",
        nombreIngredienteActivo: "",
        nomQuimico: "",
        denominacionGenericaProd: "",
        denominacionDistintivaProd: "",
        fabricante: "",
        fechaCaducidad: "",
        loteMedicamento: "",
        formaFarmaceutica: "",
        condicionesEspTransp: "",
        registroSanitarioFolioAutorizacion: "",
        permisoImportacion: "",
        folioImpoVucem: "",
        numCas: "",
        razonSocialEmpImp: "",
        numRegSanPlagCofepris: "",
        datosFabricante: "",
        datosFormulador: "",
        datosMaquilador: "",
        usoAutorizado: "",
        movements: [],
        notes: "",
        specialInstructions: "",
      } as TripCargoFormValues);

  const apply = <K extends keyof TripCargoFormValues>(
    key: K,
    ...snakeKeys: string[]
  ) => {
    for (const snake of snakeKeys) {
      if (!Object.prototype.hasOwnProperty.call(row, snake)) continue;
      const value = row[snake];
      if (value === null) {
        (base as Record<string, unknown>)[key as string] = "";
        return;
      }
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        (base as Record<string, unknown>)[key as string] = value;
        return;
      }
    }
  };

  apply("description", "description");
  apply("satProductCode", "sat_product_code", "satProductCode");
  apply("satUnitCode", "sat_unit_code", "satUnitCode");
  apply("units", "units");
  apply("weightInKg", "weight_in_kg", "weightInKg");
  apply("satProductDescription", "sat_product_description", "satProductDescription");
  apply("satUnitName", "sat_unit_name", "satUnitName");
  apply("hazardousMaterial", "hazardous_material", "hazardousMaterial");
  apply("hazardousMaterialCode", "hazardous_material_code", "hazardousMaterialCode");
  apply("packagingType", "packaging_type", "packagingType");
  apply("packagingDescription", "packaging_description", "packagingDescription");
  apply("sectorCofepris", "sector_cofepris", "sectorCofepris");
  apply("nombreIngredienteActivo", "nombre_ingrediente_activo", "nombreIngredienteActivo");
  apply("nomQuimico", "nom_quimico", "nomQuimico");
  apply("denominacionGenericaProd", "denominacion_generica_prod", "denominacionGenericaProd");
  apply("denominacionDistintivaProd", "denominacion_distintiva_prod", "denominacionDistintivaProd");
  apply("fabricante", "fabricante");
  apply("fechaCaducidad", "fecha_caducidad", "fechaCaducidad");
  apply("loteMedicamento", "lote_medicamento", "loteMedicamento");
  apply("formaFarmaceutica", "forma_farmaceutica", "formaFarmaceutica");
  apply("condicionesEspTransp", "condiciones_esp_transp", "condicionesEspTransp");
  apply(
    "registroSanitarioFolioAutorizacion",
    "registro_sanitario_folio_autorizacion",
    "registroSanitarioFolioAutorizacion",
  );
  apply("permisoImportacion", "permiso_importacion", "permisoImportacion");
  apply("folioImpoVucem", "folio_impo_vucem", "folioImpoVucem");
  apply("numCas", "num_cas", "numCas");
  apply("razonSocialEmpImp", "razon_social_emp_imp", "razonSocialEmpImp");
  apply("numRegSanPlagCofepris", "num_reg_san_plag_cofepris", "numRegSanPlagCofepris");
  apply("datosFabricante", "datos_fabricante", "datosFabricante");
  apply("datosFormulador", "datos_formulador", "datosFormulador");
  apply("datosMaquilador", "datos_maquilador", "datosMaquilador");
  apply("usoAutorizado", "uso_autorizado", "usoAutorizado");

  return base;
}

export function SubstitutionTripCargosBlock({
  tripRef,
  enabled,
  canExecute,
  tripCorrections,
  onSave,
  onRemoveEntry,
  defaultOpen = false,
}: {
  tripRef: InvoiceTripRef;
  enabled: boolean;
  canExecute: boolean;
  tripCorrections: TripCorrectionFormEntry[];
  onSave: (
    entry: TripCorrectionFormEntry,
    options?: { replaceIndex?: number },
  ) => void;
  onRemoveEntry: (index: number) => void;
  defaultOpen?: boolean;
}) {
  const { data: trip, isLoading: tripLoading } = useTrip(tripRef.tripId, {
    enabled,
  });
  const { data: cargos = [], isLoading: cargosLoading } = useTripCargos(
    tripRef.tripId,
    { enabled },
  );
  // K-12: unidad/capacidad reales en Sustituir (no «Sin unidad asignada»).
  const { data: vehicle } = useVehicle(trip?.vehicleId ?? "", {
    enabled: enabled && Boolean(trip?.vehicleId),
  });
  const vehicleCapacityKg =
    vehicle?.capacities?.loadCapacity != null
      ? vehicle.capacities.loadCapacity * 1000
      : null;
  const [editingCargoId, setEditingCargoId] = useState<string | null>(null);
  const [editingEntryIndex, setEditingEntryIndex] = useState<number | null>(
    null,
  );
  const [creating, setCreating] = useState(false);

  const isCompleted = trip?.status === TripStatus.COMPLETED;
  const correctableCargos = useMemo(
    () =>
      cargos.filter(
        (cargo) =>
          cargo.status !== CargoStatus.CANCELLED &&
          cargo.status !== CargoStatus.RETURNED,
      ),
    [cargos],
  );

  const cargoEntries = useMemo(
    () =>
      tripCorrections
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => entry.trip_id === tripRef.tripId && entry.cargo),
    [tripCorrections, tripRef.tripId],
  );

  const savedByCargoId = useMemo(() => {
    const map = new Map<string, { entry: TripCorrectionFormEntry; index: number }>();
    for (const item of cargoEntries) {
      const id = cargoPatchId(item.entry.cargo);
      if (id) map.set(id, item);
    }
    return map;
  }, [cargoEntries]);

  const createEntries = useMemo(
    () => cargoEntries.filter(({ entry }) => !cargoPatchId(entry.cargo)),
    [cargoEntries],
  );

  if (!enabled || !isCompleted) {
    return null;
  }

  if (tripLoading || cargosLoading) {
    return (
      <p className="text-sm text-muted-foreground">
        {copy.loadingTrip(tripRef.tripCode)}
      </p>
    );
  }

  const editingCargo =
    editingCargoId != null
      ? (correctableCargos.find((c) => c.id === editingCargoId) ?? null)
      : null;

  const editingEntry =
    editingEntryIndex != null
      ? (tripCorrections[editingEntryIndex] ?? null)
      : editingCargoId
        ? (savedByCargoId.get(editingCargoId)?.entry ?? null)
        : null;

  const deferredBaseline =
    editingEntry != null
      ? deferredValuesFromEntry(editingEntry, editingCargo)
      : null;

  return (
    <div className="space-y-3" data-default-open={defaultOpen ? "1" : "0"}>
      <div className="flex items-center gap-2">
        <p className="text-sm font-medium">{copy.sectionTitle}</p>
        {cargoEntries.length > 0 ? (
          <Badge variant="info" tone="soft">
            {copy.changeBadge(cargoEntries.length)}
          </Badge>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{copy.sectionHint}</p>

      {correctableCargos.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {copy.noCargos(tripRef.tripCode)}
        </p>
      ) : (
        <ul className="space-y-2">
          {correctableCargos.map((cargo) => {
            const saved = savedByCargoId.get(cargo.id);
            return (
              <li key={cargo.id} className="rounded-lg border p-3">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {saved
                        ? summarizeCargoEntry(saved.entry, cargo)
                        : summarizeCargo(cargo)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {saved ? copy.editAgain : copy.cargoUnchanged}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!canExecute}
                      onClick={() => {
                        setCreating(false);
                        setEditingEntryIndex(saved?.index ?? null);
                        setEditingCargoId(cargo.id);
                      }}
                    >
                      {saved ? copy.editAgain : copy.correctCargo}
                    </Button>
                    {saved ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onRemoveEntry(saved.index)}
                      >
                        {copy.removeEntry}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {createEntries.map(({ entry, index }) => (
        <div
          key={`create-${index}`}
          className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {summarizeCargoEntry(entry, null)}
            </p>
            <p className="text-xs text-muted-foreground">{copy.addCargo}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canExecute}
              onClick={() => {
                setEditingCargoId(null);
                setEditingEntryIndex(index);
                setCreating(true);
              }}
            >
              {copy.editAgain}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onRemoveEntry(index)}
            >
              {copy.removeEntry}
            </Button>
          </div>
        </div>
      ))}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={!canExecute}
        onClick={() => {
          setEditingCargoId(null);
          setEditingEntryIndex(null);
          setCreating(true);
        }}
      >
        + {copy.addCargo}
      </Button>

      {(creating || editingCargo) && trip ? (
        <CargoFiscalCorrectionSheet
          mode="defer"
          intent={creating ? "create" : "edit"}
          tripId={tripRef.tripId}
          tripCode={trip.tripCode}
          expectedUpdatedAt={
            typeof trip.updatedAt === "string"
              ? trip.updatedAt
              : trip.updatedAt.toISOString()
          }
          stops={trip.stops ?? []}
          cargo={editingCargo}
          deferredBaselineValues={deferredBaseline}
          deferredReason={editingEntry?.reason ?? null}
          otherCargosWeightKg={correctableCargos
            .filter((c) => c.id !== editingCargoId)
            .reduce((sum, c) => sum + (c.weightInKg ?? 0), 0)}
          vehicleCapacityKg={vehicleCapacityKg}
          vehicleUnitNumber={vehicle?.unitNumber ?? null}
          open
          canExecute={canExecute}
          onOpenChange={(open) => {
            if (!open) {
              setCreating(false);
              setEditingCargoId(null);
              setEditingEntryIndex(null);
            }
          }}
          onDeferSave={(entry) => {
            // K-9: re-editar un alta reemplaza esa entrada (no duplica).
            const replaceIndex =
              creating &&
              editingEntryIndex != null &&
              !cargoPatchId(tripCorrections[editingEntryIndex]?.cargo)
                ? editingEntryIndex
                : undefined;
            onSave(entry, { replaceIndex });
            setCreating(false);
            setEditingCargoId(null);
            setEditingEntryIndex(null);
          }}
        />
      ) : null}
    </div>
  );
}

export function mergeSubstitutionCargoEntry(
  tripCorrections: TripCorrectionFormEntry[],
  entry: TripCorrectionFormEntry,
): TripCorrectionFormEntry[] {
  const patchId = cargoPatchId(entry.cargo);
  return [
    ...tripCorrections.filter((item) => {
      if (item.trip_id !== entry.trip_id) return true;
      if (!item.cargo) return true;
      if (!patchId) return true; // altas: no reemplazan
      return cargoPatchId(item.cargo) !== patchId;
    }),
    entry,
  ];
}
