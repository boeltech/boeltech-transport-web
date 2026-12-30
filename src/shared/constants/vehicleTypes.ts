/**
 * Tipos de unidad y sus nombres en pantalla.
 * Vive en `shared` para que `finance` los use sin depender de `vehicles`.
 */
export const VehicleType = {
  TRUCK: "truck",
  TORTON: "torton",
  RABON: "rabon",
  PICKUP: "pickup",
  UTILITY: "utility",
} as const;

export type VehicleTypeValue = (typeof VehicleType)[keyof typeof VehicleType];

export const VEHICLE_TYPE_LABELS: Record<VehicleTypeValue, string> = {
  [VehicleType.TRUCK]: "Tractocamión",
  [VehicleType.TORTON]: "Tortón",
  [VehicleType.RABON]: "Rabón",
  [VehicleType.PICKUP]: "Camioneta",
  [VehicleType.UTILITY]: "Utilitario",
};
