/**
 * Compat: el flujo Cobranza/AR usa `OpsVoidSaasInvoiceSheet` (F11).
 * Se mantiene el export legacy para mocks e imports pendientes.
 */
export {
  OpsVoidSaasInvoiceSheet,
  OpsVoidSaasInvoiceSheet as OpsVoidSaasInvoiceDialog,
} from "./OpsVoidSaasInvoiceSheet";
export type { OpsVoidSaasInvoiceSheetProps } from "./OpsVoidSaasInvoiceSheet";
