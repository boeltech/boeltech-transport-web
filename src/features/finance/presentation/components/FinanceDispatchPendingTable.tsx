/**
 * FinanceDispatchPendingTable — Por enviar agrupado por cliente (EN1–EN4).
 *
 * Grupo: cliente · RFC · destinatarios · Cómo sale · Enviar.
 * Filas: Documento · Emisión · Total · Cómo sale / estado.
 */

import { useMemo } from "react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListGroup,
  type EntityListGroupHeader,
} from "@shared/ui/table";
import { formatDate } from "@shared/utils/dateUtils";
import type { DispatchDocumentItem } from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { formatNextCutLabel } from "../utils/formatNextCutLabel";
import {
  dispatchDocumentSelectionKey,
  formatDispatchDocumentLabel,
  resolveDispatchGroupHeading,
} from "../utils/groupDispatchDocumentsForSend";
import { resolveGroupHowItSends } from "../utils/howItSendsLabel";
import { DispatchDocumentCell } from "./DispatchDocumentCell";
import { DispatchGroupRecipientsHint } from "./DispatchGroupRecipientsHint";
import {
  DispatchReceiverFallbackNotice,
  DispatchSplitLegReceiverNotice,
} from "./DispatchReceiverFallbackNotice";

const copy = dispatchRunsCopy.workbench.pending;
const howCopy = dispatchRunsCopy.workbench.howItSends;
const typeCopy = dispatchRunsCopy.workbench.documentLabels;

function DocumentStatusCell({ doc }: { doc: DispatchDocumentItem }) {
  if (doc.lastDispatchError) {
    return (
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-destructive">
          {howCopy.failedLabel}
        </p>
        <p className="text-xs text-muted-foreground">{doc.lastDispatchError}</p>
      </div>
    );
  }
  return <span className="text-sm text-muted-foreground">{howCopy.notSent}</span>;
}

function GroupHowItSendsCell({
  docs,
}: {
  docs: ReadonlyArray<DispatchDocumentItem>;
}) {
  const mode = resolveGroupHowItSends(docs.map((d) => d.howItSends));
  const sample = docs.find((d) => d.howItSends === mode) ?? docs[0];
  const cut = formatNextCutLabel(sample?.nextCutAt);
  const scheme =
    sample?.billingSchemeName?.trim() ||
    (mode === "none" ? null : howCopy.schemeHint(""));

  if (mode === "auto") {
    return (
      <div className="space-y-0.5">
        <Badge variant="info" tone="soft" className="text-xs font-medium">
          {cut ? howCopy.nextCut(cut) : howCopy.auto}
        </Badge>
        {sample?.billingSchemeName ? (
          <p className="text-xs text-muted-foreground">
            {sample.billingSchemeName}
          </p>
        ) : null}
      </div>
    );
  }

  if (mode === "confirm") {
    return (
      <div className="space-y-0.5">
        <p className="text-sm text-muted-foreground">{howCopy.confirm}</p>
        {scheme ? (
          <p className="text-xs text-muted-foreground">{sample?.billingSchemeName}</p>
        ) : null}
      </div>
    );
  }

  return (
    <span className="text-sm text-muted-foreground">{howCopy.none}</span>
  );
}

interface FinanceDispatchPendingTableProps {
  documents: DispatchDocumentItem[];
  selected: Record<string, boolean>;
  selectable?: boolean;
  isLoading?: boolean;
  onToggle: (doc: DispatchDocumentItem, checked: boolean) => void;
  onTogglePage: (checked: boolean) => void;
  /** Enviar solo el grupo (CTA de fila de grupo). */
  onSendGroup?: (docs: DispatchDocumentItem[]) => void;
}

function buildColumns(opts: {
  selectable: boolean;
  selected: Record<string, boolean>;
  selectAllState: boolean | "indeterminate";
  documentsLength: number;
  onToggle: (doc: DispatchDocumentItem, checked: boolean) => void;
  onTogglePage: (checked: boolean) => void;
}): EntityListColumnDef<DispatchDocumentItem>[] {
  const {
    selectable,
    selected,
    selectAllState,
    documentsLength,
    onToggle,
    onTogglePage,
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
      className: "font-medium",
      accessor: (doc) => (
        <span className="inline-flex flex-wrap items-baseline gap-0.5">
          <DispatchDocumentCell doc={doc} />
          <span
            className="ml-1 inline-flex rounded px-1 font-mono text-[10px] font-semibold uppercase tracking-wide bg-secondary text-foreground"
            title={
              doc.documentKind === "rep"
                ? typeCopy.typeRepLong
                : undefined
            }
            aria-label={
              doc.documentKind === "rep"
                ? typeCopy.typeRepLong
                : undefined
            }
          >
            {doc.documentKind === "rep"
              ? typeCopy.typeRep
              : typeCopy.typeInvoice}
          </span>
        </span>
      ),
    },
    {
      id: "issuedAt",
      header: copy.columns.issuedAt,
      kind: "text",
      className: "whitespace-nowrap text-sm",
      accessor: (doc) =>
        doc.stampedAt ? formatDate(doc.stampedAt) : null,
    },
    {
      id: "total",
      header: copy.columns.total,
      kind: "money",
      accessor: (doc) => doc.amount,
    },
    {
      id: "howItSends",
      header: copy.columns.howItSends,
      kind: "text",
      accessor: (doc) => <DocumentStatusCell doc={doc} />,
    },
    {
      id: "actions",
      header: "",
      kind: "actions",
      accessor: () => null,
    },
  );

  return columns;
}

export function FinanceDispatchPendingTable({
  documents,
  selected,
  selectable = true,
  isLoading = false,
  onToggle,
  onTogglePage,
  onSendGroup,
}: FinanceDispatchPendingTableProps) {
  const sorted = useMemo(() => {
    return [...documents].sort((a, b) => {
      const byGroup = a.groupKey.localeCompare(b.groupKey);
      if (byGroup !== 0) return byGroup;
      return (a.stampedAt ?? "").localeCompare(b.stampedAt ?? "");
    });
  }, [documents]);

  const selectedOnPage = sorted.filter(
    (doc) => selected[dispatchDocumentSelectionKey(doc)],
  );
  const allSelected =
    selectable &&
    sorted.length > 0 &&
    selectedOnPage.length === sorted.length;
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
        documentsLength: sorted.length,
        onToggle,
        onTogglePage,
      }),
    [
      selectable,
      selected,
      selectAllState,
      sorted.length,
      onToggle,
      onTogglePage,
    ],
  );

  const renderGroupHeader = (
    group: EntityListGroup<DispatchDocumentItem>,
  ): EntityListGroupHeader => {
    const first = group.rows[0]!;
    const { name, rfc, rfcLabel, fallback, splitLegNotice } =
      resolveDispatchGroupHeading(group.rows);
    const selectedInGroup = group.rows.filter(
      (doc) => selected[dispatchDocumentSelectionKey(doc)],
    );
    const allGroup =
      selectable &&
      group.rows.length > 0 &&
      selectedInGroup.length === group.rows.length;
    const someGroup =
      selectable && selectedInGroup.length > 0 && !allGroup;

    const sampleInvoiceId =
      group.rows.find((d) => d.documentKind === "invoice")?.id ?? null;
    const samplePaymentId =
      sampleInvoiceId == null
        ? (group.rows.find((d) => d.documentKind === "rep")?.id ?? null)
        : null;

    return {
      title: (
        <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span>{name}</span>
          {rfc ? (
            <span className="font-mono text-xs font-normal text-muted-foreground">
              {rfcLabel ?? rfc}
            </span>
          ) : null}
        </span>
      ),
      meta: (
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>{howCopy.groupDocs(group.rows.length)}</span>
          <DispatchGroupRecipientsHint
            clientId={first.clientId}
            sampleInvoiceId={sampleInvoiceId}
            samplePaymentId={samplePaymentId}
          />
          {fallback ? (
            <DispatchReceiverFallbackNotice
              fallback={fallback}
              variant="inline"
            />
          ) : null}
          {splitLegNotice ? (
            <DispatchSplitLegReceiverNotice
              splitLegNotice={splitLegNotice}
              variant="inline"
            />
          ) : null}
        </span>
      ),
      selection: selectable
        ? {
            checked: allGroup ? true : someGroup ? "indeterminate" : false,
            onCheckedChange: (checked) => {
              for (const doc of group.rows) {
                onToggle(doc, checked);
              }
            },
            "aria-label": `Seleccionar documentos de ${name}`,
          }
        : undefined,
      cells: {
        howItSends: <GroupHowItSendsCell docs={group.rows} />,
        actions:
          selectable && onSendGroup ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onSendGroup(group.rows);
              }}
            >
              {howCopy.sendGroup}
            </Button>
          ) : null,
      },
    };
  };

  return (
    <EntityListTable
      framed={false}
      density="list"
      aria-label={copy.entityLabelPlural}
      columns={columns}
      rows={sorted}
      getRowId={(row) => dispatchDocumentSelectionKey(row)}
      isLoading={isLoading}
      getGroupKey={(row) => row.groupKey}
      renderGroupHeader={renderGroupHeader}
      getRowClassName={(doc) =>
        doc.lastDispatchError ? "bg-destructive/5" : undefined
      }
    />
  );
}
