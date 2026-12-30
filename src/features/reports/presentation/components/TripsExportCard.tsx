import { useCallback, useMemo, useState } from "react";
import { TripStatus, TRIP_STATUS_LABELS, type TripStatusType } from "@features/trips";
import { Button } from "@shared/ui/button";
import { Card } from "@shared/ui/card";
import { DateField } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { reportsCopy } from "../copy/reportsCopy";
import { useCsvDownload } from "../hooks/useCsvDownload";
import { useExportTrips } from "../hooks/useExportTrips";
import type { TripExportFilters } from "../hooks/tripExportHelpers";
import { CsvDownloadButton } from "./CsvDownloadButton";
import { CsvDownloadFailure } from "./CsvDownloadFailure";

const copy = reportsCopy.exports.trips;
const filterCopy = reportsCopy.trips.filters;

export function TripsExportCard() {
  const [status, setStatus] = useState<TripStatusType | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");

  const filters = useMemo(
    (): TripExportFilters => ({
      status: status || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      search: search.trim() || undefined,
    }),
    [dateFrom, dateTo, search, status],
  );
  const hasFilters = Object.values(filters).some(Boolean);

  const exportTrips = useExportTrips();
  const prepare = useCallback(() => exportTrips(filters), [exportTrips, filters]);
  const download = useCsvDownload(JSON.stringify(filters), prepare);

  const clearFilters = () => {
    setStatus("");
    setDateFrom("");
    setDateTo("");
    setSearch("");
  };

  return (
    <Card role="region" aria-labelledby="reports-trips-heading">
      <div className="flex items-start justify-between gap-4 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 id="reports-trips-heading" className="text-base font-semibold">
            {copy.title}
          </h2>
          <p className="text-xs text-muted-foreground">{copy.description}</p>
        </div>
        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-11 shrink-0 sm:h-8"
            onClick={clearFilters}
          >
            {filterCopy.clearFilters}
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 items-end gap-3 px-4 pb-4 pt-1 sm:px-5 sm:pb-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_10rem_10rem_auto]">
        <div className="col-span-2 space-y-1.5 md:col-span-1">
          <Label htmlFor="trip-export-search" className="text-xs">
            {filterCopy.search}
          </Label>
          <Input
            id="trip-export-search"
            className="h-11 sm:h-9"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={filterCopy.searchPlaceholder}
          />
        </div>

        <div className="col-span-2 space-y-1.5 md:col-span-1">
          <Label htmlFor="trip-export-status" className="text-xs">
            {filterCopy.status}
          </Label>
          <Select
            value={status || "all"}
            onValueChange={(value) =>
              setStatus(value === "all" ? "" : (value as TripStatusType))
            }
          >
            <SelectTrigger id="trip-export-status" className="h-11 sm:h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{filterCopy.statusAll}</SelectItem>
              {Object.values(TripStatus).map((statusValue) => (
                <SelectItem key={statusValue} value={statusValue}>
                  {TRIP_STATUS_LABELS[statusValue]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="trip-export-date-from" className="text-xs">
            {filterCopy.dateFrom}
          </Label>
          <DateField
            id="trip-export-date-from"
            className="h-11 px-3 sm:h-9"
            value={dateFrom}
            onChange={setDateFrom}
          />
        </div>

        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="trip-export-date-to" className="text-xs">
            {filterCopy.dateTo}
          </Label>
          <DateField
            id="trip-export-date-to"
            className="h-11 px-3 sm:h-9"
            value={dateTo}
            onChange={setDateTo}
          />
        </div>

        <div className="col-span-2 flex items-center sm:h-9 xl:col-span-1">
          <CsvDownloadButton
            subject={copy.title}
            status={download.status}
            onClick={() => void download.start()}
          />
        </div>

        {download.status === "failed" ? (
          <div className="col-span-full">
            <CsvDownloadFailure />
          </div>
        ) : null}
        <div role="status" className="col-span-full empty:hidden">
          {download.status === "empty" ? (
            <p className="text-xs text-muted-foreground">{copy.empty}</p>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
