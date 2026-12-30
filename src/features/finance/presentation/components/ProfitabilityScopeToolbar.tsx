import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import type { ProfitabilityScope } from "@features/finance/domain";
import { financeCopy } from "../copy";

const SCOPE_OPTIONS: ProfitabilityScope[] = [
  "operational",
  "with_in_progress",
  "pipeline",
  "cancelled",
  "all",
];

interface ProfitabilityScopeToolbarProps {
  scope: ProfitabilityScope;
  onScopeChange: (scope: ProfitabilityScope) => void;
}

export function ProfitabilityScopeToolbar({
  scope,
  onScopeChange,
}: ProfitabilityScopeToolbarProps) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
      <span className="text-xs font-medium text-muted-foreground">
        {financeCopy.profitability.scope.label}
      </span>
      <Select
        value={scope}
        onValueChange={(value) => onScopeChange(value as ProfitabilityScope)}
      >
        <SelectTrigger
          className="h-11 sm:h-9 sm:w-auto sm:min-w-32"
          aria-label={financeCopy.profitability.scope.label}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SCOPE_OPTIONS.map((option) => (
            <SelectItem key={option} value={option}>
              {financeCopy.profitability.scope[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
