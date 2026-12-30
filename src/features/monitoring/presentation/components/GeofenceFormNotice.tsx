import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

/** Aviso ámbar. `alert`: algo impidió guardar; `note`: advertencia que siempre está. */
export function GeofenceFormNotice({
  role = "status",
  testId,
  action,
  children,
}: {
  readonly role?: "status" | "alert" | "note";
  readonly testId: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div
      role={role}
      className="flex gap-2 rounded-md border-l-4 border-l-warning bg-warning-soft py-2 pl-2.5 pr-3 text-xs leading-4 text-warning-soft-foreground"
      data-testid={testId}
    >
      <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 space-y-2 wrap-anywhere">
        <div className="space-y-1">{children}</div>
        {action}
      </div>
    </div>
  );
}
