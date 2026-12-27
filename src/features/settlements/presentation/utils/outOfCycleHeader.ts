import { MODULE_LIST_PATH_LABELS } from "@shared/utils/masterWayfinding";
import { SETTLEMENTS_LIST_PATH } from "../../application/settlementsRoutes";
import { settlementsCopy } from "../copy/settlementsCopy";

const { outOfCycleTitle, outOfCycleSubtitle } = settlementsCopy.createPage.header;

/** El mismo encabezado en las cuatro opciones de «¿Qué vas a pagar?». */
export const outOfCycleHeader = {
  crumbs: [{ label: MODULE_LIST_PATH_LABELS[SETTLEMENTS_LIST_PATH] ?? "Pagos", to: SETTLEMENTS_LIST_PATH }, { label: outOfCycleTitle }],
  title: outOfCycleTitle,
  subtitle: outOfCycleSubtitle,
};
