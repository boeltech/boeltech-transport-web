/**
 * Resultado por cliente tras confirmar envío (P2-22 / Operate-Envios-Resultado).
 * Tabla Cliente · Destinatarios · Documentos · Resultado + un aviso del shell.
 */

import { Badge } from "@shared/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import {
  EntityListTable,
  type EntityListColumnDef,
} from "@shared/ui/table";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import type { ClientSendResultRow } from "../utils/dispatchRunPreviewBuckets";

const copy = dispatchRunsCopy.detail.result;

function statusBadge(status: ClientSendResultRow["status"]) {
  if (status === "failed") {
    return (
      <Badge variant="destructive" tone="soft">
        {copy.statusFailed}
      </Badge>
    );
  }
  if (status === "mixed") {
    return (
      <Badge variant="warning" tone="soft">
        {copy.statusMixed}
      </Badge>
    );
  }
  return (
    <Badge variant="success" tone="soft">
      {copy.statusSent}
    </Badge>
  );
}

function formatRecipients(row: ClientSendResultRow): string {
  const emails = row.recipientEmails ?? [];
  if (emails.length === 0) {
    return row.recipientCount > 0
      ? copy.recipientCount(row.recipientCount)
      : copy.recipientsEmpty;
  }
  if (emails.length === 1) return emails[0]!;
  return copy.recipientsMore(emails[0]!, emails.length - 1);
}

function formatDocuments(row: ClientSendResultRow): string {
  if (row.folios.length === 0) {
    return row.folioCount > 0
      ? copy.folioCount(row.folioCount)
      : copy.documentsEmpty;
  }
  if (row.folios.length <= 3) return row.folios.join(", ");
  return `${row.folios.slice(0, 2).join(", ")} +${row.folios.length - 2}`;
}

const columns: EntityListColumnDef<ClientSendResultRow>[] = [
  {
    id: "client",
    header: copy.colClient,
    kind: "text",
    accessor: (row) =>
      row.clientRfc
        ? `${row.clientName} · ${row.clientRfc}`
        : row.clientName,
  },
  {
    id: "recipients",
    header: copy.colRecipients,
    kind: "text",
    className: "text-sm",
    accessor: (row) => formatRecipients(row),
  },
  {
    id: "documents",
    header: copy.colFolios,
    kind: "text",
    className: "text-sm font-mono",
    accessor: (row) => formatDocuments(row),
  },
  {
    id: "result",
    header: copy.colStatus,
    kind: "status",
    accessor: (row) => statusBadge(row.status),
  },
];

export function DispatchRunSendResults({
  rows,
}: {
  rows: ClientSendResultRow[];
}) {
  if (rows.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{copy.byClientTitle}</CardTitle>
        <CardDescription>{copy.byClientDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        <EntityListTable
          framed={false}
          density="list"
          aria-label={copy.byClientTitle}
          columns={columns}
          rows={rows}
          getRowId={(row) => row.clientId}
        />
      </CardContent>
      <CardFooter>
        <p className="text-xs text-muted-foreground">{copy.footerHint}</p>
      </CardFooter>
    </Card>
  );
}
