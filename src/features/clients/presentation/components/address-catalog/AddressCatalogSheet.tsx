import type { ReactNode } from "react";
import { CircleAlert, Loader2 } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { useMediaQuery } from "@shared/hooks";
import { cn } from "@shared/lib/utils/cn";

import { addressCatalogCopy } from "../../copy/addressCatalogCopy";

const copy = addressCatalogCopy.sheet;

/** Ancho canónico denso lugar (paridad TripStopSearchConfirmSheet / LocationSheet). */
export const ADDRESS_CATALOG_SHEET_CONTENT_CLASS =
  "flex w-full flex-col gap-0 p-0 sm:max-w-xl md:max-w-2xl";

export interface AddressCatalogSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly contextLine: string;
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
  readonly isPending?: boolean;
  readonly saveError?: string | null;
  readonly saveErrorTitle?: string;
  readonly onCancel: () => void;
  readonly onSubmit: () => void;
  readonly submitLabel: string;
  /** When true, primary becomes «Reintentar» (same handler). */
  readonly showRetry?: boolean;
  /**
   * `map`: al abrir, scroll al bloque «Punto en el mapa» (CTA «Fijar en el mapa»).
   * Default: foco en nombre del lugar.
   */
  readonly autoFocusTarget?: "default" | "map";
}

/**
 * Sheet de captura de ubicación (catálogo): derecha en escritorio, abajo 92vh en móvil.
 */
export function AddressCatalogSheet({
  open,
  onOpenChange,
  contextLine,
  title,
  description,
  children,
  isPending = false,
  saveError = null,
  saveErrorTitle,
  onCancel,
  onSubmit,
  submitLabel,
  showRetry = false,
  autoFocusTarget = "default",
}: AddressCatalogSheetProps) {
  const isMobile = useMediaQuery("(max-width: 1023px)");
  const primaryLabel = showRetry ? copy.retry : submitLabel;
  const errorTitle = saveErrorTitle ?? copy.saveErrorTitle;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={cn(
          ADDRESS_CATALOG_SHEET_CONTENT_CLASS,
          "bg-card",
          isMobile ? "h-[92vh] max-h-[92vh]" : "h-full",
        )}
        onFocusOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const root = event.currentTarget as HTMLElement | null;
          if (!root) return;

          if (autoFocusTarget === "map") {
            const mapBlock = root.querySelector<HTMLElement>(
              '[data-catalog-section="map"]',
            );
            mapBlock?.scrollIntoView({ behavior: "smooth", block: "start" });
            return;
          }

          const locationName = root.querySelector<HTMLElement>("#locationName");
          if (locationName) {
            locationName.focus();
            return;
          }
          const selectedRadio = root.querySelector<HTMLElement>(
            'input[type="radio"]:checked',
          );
          selectedRadio?.focus();
        }}
      >
        <SheetHeader className="space-y-1 border-b px-5 py-4 text-left">
          {contextLine ? (
            <p className="text-xs font-semibold text-muted-foreground">
              {contextLine}
            </p>
          ) : null}
          <SheetTitle className="text-lg font-semibold leading-7">
            {title}
          </SheetTitle>
          <SheetDescription className="text-[13px] text-muted-foreground">
            {description}
          </SheetDescription>
        </SheetHeader>

        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-5 py-4",
            isMobile ? "max-h-[calc(92vh-9.5rem)]" : null,
          )}
        >
          {saveError ? (
            <Alert variant="destructive" className="mb-4">
              <CircleAlert className="h-4 w-4" aria-hidden />
              <AlertTitle>{errorTitle}</AlertTitle>
              <AlertDescription>{copy.saveErrorBody}</AlertDescription>
            </Alert>
          ) : null}
          {children}
        </div>

        <SheetFooter className="flex-row justify-end gap-2 border-t bg-card px-5 py-4 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={isPending}
          >
            {copy.cancel}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onSubmit}
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {copy.saving}
              </>
            ) : (
              primaryLabel
            )}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
