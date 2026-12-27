/**
 * Panel «¿Qué quieres hacer?» (pedido 2026-12-26 · láminas QH1 a QH5).
 * Dibuja la lista ya resuelta por `resolveTripQuickActions`; no conoce los casos.
 */

import { AlertCircle, Check, Circle } from "lucide-react";

import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Skeleton } from "@shared/ui/skeleton";
import { tripQuickActionsCopy as copy } from "../../copy/tripQuickActionsCopy";
import type { TripQuickActionsState } from "../../helpers/buildTripQuickActionsPanel";
import type {
  TripQuickAction,
  TripQuickActionGroup,
  TripQuickActionTarget,
} from "../../helpers/resolveTripQuickActions";

const GROUP_ORDER: readonly TripQuickActionGroup[] = [
  "available",
  "missing",
  "other_role",
  "not_applicable",
];

export type TripQuickActionsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Contexto sobre el título: «En ruta · TLX-2440». */
  context: string;
  /** Solo en `ready` se dibujan acciones. */
  state: TripQuickActionsState;
  onRetry: () => void;
  actions: readonly TripQuickAction[];
  /** Con el viaje cerrado o facturado, «No aplica» deja de ser temporal. */
  isSettled?: boolean;
  onSelect: (target: TripQuickActionTarget) => void;
  /** Guías publicadas; sin la guía no se ofrece «Ver la guía». */
  publishedGuideIds: ReadonlySet<string>;
  onOpenGuide: (articleId: string) => void;
};

function groupLabel(group: TripQuickActionGroup, isSettled: boolean): string {
  switch (group) {
    case "available":
      return copy.group.available;
    case "missing":
      return copy.group.missing;
    case "other_role":
      return copy.group.otherRole;
    case "not_applicable":
      return isSettled
        ? copy.group.notApplicable
        : copy.group.notApplicableForNow;
  }
}

export function TripQuickActionsSheet({
  open,
  onOpenChange,
  context,
  state,
  onRetry,
  actions,
  isSettled = false,
  onSelect,
  publishedGuideIds,
  onOpenGuide,
}: TripQuickActionsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[480px]"
        side="right"
        onFocusOutside={(e) => e.preventDefault()}
        data-testid="trip-quick-actions-sheet"
      >
        <SheetHeader className="shrink-0 flex-col-reverse space-y-0 border-b px-4 py-4 pr-12 text-left sm:px-6 sm:pr-12">
          <SheetTitle>{copy.title}</SheetTitle>
          <SheetDescription className="pb-1 text-xs font-medium">
            {context}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {state === "loading" ? <QuickActionsLoading /> : null}
          {state === "error" ? (
            <div role="alert">
              <DetailAlertCard
                severity="critical"
                icon={<AlertCircle className="h-5 w-5" aria-hidden />}
                title={copy.loadError}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onRetry}
                  >
                    {copy.retry}
                  </Button>
                }
              />
            </div>
          ) : null}
          {(state === "ready" ? GROUP_ORDER : []).map((group) => {
            const items = actions.filter((action) => action.group === group);
            if (items.length === 0) return null;
            const headingId = `trip-quick-actions-${group}`;
            return (
              <section key={group} aria-labelledby={headingId}>
                <h3
                  id={headingId}
                  className="mb-2 text-xs font-semibold text-muted-foreground"
                >
                  {groupLabel(group, isSettled)}
                </h3>
                <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                  {items.map((action) => (
                    <QuickActionRow
                      key={action.id}
                      action={action}
                      onSelect={onSelect}
                      onOpenGuide={
                        action.group === "missing" &&
                        action.helpArticleId &&
                        publishedGuideIds.has(action.helpArticleId)
                          ? onOpenGuide
                          : undefined
                      }
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function QuickActionsLoading() {
  return (
    <div role="status">
      <span className="sr-only">{copy.loading}</span>
      <div className="space-y-2" aria-hidden>
        <Skeleton className="h-4 w-36" />
        <div className="divide-y overflow-hidden rounded-lg border bg-card">
          {["w-32", "w-48", "w-40", "w-44"].map((width) => (
            <div key={width} className="space-y-2 px-3.5 py-3">
              <Skeleton className={`h-4 ${width}`} />
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function QuickActionRow({
  action,
  onSelect,
  onOpenGuide,
}: {
  action: TripQuickAction;
  onSelect: (target: TripQuickActionTarget) => void;
  onOpenGuide?: (articleId: string) => void;
}) {
  const { cta, helpArticleId, requirements } = action;
  return (
    <li
      className="flex flex-col items-start gap-3 px-3.5 py-3 sm:flex-row"
      data-testid={`trip-quick-action-${action.id}`}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm font-semibold">{action.title}</p>
        {action.description ? (
          <p className="text-[13px] leading-5 text-muted-foreground">
            {action.description}
          </p>
        ) : null}
        {requirements?.length ? (
          <ul className="space-y-1 pt-1.5 text-[13px] leading-5">
            {requirements.map(({ done, text }) => (
              <li
                key={text}
                className={
                  done
                    ? "flex items-start gap-2"
                    : "flex items-start gap-2 font-medium text-warning-soft-foreground"
                }
              >
                {done ? (
                  <Check
                    className="mt-1 h-3 w-3 shrink-0 text-success"
                    strokeWidth={3}
                    aria-hidden
                  />
                ) : (
                  <Circle
                    className="mt-1 h-3 w-3 shrink-0"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                )}
                <span>
                  {done ? (
                    <span className="sr-only">{copy.doneSr} </span>
                  ) : (
                    `${copy.missingPrefix} `
                  )}
                  {text}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {onOpenGuide && helpArticleId ? (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-6 p-0 text-xs"
            aria-label={copy.viewGuideAria(action.title)}
            onClick={() => onOpenGuide(helpArticleId)}
          >
            {copy.viewGuide}
          </Button>
        ) : null}
      </div>
      {cta ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          aria-label={copy.actionAria(cta.label, action.title)}
          onClick={() => onSelect(cta.target)}
        >
          {cta.label}
        </Button>
      ) : null}
    </li>
  );
}
