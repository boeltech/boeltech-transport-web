/**
 * Recortes del workbench Envíos (Tipo ± periodo de emisión).
 * Shell canónico: `ListingFilterPanel` (paridad `/vehicles`).
 */

import { Label } from "@shared/ui/label";
import { ListingDateRangeFilter, ListingFilterPanel } from "@shared/ui/listing";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import type {
  DispatchDocumentKindFilter,
  DispatchHowItSends,
} from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { FinanceDispatchDocumentKindFilter } from "./FinanceDispatchDocumentKindFilter";

const typeCopy = dispatchRunsCopy.workbench.typeFilter;
const howCopy = dispatchRunsCopy.workbench.howItSends;
const sentFilters = dispatchRunsCopy.workbench.sent.filters;

export interface FinanceDispatchListFiltersProps {
  documentKind: DispatchDocumentKindFilter;
  activePanelFilterCount: number;
  onDocumentKindChange: (value: DispatchDocumentKindFilter) => void;
  /** Por enviar: filtro Cómo sale (F0 D.4). */
  howItSends?: DispatchHowItSends | "all";
  onHowItSendsChange?: (value: DispatchHowItSends | "all") => void;
  /** Enviados: periodo de emisión dentro del mismo panel. */
  showDateRange?: boolean;
  dateFrom?: string;
  dateTo?: string;
  onApplyDateRange?: (fromDate: string, toDate: string) => void;
  onClearDateRange?: () => void;
}

export function FinanceDispatchListFilters({
  documentKind,
  activePanelFilterCount,
  onDocumentKindChange,
  howItSends,
  onHowItSendsChange,
  showDateRange = false,
  dateFrom = "",
  dateTo = "",
  onApplyDateRange,
  onClearDateRange,
}: FinanceDispatchListFiltersProps) {
  const showHow = Boolean(onHowItSendsChange);
  const cols =
    showDateRange || showHow ? "sm:grid-cols-2" : "sm:grid-cols-1";

  return (
    <ListingFilterPanel
      triggerLabel={typeCopy.showFilters}
      activeCount={activePanelFilterCount}
      contentClassName={cols}
    >
      <FinanceDispatchDocumentKindFilter
        value={documentKind}
        onChange={onDocumentKindChange}
      />

      {showHow && onHowItSendsChange ? (
        <div className="space-y-1.5">
          <Label htmlFor="dispatch-how-it-sends">{howCopy.filterLabel}</Label>
          <Select
            value={howItSends ?? "all"}
            onValueChange={(value) =>
              onHowItSendsChange(
                value === "auto" || value === "confirm" || value === "none"
                  ? value
                  : "all",
              )
            }
          >
            <SelectTrigger id="dispatch-how-it-sends" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{howCopy.filterAll}</SelectItem>
              <SelectItem value="auto">{howCopy.auto}</SelectItem>
              <SelectItem value="confirm">{howCopy.confirm}</SelectItem>
              <SelectItem value="none">{howCopy.none}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {showDateRange && onApplyDateRange && onClearDateRange ? (
        <div className="space-y-1.5">
          <Label>{sentFilters.dateRangeHeading}</Label>
          <ListingDateRangeFilter
            fromDate={dateFrom}
            toDate={dateTo}
            onApply={onApplyDateRange}
            onClear={onClearDateRange}
            heading={sentFilters.dateRangeHeading}
            placeholder={sentFilters.dateRangePlaceholder}
            idPrefix="dispatch-sent-date"
            triggerClassName="w-full"
          />
        </div>
      ) : null}
    </ListingFilterPanel>
  );
}
