import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Card } from "@shared/ui/card";
import { REPORTS_HUB_PATH } from "@shared/utils/reportsWayfinding";
import type { ReportsLinkDefinition } from "../config/reportsHubCatalog";
import { reportsCopy } from "../copy/reportsCopy";

interface ReportsLinksCardProps {
  items: readonly ReportsLinkDefinition[];
  /** Aviso al pie, p. ej. quién hace las descargas. */
  footnote?: string;
}

export function ReportsLinksCard({ items, footnote }: ReportsLinksCardProps) {
  return (
    <Card
      role="region"
      aria-labelledby="reports-links-heading"
      className="overflow-hidden"
    >
      <h2
        id="reports-links-heading"
        className="px-4 pb-3 pt-4 text-base font-semibold sm:px-5"
      >
        {reportsCopy.links.title}
      </h2>
      <ul className="divide-y divide-border border-t">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to={item.href}
              state={{ from: REPORTS_HUB_PATH }}
              className="grid min-h-11 grid-cols-[minmax(0,1fr)_1rem] items-center gap-4 px-4 py-2 text-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[13rem_minmax(0,1fr)_1rem] sm:px-5"
            >
              <span className="font-medium">{item.title}</span>
              <span className="hidden text-muted-foreground sm:block">
                {item.description}
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {footnote ? (
        <p className="border-t px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
          {footnote}
        </p>
      ) : null}
    </Card>
  );
}
