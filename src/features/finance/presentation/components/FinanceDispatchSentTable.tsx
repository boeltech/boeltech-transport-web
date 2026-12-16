/**
 * FinanceDispatchSentTable — Envíos enviados (`EntityListTable`).
 *
 * A1-17: Documento · Cliente · Enviado · A quién · Cómo salió · Resultado · Reenviar.
 * Empty → null. Bajo ListPageShell: `framed={false}`.
 */

import { useMemo } from "react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListStackedValue,
} from "@shared/ui/table";
import { formatDayMonth, formatTime } from "@shared/utils/dateUtils";
import type { DispatchDocumentItem } from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import {
  dispatchDocumentSelectionKey,
  formatDispatchDocumentLabel,
} from "../utils/groupDispatchDocumentsForSend";
import {
  dispatchSendResultTone,
  formatDispatchHowItLeft,
  formatDispatchRecipientsLabel,
  formatDispatchSendResult,
} from "../utils/formatDispatchLastDispatch";
import { DispatchDocumentCell } from "./DispatchDocumentCell";

const copy = dispatchRunsCopy.workbench.sent;
const typeCopy = dispatchRunsCopy.workbench.documentLabels;

function DocumentKindChip({ doc }: { doc: DispatchDocumentItem }) {
  const isRep = doc.documentKind === "rep";
  return (
    <span
      className="ml-1 inline-flex rounded px-1 font-mono text-[10px] font-semibold uppercase tracking-wide bg-secondary text-foreground"
      title={isRep ? typeCopy.typeRepLong : undefined}
      aria-label={isRep ? typeCopy.typeRepLong : undefined}
    >
      {isRep ? typeCopy.typeRep : typeCopy.typeInvoice}
    </span>
  );
}

interface FinanceDispatchSentTableProps {
  documents: DispatchDocumentItem[];
  selected: Record<string, boolean>;
  selectable?: boolean;
  isLoading?: boolean;
  onToggle: (doc: DispatchDocumentItem, checked: boolean) => void;
  onTogglePage: (checked: boolean) => void;
  /** Reenvío unitario: abre el panel de confirmación. */
  onResend?: (doc: DispatchDocumentItem) => void;
}

function buildColumns(opts: {
  selectable: boolean;
  selected: Record<string, boolean>;
  selectAllState: boolean | "indeterminate";
  documentsLength: number;
  onToggle: (doc: DispatchDocumentItem, checked: boolean) => void;
  onTogglePage: (checked: boolean) => void;
  onResend?: (doc: DispatchDocumentItem) => void;
}): EntityListColumnDef<DispatchDocumentItem>[] {
  const {
    selectable,
    selected,
    selectAllState,
    documentsLength,
    onToggle,
    onTogglePage,
    onResend,
  } = opts;

  const columns: EntityListColumnDef<DispatchDocumentItem>[] = [];

  if (selectable) {
    columns.push({
      id: "select",
      header: (
        <Checkbox
          checked={selectAllState}
          onCheckedChange={(checked) => onTogglePage(checked === true)}
          aria-label={copy.selectAllAria}
          disabled={documentsLength === 0}
        />
      ) as unknown as string,
      kind: "text",
      className: "w-10",
      headerClassName: "w-10",
      accessor: (doc) => {
        const key = dispatchDocumentSelectionKey(doc);
        const label = formatDispatchDocumentLabel(doc);
        return (
          <span data-no-row-nav="" onClick={(e) => e.stopPropagation()}>
            <Checkbox
              checked={Boolean(selected[key])}
              onCheckedChange={(checked) => onToggle(doc, checked === true)}
              aria-label={copy.selectDocument(label)}
            />
          </span>
        );
      },
    });
  }

  columns.push(
    {
      id: "document",
      header: copy.columns.document,
      kind: "text",
      // R-1: el texto baja de renglón (`kind: "text"` trunca en una línea y recortaba folios sin «…»).
      className: "font-medium min-w-[14rem] max-w-[20rem]",
      accessor: (doc) => (
        <span
          className="inline-flex flex-wrap items-baseline gap-0.5 whitespace-normal break-words"
          title={formatDispatchDocumentLabel(doc)}
        >
          <DispatchDocumentCell doc={doc} />
          <DocumentKindChip doc={doc} />
        </span>
      ),
    },
    {
      id: "client",
      header: copy.columns.client,
      kind: "stacked",
      className: "max-w-[10rem]",
      accessor: (doc): EntityListStackedValue => {
        const name = doc.clientName?.trim();
        // Q-2: no repetir RFC cuando ya hay nombre (gana espacio).
        return {
          primary: name || doc.receiverRfc,
          secondary: undefined,
        };
      },
    },
    {
      id: "sentAt",
      header: copy.columns.sentAt,
      kind: "text",
      className: "whitespace-nowrap text-sm",
      accessor: (doc) => {
        if (!doc.dispatchSentAt) return null;
        // Q-2: fecha sin año + hora compacta.
        const day = formatDayMonth(doc.dispatchSentAt);
        const time = formatTime(doc.dispatchSentAt);
        return `${day}, ${time}`;
      },
    },
    {
      id: "recipients",
      header: copy.columns.recipients,
      kind: "text",
      className: "max-w-[9rem] truncate text-sm",
      accessor: (doc) => formatDispatchRecipientsLabel(doc.lastDispatch),
    },
    {
      id: "how",
      header: copy.columns.how,
      kind: "text",
      className: "max-w-[8rem] text-sm",
      accessor: (doc) => (
        <span className="line-clamp-2 whitespace-normal">
          {formatDispatchHowItLeft(doc.lastDispatch)}
        </span>
      ),
    },
    {
      id: "result",
      header: copy.columns.result,
      kind: "status",
      className: "whitespace-nowrap",
      accessor: (doc) => {
        const tone = dispatchSendResultTone(doc.lastDispatch);
        const variant =
          tone === "success"
            ? "success"
            : tone === "warning"
              ? "warning"
              : tone === "destructive"
                ? "destructive"
                : "neutral";
        return (
          <Badge variant={variant} tone="soft" className="text-xs font-medium">
            {formatDispatchSendResult(doc.lastDispatch)}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "",
      kind: "actions",
      className:
        "sticky right-0 z-[1] whitespace-nowrap bg-card pl-2 pr-3 shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.12)]",
      headerClassName: "sticky right-0 z-[1] bg-muted",
      accessor: (doc) => {
        if (!onResend) return null;
        return (
          <span data-no-row-nav="" onClick={(e) => e.stopPropagation()}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onResend(doc)}
            >
              {copy.actions.resend}
            </Button>
          </span>
        );
      },
    },
  );

  return columns;
}

export function FinanceDispatchSentTable({
  documents,
  selected,
  selectable = true,
  isLoading = false,
  onToggle,
  onTogglePage,
  onResend,
}: FinanceDispatchSentTableProps) {
  const selectedOnPage = documents.filter(
    (doc) => selected[dispatchDocumentSelectionKey(doc)],
  );
  const allSelected =
    selectable &&
    documents.length > 0 &&
    selectedOnPage.length === documents.length;
  const someSelected =
    selectable && selectedOnPage.length > 0 && !allSelected;
  const selectAllState = allSelected
    ? true
    : someSelected
      ? "indeterminate"
      : false;

  const columns = useMemo(
    () =>
      buildColumns({
        selectable,
        selected,
        selectAllState,
        documentsLength: documents.length,
        onToggle,
        onTogglePage,
        onResend,
      }),
    [
      selectable,
      selected,
      selectAllState,
      documents.length,
      onToggle,
      onTogglePage,
      onResend,
    ],
  );

  return (
    <EntityListTable
      framed={false}
      density="list"
      aria-label={copy.entityLabelPlural}
      columns={columns}
      rows={documents}
      getRowId={(row) => dispatchDocumentSelectionKey(row)}
      isLoading={isLoading}
    />
  );
}
