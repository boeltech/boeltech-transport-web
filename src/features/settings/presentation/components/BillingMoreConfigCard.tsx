/**
 * Atajos laterales «Más configuración» (DF1 layout).
 */

import { memo } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

import { usePermissions } from "@shared/permissions";

import { useBillingServiceConcepts } from "../../application/hooks";
import { billingSettingsCopy } from "../copy/billingSettingsCopy";
import { SETTINGS_GENERAL_PATH } from "./BillingReadinessCard";

const copy = billingSettingsCopy.more;
const serviceCopy = billingSettingsCopy.serviceConcepts;

export const BillingMoreConfigCard = memo(function BillingMoreConfigCard() {
  const { hasPermission } = usePermissions();
  const canReadServices = hasPermission("billing_service_concepts", "read");
  const canReadSchemes = hasPermission("settings", "read");
  const servicesQuery = useBillingServiceConcepts({ isActive: true });
  const total = canReadServices ? (servicesQuery.data?.length ?? 0) : 0;
  const isLoading = canReadServices && servicesQuery.isLoading;

  return (
    <section className="rounded-xl border bg-card text-card-foreground shadow-sm">
      <div className="space-y-1 p-5">
        <h3 className="text-sm font-semibold">{copy.title}</h3>
        <nav className="divide-y" aria-label={copy.title}>
          {canReadServices ? (
            <MoreLink
              to="/settings/billing/service-concepts"
              title={serviceCopy.title}
              description={
                isLoading
                  ? "…"
                  : total > 0
                    ? serviceCopy.count(total)
                    : serviceCopy.empty
              }
            />
          ) : null}
          {canReadSchemes ? (
            <MoreLink
              to="/settings/billing-schemes"
              title={copy.schemesTitle}
              description={copy.schemesDescription}
            />
          ) : null}
          <MoreLink
            to={SETTINGS_GENERAL_PATH}
            title={copy.identityTitle}
            description={copy.identityDescription}
          />
        </nav>
      </div>
    </section>
  );
});

function MoreLink({
  to,
  title,
  description,
}: {
  to: string;
  title: string;
  description: string;
}) {
  return (
    <Link
      to={to}
      className="flex items-start justify-between gap-2 py-3 text-sm transition-colors hover:text-foreground"
    >
      <span className="min-w-0">
        <span className="font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
      <ChevronRight
        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
        aria-hidden
      />
    </Link>
  );
}
