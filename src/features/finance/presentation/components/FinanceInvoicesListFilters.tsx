/**
 * Recortes staff de Facturas (Tipo · Cómo se cobra · Mes).
 * Shell canónico: `ListingFilterPanel` (X25 · paridad Vehículos / DS P3).
 * Search y buckets viven fuera del panel.
 */

import { Label } from "@shared/ui/label";
import { ListingFilterPanel } from "@shared/ui/listing";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { cn } from "@shared/lib/utils/cn";
import { financeCopy } from "../copy";
import { formatMonthLabel } from "../utils/invoiceListPeriod";

const copy = financeCopy.invoices;
const workbenchCopy = copy.workbench;

export type InvoicesTipoUiFilter =
  | "all"
  | "primary_transport"
  | "accessory"
  | "false_trip"
  | "split_share";

export type InvoicesCobroUiFilter = "all" | "pue" | "ppd" | "pue_sin_cobro";

export interface FinanceInvoicesListFiltersProps {
  tipo: InvoicesTipoUiFilter;
  cobro: InvoicesCobroUiFilter;
  /** Valor del Select Mes (`all` | `YYYY-MM`). */
  monthValue: string;
  currentMonthKey: string;
  activePanelFilterCount: number;
  onTipoChange: (value: InvoicesTipoUiFilter) => void;
  onCobroChange: (value: InvoicesCobroUiFilter) => void;
  onMonthChange: (value: string) => void;
  /** Despachador / sin finance.read: oculta «Cómo se cobra» (RL5). */
  showCobro?: boolean;
}

export function FinanceInvoicesListFilters({
  tipo,
  cobro,
  monthValue,
  currentMonthKey,
  activePanelFilterCount,
  onTipoChange,
  onCobroChange,
  onMonthChange,
  showCobro = true,
}: FinanceInvoicesListFiltersProps) {
  return (
    <ListingFilterPanel
      triggerLabel={workbenchCopy.showFilters}
      activeCount={activePanelFilterCount}
      contentClassName={cn(
        showCobro ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2",
      )}
    >
      <div className="space-y-1.5">
        <Label htmlFor="invoices-filter-tipo">{copy.tipo.filterLabel}</Label>
        <Select
          value={tipo}
          onValueChange={(v) => onTipoChange(v as InvoicesTipoUiFilter)}
        >
          <SelectTrigger
            id="invoices-filter-tipo"
            className="w-full"
            aria-label={copy.tipo.filterLabel}
          >
            <SelectValue placeholder={copy.tipo.filterLabel} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{copy.tipo.filterAll}</SelectItem>
            <SelectItem value="primary_transport">
              {copy.tipo.filterPrimary}
            </SelectItem>
            <SelectItem value="accessory">
              {copy.tipo.filterAccessory}
            </SelectItem>
            <SelectItem value="false_trip">
              {copy.tipo.filterFalseTrip}
            </SelectItem>
            <SelectItem value="split_share">
              {copy.tipo.filterSplitShare}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {showCobro ? (
        <div className="space-y-1.5">
          <Label htmlFor="invoices-filter-cobro">{copy.cobro.filterLabel}</Label>
          <Select
            value={cobro}
            onValueChange={(v) => onCobroChange(v as InvoicesCobroUiFilter)}
          >
            <SelectTrigger
              id="invoices-filter-cobro"
              className="w-full"
              aria-label={copy.cobro.filterLabel}
            >
              <SelectValue placeholder={copy.cobro.filterLabel} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{copy.cobro.filterAll}</SelectItem>
              <SelectItem value="pue">{copy.cobro.filterPue}</SelectItem>
              <SelectItem value="ppd">{copy.cobro.filterPpd}</SelectItem>
              <SelectItem value="pue_sin_cobro">
                {copy.cobro.filterPueSinCobro}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="invoices-filter-mes">{copy.month.filterLabel}</Label>
        <Select value={monthValue} onValueChange={onMonthChange}>
          <SelectTrigger
            id="invoices-filter-mes"
            className="w-full"
            aria-label={copy.month.filterLabel}
          >
            <SelectValue placeholder={copy.month.filterLabel} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{copy.month.filterAll}</SelectItem>
            <SelectItem value={currentMonthKey}>
              {formatMonthLabel(currentMonthKey)}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
    </ListingFilterPanel>
  );
}
