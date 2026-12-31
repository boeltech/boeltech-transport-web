import { useState } from "react";
import { Button } from "@shared/ui/button";
import { preventCloseIfDateCalendar } from "@shared/ui/form";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@shared/ui/sheet";
import { monitoringCopy } from "../copy/monitoringCopy";
import { focusVisitDateError } from "../utils/focusVisitDateError";
import {
  DEFAULT_VISIT_FILTERS,
  resolveVisitRange,
  visitRangeErrors,
  type VisitRangeErrors,
} from "../utils/visitFilters";
import type { VisitFiltersProps } from "./VisitFiltersBar";
import { VisitDateFields } from "./VisitDateFields";
import {
  VISIT_PERIOD_GROUP_CLASS,
  VisitPeriodButton,
  VisitQuickPeriods,
} from "./VisitPeriodField";
import { VisitSelects } from "./VisitSelects";

const copy = monitoringCopy.visits.filters;
const DATE_ID = "visits-panel-date";

/** Se monta al abrir: lo elegido no se consulta hasta «Aplicar». */
function FiltersForm({
  filters,
  options,
  isLoadingOptions,
  today,
  onChange,
}: VisitFiltersProps) {
  const [draft, setDraft] = useState(filters);
  const [errors, setErrors] = useState<VisitRangeErrors | null>(null);
  const { period } = draft;

  const apply = () => {
    const found =
      period.kind === "custom" ? visitRangeErrors(period, today) : null;
    setErrors(found);
    if (found) focusVisitDateError(DATE_ID, found);
    else onChange(draft);
  };

  return (
    <>
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 pb-4 pt-2">
        <VisitSelects
          idPrefix="visits-panel"
          value={draft}
          options={options}
          isLoading={isLoadingOptions}
          onChange={(change) => setDraft({ ...draft, ...change })}
        />
        <div role="group" aria-labelledby="visits-panel-period">
          <span
            id="visits-panel-period"
            className="mb-1 block text-sm font-medium leading-5"
          >
            {copy.period}
          </span>
          <div className={VISIT_PERIOD_GROUP_CLASS}>
            <VisitQuickPeriods
              period={period.kind}
              onSelect={(kind) => {
                setDraft({ ...draft, period: { kind } });
                setErrors(null);
              }}
            />
            <VisitPeriodButton
              pressed={period.kind === "custom"}
              onClick={() =>
                setDraft({
                  ...draft,
                  period: {
                    kind: "custom",
                    ...resolveVisitRange(period, today),
                  },
                })
              }
            >
              {copy.custom}
            </VisitPeriodButton>
          </div>
          <p className="mt-1 text-xs leading-4 text-muted-foreground">
            {copy.periodHelp}
          </p>
        </div>
        {period.kind === "custom" ? (
          <VisitDateFields
            idPrefix={DATE_ID}
            value={period}
            errors={errors}
            today={today}
            onChange={(range) => {
              setDraft({ ...draft, period: { ...period, ...range } });
              setErrors(null);
            }}
          />
        ) : null}
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border px-4 py-3">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={() => onChange(DEFAULT_VISIT_FILTERS)}
        >
          {copy.clear}
        </Button>
        <Button type="button" className="h-11" onClick={apply}>
          {copy.apply}
        </Button>
      </div>
    </>
  );
}

/** Filtros en celular: botón y panel inferior. */
export function VisitFiltersSheet(props: VisitFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-11 shrink-0">
          {copy.title}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        onPointerDownOutside={preventCloseIfDateCalendar}
        onInteractOutside={preventCloseIfDateCalendar}
        // El cierre del panel crece a 44 px para el dedo.
        className="flex max-h-[90dvh] flex-col gap-0 rounded-t-xl bg-card p-0 [&>button]:right-1.5 [&>button]:top-1.5 [&>button]:flex [&>button]:size-11 [&>button]:items-center [&>button]:justify-center"
        data-testid="visits-filters-panel"
      >
        <SheetTitle className="shrink-0 px-4 pb-1 pt-3.5">
          {copy.title}
        </SheetTitle>
        <FiltersForm
          {...props}
          onChange={(filters) => {
            props.onChange(filters);
            setIsOpen(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
