import { useMemo } from "react";
import {
  CatalogTypeCode,
  useCatalogOptions,
  type CatalogOption,
} from "@features/catalogs";

/**
 * Resuelve código de catálogo → nombre humano.
 * Nunca expone el código en UI (D6 handoff detalle cliente).
 *
 * Municipio SAT: la dirección guarda `"035"` y el catálogo puede devolver
 * `code: "COA-035"` con `parent_code: "COA"`. Acepta igualdad exacta o
 * `${parentCode}-${municipalityCode}` cuando se pasa `parentCode`.
 */
export function resolveAddressCatalogLabel(
  options: readonly CatalogOption[] | undefined,
  code: string | null | undefined,
  parentCode?: string | null,
): string | null {
  const trimmed = code?.trim();
  if (!trimmed) return null;
  const parent = parentCode?.trim() || null;
  const compound = parent ? `${parent}-${trimmed}` : null;
  const match = options?.find((option) => {
    if (option.code === trimmed) return true;
    if (compound != null && option.code === compound) return true;
    return false;
  });
  const name = match?.name?.trim();
  return name || null;
}

/**
 * Abreviaturas de estado al estilo artboard (lista compacta).
 * Si no hay entrada, el caller usa el nombre del catálogo.
 */
export const SAT_STATE_ABBREVIATIONS: Readonly<Record<string, string>> = {
  AGU: "Ags.",
  BCN: "B.C.",
  BCS: "B.C.S.",
  CAM: "Camp.",
  CHP: "Chis.",
  CHH: "Chih.",
  CMX: "CDMX",
  COA: "Coah.",
  COL: "Col.",
  DUR: "Dgo.",
  GUA: "Gto.",
  GRO: "Gro.",
  HID: "Hgo.",
  JAL: "Jal.",
  MEX: "Méx.",
  MIC: "Mich.",
  MOR: "Mor.",
  NAY: "Nay.",
  NLE: "N.L.",
  OAX: "Oax.",
  PUE: "Pue.",
  QUE: "Qro.",
  ROO: "Q. Roo",
  SLP: "S.L.P.",
  SIN: "Sin.",
  SON: "Son.",
  TAB: "Tab.",
  TAM: "Tamps.",
  TLA: "Tlax.",
  VER: "Ver.",
  YUC: "Yuc.",
  ZAC: "Zac.",
};

export function resolveSatStateAbbreviation(
  stateCode: string | null | undefined,
  stateLabel?: string | null,
): string | null {
  const trimmed = stateCode?.trim();
  if (!trimmed) return stateLabel?.trim() || null;
  return SAT_STATE_ABBREVIATIONS[trimmed] ?? stateLabel?.trim() ?? null;
}

/** Resuelve estado/municipio SAT → nombre humano para lectura en detalle. */
export function useClientAddressLocationLabels(input: {
  satStateCode?: string | null;
  satMunicipalityCode?: string | null;
}) {
  const stateCode = input.satStateCode?.trim() ?? "";
  const municipalityCode = input.satMunicipalityCode?.trim() ?? "";

  const states = useCatalogOptions(CatalogTypeCode.SAT_ESTADO);
  const municipalities = useCatalogOptions(CatalogTypeCode.SAT_MUNICIPIO, {
    parentCode: stateCode || undefined,
    enabled: Boolean(stateCode),
  });

  return useMemo(() => {
    const stateLabel = resolveAddressCatalogLabel(states.data, stateCode);
    return {
      isLoading:
        states.isLoading || (Boolean(stateCode) && municipalities.isLoading),
      stateLabel,
      stateAbbreviation: resolveSatStateAbbreviation(stateCode, stateLabel),
      municipalityLabel: resolveAddressCatalogLabel(
        municipalities.data,
        municipalityCode,
        stateCode,
      ),
    };
  }, [
    states.isLoading,
    states.data,
    municipalities.isLoading,
    municipalities.data,
    stateCode,
    municipalityCode,
  ]);
}
