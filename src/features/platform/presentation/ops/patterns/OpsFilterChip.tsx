import { OpsBadge } from "../ui/OpsBadge";

export interface OpsFilterChipProps {
  label: string;
  onClear: () => void;
  /** aria-label del botón × (anuncia el clear). */
  clearAriaLabel: string;
}

/**
 * Chip clearable de filtros activos (Badge muted + ×).
 */
export function OpsFilterChip({ label, onClear, clearAriaLabel }: OpsFilterChipProps) {
  return (
    <OpsBadge tone="muted">
      {label}
      <button
        type="button"
        className="ml-1 opacity-70 hover:opacity-100"
        aria-label={clearAriaLabel}
        onClick={onClear}
      >
        ×
      </button>
    </OpsBadge>
  );
}
