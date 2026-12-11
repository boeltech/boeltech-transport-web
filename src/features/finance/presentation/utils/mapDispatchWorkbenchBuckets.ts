import type { WorkbenchBucket } from "@shared/ui/page-shells";
import {
  DISPATCH_WORKBENCH_TABS,
  type DispatchWorkbenchTabId,
} from "../config/dispatchWorkbenchConfig";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.workbench;

export interface MapDispatchWorkbenchBucketsParams {
  activeTab: DispatchWorkbenchTabId;
  onTabChange: (tab: DispatchWorkbenchTabId) => void;
  /** Total de documentos tipados pendientes (respeta filtro Tipo). */
  pendingCount?: number;
  /** Meta Por enviar: facturas · comprobantes · falló (P2-14). */
  pendingMeta?: string;
  /** Total de documentos tipados enviados (respeta filtro Tipo / mes). */
  sentCount?: number;
  /** Meta Enviados (p. ej. etiqueta del mes). */
  sentMeta?: string;
  /**
   * A1-12 — corridas con `needs_action` (por revisar / con errores), no el
   * histórico de listas.
   */
  periodNeedsActionCount?: number;
}

export function mapDispatchWorkbenchBuckets({
  activeTab,
  onTabChange,
  pendingCount = 0,
  pendingMeta,
  sentCount = 0,
  sentMeta,
  periodNeedsActionCount = 0,
}: MapDispatchWorkbenchBucketsParams): WorkbenchBucket[] {
  return DISPATCH_WORKBENCH_TABS.map((tab) => {
    if (tab === "pending") {
      return {
        id: tab,
        label: copy.buckets.pending,
        description: pendingMeta ?? copy.bucketDescriptions.pending,
        count: pendingCount,
        isActive: activeTab === tab,
        onClick: () => onTabChange(tab),
        tone: pendingCount > 0 ? ("warning" as const) : ("default" as const),
      };
    }
    if (tab === "sent") {
      return {
        id: tab,
        label: copy.buckets.sent,
        description: sentMeta ?? copy.bucketDescriptions.sent,
        count: sentCount,
        isActive: activeTab === tab,
        onClick: () => onTabChange(tab),
        tone: "default" as const,
      };
    }
    return {
      id: tab,
      label: copy.buckets.period,
      description: copy.bucketMeta.periodNeedsAction(periodNeedsActionCount),
      count: periodNeedsActionCount,
      isActive: activeTab === tab,
      onClick: () => onTabChange(tab),
      tone:
        periodNeedsActionCount > 0
          ? ("warning" as const)
          : ("default" as const),
    };
  });
}
