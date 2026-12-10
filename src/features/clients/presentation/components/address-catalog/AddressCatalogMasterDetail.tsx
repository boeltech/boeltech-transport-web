/**
 * AddressCatalogMasterDetail — chrome presentacional del catálogo de ubicaciones.
 * Clientes / Bodegas aportan lista, detalle y mutaciones.
 */

import type { ReactNode } from "react";
import { MapPin, Plus } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { Skeleton } from "@shared/ui/skeleton";
import { cn } from "@shared/lib/utils/cn";

export interface AddressCatalogMasterDetailProps {
  title: string;
  /** Pastilla mono junto al h2; 0 se oculta. */
  count?: number;
  /** Aviso R7 bajo el título (p. ej. lugares sin pin). */
  missingPinsNotice?: string | null;
  canEdit?: boolean;
  createLabel?: string;
  onCreate?: () => void;
  createDisabled?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  errorTitle: string;
  errorDescription: string;
  errorRetryLabel: string;
  isEmpty?: boolean;
  emptyTitle: string;
  emptyDescription: string;
  emptyCtaLabel?: string;
  emptyHints?: readonly string[];
  /** Contenido de la columna master (grupos + filas). */
  list: ReactNode;
  /** Contenido de la columna detail. */
  detail: ReactNode;
  className?: string;
}

function MasterListSkeleton() {
  return (
    <div
      className="grid gap-0 rounded-xl border bg-muted/30 shadow-sm md:grid-cols-[300px_1fr]"
      aria-busy="true"
      aria-label="Cargando"
    >
      <div className="space-y-3 border-b p-3 md:border-b-0 md:border-r">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
      <div className="space-y-3 bg-background p-5">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

export function AddressCatalogMasterDetail({
  title,
  count = 0,
  missingPinsNotice,
  canEdit = false,
  createLabel,
  onCreate,
  createDisabled = false,
  isLoading = false,
  isError = false,
  onRetry,
  errorTitle,
  errorDescription,
  errorRetryLabel,
  isEmpty = false,
  emptyTitle,
  emptyDescription,
  emptyCtaLabel,
  emptyHints,
  list,
  detail,
  className,
}: AddressCatalogMasterDetailProps) {
  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold leading-7">
            {title}
            {count > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-muted px-1.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                {count}
              </span>
            ) : null}
          </h2>
          {missingPinsNotice ? (
            <p className="text-xs text-muted-foreground">{missingPinsNotice}</p>
          ) : null}
        </div>
        {canEdit && onCreate && createLabel ? (
          <Button
            size="sm"
            onClick={onCreate}
            disabled={createDisabled || isLoading}
          >
            <Plus className="mr-2 h-4 w-4" />
            {createLabel}
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <MasterListSkeleton />
      ) : isError ? (
        <Alert variant="destructive">
          <AlertTitle>{errorTitle}</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{errorDescription}</span>
            {onRetry ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetry}
                className="shrink-0"
              >
                {errorRetryLabel}
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : isEmpty ? (
        <div className="rounded-xl border shadow-sm">
          <EmptyState
            icon={<MapPin />}
            title={emptyTitle}
            description={emptyDescription}
            cta={
              canEdit && onCreate && emptyCtaLabel
                ? {
                    label: emptyCtaLabel,
                    icon: <Plus className="h-4 w-4" />,
                    onClick: onCreate,
                  }
                : undefined
            }
            size="md"
          />
          {emptyHints && emptyHints.length > 0 ? (
            <div className="border-t bg-muted/30 px-6 py-3">
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {emptyHints.map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-0 overflow-hidden rounded-xl border bg-muted/30 shadow-sm md:grid-cols-[300px_1fr] md:items-stretch">
          <div className="flex max-h-[640px] flex-col gap-1.5 overflow-y-auto border-b p-2 md:border-b-0 md:border-r">
            {list}
          </div>
          <div className="flex min-h-[12rem] flex-col bg-background p-4 md:p-5">
            {detail}
          </div>
        </div>
      )}
    </div>
  );
}

export default AddressCatalogMasterDetail;
