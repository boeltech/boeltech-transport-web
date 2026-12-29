import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import { EntityListTable } from "@shared/ui/table";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  useProfitabilityTrips,
  type MarginAnalysisDimension,
} from "@features/finance/application";
import type {
  ProfitabilityScope,
  ProfitabilityTripItem,
  ProfitabilityTripsFilters,
} from "@features/finance/domain";
import { shouldShowMissingCommissionChip } from "@features/finance/domain";
import { financeCopy } from "../copy";
import {
  tripDisplayCost,
  tripDisplayMargin,
  tripsUseOperationalBasis,
} from "../utils/operationalMarginDisplay";
import { formatKm } from "../utils/profitabilityCostView";
import { filterTripsForExpandedGroup } from "../utils/profitabilityExpandTripsFilters";
import { showsMarginForScope } from "../utils/profitabilityScopeHelpers";
import {
  TripCodeLink,
  buildCostTripColumns,
  buildLegacyTripColumns,
  tripKmRemark,
  tripRemarks,
} from "./profitabilityTripColumns";
import { PANEL_TABLE, PanelList, PanelListItem } from "./profitabilityPanelParts";

const copy = financeCopy.profitability;
const tripsCopy = copy.groupPanel.trips;

/** Celular: un renglón por viaje, con el margen a la derecha (lámina A7). */
function TripList({
  rows,
  dimension,
  scope,
  returnTo,
}: {
  rows: readonly ProfitabilityTripItem[];
  dimension: MarginAnalysisDimension;
  scope: ProfitabilityScope;
  returnTo: string;
}) {
  return (
    <PanelList>
      {rows.map((row) => {
        const km =
          row.km?.value == null ? null : tripsCopy.kmValue(formatKm(row.km.value));
        const context = [
          dimension === "route" ? null : row.route?.shortLabel,
          dimension === "vehicle" ? null : row.vehicleUnitNumber,
          dimension === "vehicle" || dimension === "route" ? km : null,
          dimension === "vehicle" || dimension === "route"
            ? tripKmRemark(row)
            : null,
          ...tripRemarks(row, scope),
          shouldShowMissingCommissionChip(row)
            ? copy.missingCommissionChip
            : null,
        ].filter(Boolean);
        return (
          <PanelListItem
            key={row.tripId || row.tripCode}
            title={
              <TripCodeLink
                tripId={row.tripId}
                tripCode={row.tripCode}
                returnTo={returnTo}
              />
            }
            amount={tripDisplayMargin(row, true)}
            lines={[
              context.join(" · "),
              [
                tripsCopy.revenueLine(formatMxCurrency(row.revenue)),
                tripsCopy.costLine(formatMxCurrency(tripDisplayCost(row, true))),
              ].join(" · "),
            ]}
          />
        );
      })}
    </PanelList>
  );
}

/** Viajes de un grupo abierto. */
export function ProfitabilityTripsSection({
  dimension,
  groupKey,
  groupName,
  groupTrips,
  filters,
  scope,
  lossOnly,
  compact,
  queriesEnabled,
}: {
  dimension: MarginAnalysisDimension;
  groupKey: string;
  groupName: string;
  /** Viajes del grupo, para «3 de 14» con «Con pérdida» activo. */
  groupTrips: number;
  filters: ProfitabilityTripsFilters;
  scope: ProfitabilityScope;
  lossOnly: boolean;
  compact: boolean;
  queriesEnabled: boolean;
}) {
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const { data, isLoading, isError, refetch } = useProfitabilityTrips(filters, {
    enabled: queriesEnabled,
  });

  const received = data?.data.length ?? 0;
  const total = data?.pagination.total ?? 0;
  const operational = tripsUseOperationalBasis(data);
  const costLayout =
    operational &&
    showsMarginForScope(scope) &&
    data?.data.every((row) => row.route != null) === true;

  const rows = useMemo(() => {
    const group = filterTripsForExpandedGroup(
      dimension,
      groupKey,
      data?.data ?? [],
    );
    // Completos se leen por fecha; recortados, en el orden que dice el aviso.
    return costLayout && total <= received
      ? [...group].sort((a, b) =>
          a.scheduledDeparture.localeCompare(b.scheduledDeparture),
        )
      : group;
  }, [costLayout, data?.data, dimension, groupKey, received, total]);

  const isRoute = dimension === "route";
  const title = lossOnly
    ? tripsCopy.titleLoss(
        isRoute ? tripsCopy.thisRoute : groupName,
        total,
        groupTrips,
      )
    : isRoute
      ? tripsCopy.titleRoute
      : tripsCopy.title(groupName);

  if (isLoading) {
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </div>
    );
  }

  // Si falla una recarga, los viajes ya visibles se quedan.
  if (isError && !data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
        <p className="text-destructive">{copy.masterDetail.detailError}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-11 sm:h-8"
          onClick={() => {
            void refetch();
          }}
        >
          {copy.error.retry}
        </Button>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {lossOnly
          ? copy.masterDetail.detailEmptyLoss
          : copy.masterDetail.detailEmpty}
      </p>
    );
  }

  // Si el filtro local quitó renglones (API anterior), `total` no es el del grupo.
  const isTruncated = total > received && rows.length === received;
  const truncatedNote = !showsMarginForScope(scope)
    ? copy.masterDetail.truncatedRecent
    : lossOnly
      ? copy.masterDetail.truncatedLoss
      : copy.masterDetail.truncated;

  const showsKm = dimension === "vehicle" || isRoute;
  const notes = costLayout
    ? [
        showsKm && rows.some((row) => row.km?.status === "estimated")
          ? tripsCopy.estimatedNote
          : null,
        showsKm && rows.some((row) => row.km?.status === "to_review")
          ? tripsCopy.toReviewNote
          : null,
        isRoute && rows.some((row) => row.isFalseTrip)
          ? tripsCopy.falseTripNote
          : null,
      ].filter(Boolean)
    : [];

  return (
    <section>
      <h4 className="text-sm font-semibold">{title}</h4>
      {isTruncated ? (
        <p role="status" className="pt-1 text-xs text-muted-foreground">
          {truncatedNote(received, total)}
        </p>
      ) : null}
      {costLayout && compact ? (
        <TripList
          rows={rows}
          dimension={dimension}
          scope={scope}
          returnTo={returnTo}
        />
      ) : (
        <EntityListTable
          framed={false}
          density="compact"
          className={PANEL_TABLE}
          columns={
            costLayout
              ? buildCostTripColumns({ dimension, scope, returnTo })
              : buildLegacyTripColumns(dimension, scope, operational, returnTo)
          }
          rows={rows}
          getRowId={(row) => row.tripId || row.tripCode}
          aria-label={title}
        />
      )}
      {notes.map((note) => (
        <p key={note} className="pt-2 text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </section>
  );
}
