import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import type { BillingFiscalReceiver } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";

export interface BillingFiscalReceiverCardProps {
  receiver: BillingFiscalReceiver | null | undefined;
  isLoading?: boolean;
  isError?: boolean;
  canEdit: boolean;
  onEdit: () => void;
}

export function BillingFiscalReceiverCard({
  receiver,
  isLoading = false,
  isError = false,
  canEdit,
  onEdit,
}: BillingFiscalReceiverCardProps) {
  const copy = billingCopy.fiscalReceiver;
  const legalNameInvalid = Boolean(
    receiver?.errors?.some((e) => e.field === "legal_name"),
  );

  return (
    <Card data-testid="billing-fiscal-receiver-card">
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="whitespace-nowrap text-base">
            {copy.cardTitle}
          </CardTitle>
          {receiver ? (
            <Badge
              tone="soft"
              variant={receiver.complete ? "success" : "warning"}
            >
              {receiver.complete ? copy.badgeComplete : copy.badgeIncomplete}
            </Badge>
          ) : null}
        </div>
        {legalNameInvalid ? (
          <p
            className="text-sm text-warning-soft-foreground"
            data-testid="billing-fiscal-receiver-review-legal-name"
          >
            {copy.reviewLegalName}
          </p>
        ) : null}
        <CardDescription>{copy.cardDescription}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{copy.loading}</p>
        ) : isError ? (
          <p className="text-sm text-muted-foreground">{copy.unavailable}</p>
        ) : !receiver ? (
          <p className="text-sm text-muted-foreground">{copy.empty}</p>
        ) : (
          <dl className="grid grid-cols-[minmax(0,auto)_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">{copy.fields.legalName}</dt>
            <dd className="min-w-0 break-words font-medium">
              {receiver.legalName || "—"}
            </dd>
            <dt className="text-muted-foreground">{copy.fields.rfc}</dt>
            <dd className="font-mono">{receiver.rfc || "—"}</dd>
            <dt className="text-muted-foreground">{copy.fields.postalCode}</dt>
            <dd className="font-mono">{receiver.postalCode || "—"}</dd>
            <dt className="text-muted-foreground">{copy.fields.taxRegime}</dt>
            <dd className="font-mono">{receiver.taxRegime || "—"}</dd>
            <dt className="text-muted-foreground">{copy.fields.cfdiUse}</dt>
            <dd className="font-mono">{receiver.cfdiUse || "G03"}</dd>
            <dt className="text-muted-foreground">{copy.fields.billingEmail}</dt>
            <dd className="min-w-0 break-all">
              {receiver.billingEmail || copy.billingEmailEmpty}
            </dd>
          </dl>
        )}

        {!canEdit ? (
          <p className="text-xs text-muted-foreground">{copy.readOnlyHint}</p>
        ) : null}

        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11 sm:min-h-8"
            onClick={onEdit}
            disabled={isLoading}
          >
            {canEdit
              ? receiver?.complete
                ? copy.edit
                : copy.completeCta
              : copy.view}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
