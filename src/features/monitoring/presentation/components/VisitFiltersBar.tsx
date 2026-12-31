import { useState } from "react";
import { Button } from "@shared/ui/button";
import { preventCloseIfDateCalendar } from "@shared/ui/form";
import { Popover, PopoverContent, PopoverTrigger } from "@shared/ui/popover";
import type { GeofenceVisitFilterOptions } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { focusVisitDateError } from "../utils/focusVisitDateError";
import {
  formatVisitRange,
  resolveVisitRange,
  visitRangeErrors,
  type VisitFilters,
  type VisitRangeErrors,
} from "../utils/visitFilters";
import { VisitDateFields } from "./VisitDateFields";
import {
  VISIT_PERIOD_GROUP_CLASS,
  VisitPeriodButton,
  VisitQuickPeriods,
} from "./VisitPeriodField";
import { VisitSelects } from "./VisitSelects";

const copy = monitoringCopy.visits.filters;
const DATE_ID = "visits-date";

export interface VisitFiltersProps {
  readonly filters: VisitFilters;
  readonly options: GeofenceVisitFilterOptions;
  readonly isLoadingOptions: boolean;
  readonly today: string;
  readonly onChange: (filters: VisitFilters) => void;
}

function CustomPeriod({ filters, today, onChange }: VisitFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState({ from: "", to: "" });
  const [errors, setErrors] = useState<VisitRangeErrors | null>(null);

  const apply = () => {
    const found = visitRangeErrors(draft, today);
    setErrors(found);
    if (found) {
      focusVisitDateError(DATE_ID, found);
      return;
    }
    onChange({ ...filters, period: { kind: "custom", ...draft } });
    setIsOpen(false);
  };

  return (
    <Popover
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (!open) return;
        setDraft(resolveVisitRange(filters.period, today));
        setErrors(null);
      }}
    >
      <PopoverTrigger asChild>
        <VisitPeriodButton
          pressed={filters.period.kind === "custom"}
          className="data-[state=open]:bg-accent"
        >
          {copy.custom}
        </VisitPeriodButton>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[24rem] space-y-4"
        collisionPadding={24}
        aria-label={copy.custom}
        onPointerDownOutside={preventCloseIfDateCalendar}
        onFocusOutside={preventCloseIfDateCalendar}
      >
        <VisitDateFields
          idPrefix={DATE_ID}
          value={draft}
          errors={errors}
          today={today}
          onChange={(value) => {
            setDraft(value);
            setErrors(null);
          }}
          className="grid-cols-2"
        />
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          {/* El cuadro tapa la ayuda de los filtros. */}
          <p className="text-xs leading-4 text-muted-foreground">
            {copy.periodHelp}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsOpen(false)}
            >
              {copy.cancel}
            </Button>
            <Button type="button" size="sm" onClick={apply}>
              {copy.apply}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Filtros de escritorio y tableta: cada cambio se consulta al momento. */
export function VisitFiltersBar(props: VisitFiltersProps) {
  const { filters, options, isLoadingOptions, onChange } = props;
  const { period } = filters;
  return (
    <div className="flex flex-wrap items-start gap-3" data-testid="visits-filters">
      <VisitSelects
        idPrefix="visits"
        value={filters}
        options={options}
        isLoading={isLoadingOptions}
        onChange={(change) => onChange({ ...filters, ...change })}
      />
      <div role="group" aria-labelledby="visits-period">
        <span
          id="visits-period"
          className="mb-1 block text-xs font-medium leading-4"
        >
          {copy.period}
        </span>
        <div className={VISIT_PERIOD_GROUP_CLASS}>
          <VisitQuickPeriods
            period={period.kind}
            onSelect={(kind) => onChange({ ...filters, period: { kind } })}
          />
          <CustomPeriod {...props} />
        </div>
        <p className="mt-1 text-xs leading-4 tabular-nums text-muted-foreground">
          {period.kind === "custom" ? `${formatVisitRange(period)} · ` : null}
          {copy.periodHelp}
        </p>
      </div>
    </div>
  );
}
