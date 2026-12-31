import { cn } from "@shared/lib/utils/cn";
import { Label } from "@shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import {
  GeofenceType,
  type GeofenceTypeCode,
  type GeofenceVisitFilterOptions,
} from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { visitPlaceName } from "../utils/visitDisplay";
import type { VisitFilters } from "../utils/visitFilters";

const copy = monitoringCopy.visits.filters;
/** Radix no admite un valor vacío. */
const ALL = "__all__";

export type VisitSelection = Pick<
  VisitFilters,
  "vehicleId" | "geofenceId" | "type"
>;

export interface VisitSelectsProps {
  readonly idPrefix: string;
  readonly value: VisitSelection;
  readonly options: GeofenceVisitFilterOptions;
  readonly isLoading: boolean;
  readonly onChange: (change: Partial<VisitSelection>) => void;
}

/** Unidad, Lugar y Tipo. */
export function VisitSelects({
  idPrefix,
  value,
  options,
  isLoading,
  onChange,
}: VisitSelectsProps) {
  const fields = [
    {
      key: "vehicleId",
      label: copy.unit,
      all: copy.allUnits,
      unavailable: copy.unitUnavailable,
      width: "md:w-40",
      options: options.vehicles.map((v) => ({
        id: v.id,
        label: v.economicNumber,
      })),
    },
    {
      key: "geofenceId",
      label: copy.place,
      all: copy.allPlaces,
      unavailable: copy.placeUnavailable,
      width: "md:w-60",
      options: options.places.map((place) => ({
        id: place.geofenceId,
        label: visitPlaceName(place),
      })),
    },
    {
      key: "type",
      label: copy.type,
      all: copy.allTypes,
      unavailable: null,
      width: "md:w-[140px]",
      options: [GeofenceType.CLIENT, GeofenceType.YARD].map((type) => ({
        id: type as string,
        label: monitoringCopy.geofences.type[type] as string,
      })),
    },
  ] as const;

  return fields.map((field) => {
    const id = `${idPrefix}-${field.key}`;
    const selected = value[field.key];
    const isListed =
      selected == null || field.options.some((o) => o.id === selected);
    return (
      <div key={field.key} className="min-w-0">
        <Label htmlFor={id} className="mb-1 block leading-5 md:text-xs md:leading-4">
          {field.label}
        </Label>
        <Select
          value={selected ?? ALL}
          onValueChange={(next) =>
            onChange({
              [field.key]:
                next === ALL ? null : (next as string & GeofenceTypeCode),
            })
          }
        >
          <SelectTrigger
            id={id}
            className={cn(
              "bg-card max-md:h-11 max-md:text-base",
              // «Unidad no disponible» no cabe en el ancho normal.
              isListed || isLoading ? field.width : "md:w-auto",
            )}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{field.all}</SelectItem>
            {isListed ? null : (
              // Llegó en la dirección y no está entre las opciones.
              <SelectItem value={selected}>
                {isLoading
                  ? monitoringCopy.fleet.context.loading
                  : field.unavailable}
              </SelectItem>
            )}
            {field.options.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  });
}
