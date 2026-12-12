import { useMemo, useState } from "react";
import { useTrip } from "@features/trips/application/hooks/trip/useTrip";
import { useTripCargos } from "@features/trips/application";
import {
  CargoStatus,
  TripStatus,
  type TripCargo,
} from "@features/trips/domain";
import { CargoFiscalCorrectionSheet } from "@features/trips/presentation/components/trip-fiscal/CargoFiscalCorrectionSheet";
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

function summarizeCargo(cargo: TripCargo): string {
  const units =
    cargo.units != null ? `${cargo.units} u` : "sin cantidad";
  const weight =
    cargo.weightInKg != null
      ? `${cargo.weightInKg.toLocaleString("es-MX")} kg`
      : "sin peso";
  return copy.cargoSummary(cargo.description || "Carga", units, weight);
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
  onSave: (entry: TripCorrectionFormEntry) => void;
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
  const [editingCargoId, setEditingCargoId] = useState<string | null>(null);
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

  const savedCargoIds = useMemo(() => {
    const ids = new Set<string>();
    for (const { entry } of cargoEntries) {
      const id = cargoPatchId(entry.cargo);
      if (id) ids.add(id);
    }
    return ids;
  }, [cargoEntries]);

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

  return (
    <div className="space-y-3">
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
          {correctableCargos.map((cargo) => (
            <li key={cargo.id} className="rounded-lg border p-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{summarizeCargo(cargo)}</p>
                  <p className="text-xs text-muted-foreground">
                    {savedCargoIds.has(cargo.id)
                      ? copy.editAgain
                      : copy.cargoUnchanged}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canExecute}
                  onClick={() => {
                    setCreating(false);
                    setEditingCargoId(cargo.id);
                  }}
                >
                  {savedCargoIds.has(cargo.id)
                    ? copy.editAgain
                    : copy.correctCargo}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {cargoEntries
        .filter(({ entry }) => !cargoPatchId(entry.cargo))
        .map(({ entry, index }) => (
          <div
            key={`create-${index}`}
            className="flex items-center justify-between rounded-lg border border-dashed p-3"
          >
            <p className="text-sm">
              {(entry.cargo as { description?: string } | undefined)
                ?.description ?? "Nueva carga"}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onRemoveEntry(index)}
            >
              {copy.removeEntry}
            </Button>
          </div>
        ))}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={!canExecute}
        onClick={() => {
          setEditingCargoId(null);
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
          open
          canExecute={canExecute}
          onOpenChange={(open) => {
            if (!open) {
              setCreating(false);
              setEditingCargoId(null);
            }
          }}
          onDeferSave={(entry) => {
            onSave(entry);
            setCreating(false);
            setEditingCargoId(null);
          }}
        />
      ) : null}

      {/* defaultOpen reserved for substituteFocus wiring */}
      {defaultOpen ? null : null}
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
