import { usePermissions } from "@shared/permissions";
import { DetailPageShell } from "@shared/ui/page-shells/DetailPageShell";
import { MODULE_LIST_PATH_LABELS } from "@shared/utils/masterWayfinding";
import { FinanceExportsCard } from "../components/FinanceExportsCard";
import { ReportsLinksCard } from "../components/ReportsLinksCard";
import { TripsExportCard } from "../components/TripsExportCard";
import { getReportsLinks } from "../config/reportsHubCatalog";
import { reportsCopy } from "../copy/reportsCopy";

const REPORTS_LIST_PATH = "/reports";
const REPORTS_MODULE_LABEL =
  MODULE_LIST_PATH_LABELS[REPORTS_LIST_PATH] ?? "Reportes";

export function ReportsPage() {
  const { hasPermission } = usePermissions();
  const canReadFinance = hasPermission("finance", "read");
  const canExport = hasPermission("reports", "export");

  return (
    <DetailPageShell
      isLoading={false}
      header={{
        crumbs: [{ label: REPORTS_MODULE_LABEL }],
        title: reportsCopy.page.title,
        subtitle: canExport
          ? reportsCopy.page.description
          : reportsCopy.page.descriptionNoExport,
      }}
    >
      {canExport ? <TripsExportCard /> : null}
      {canExport && canReadFinance ? <FinanceExportsCard /> : null}
      <ReportsLinksCard
        items={getReportsLinks({ canReadFinance })}
        footnote={canExport ? undefined : reportsCopy.permissions.whoExports}
      />
    </DetailPageShell>
  );
}
