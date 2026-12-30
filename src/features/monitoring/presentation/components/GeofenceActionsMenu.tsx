import { MoreHorizontal } from "lucide-react";
import { Button } from "@shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { monitoringCopy } from "../copy/monitoringCopy";

const copy = monitoringCopy.geofences;

/** «Más» de la ficha: «Eliminar» nunca está a la vista. */
export function GeofenceActionsMenu({
  geofenceId,
  onRemove,
}: {
  readonly geofenceId: string;
  readonly onRemove: () => void;
}) {
  return (
    // Sin modal: el diálogo que abre no hereda la página bloqueada.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={copy.more}
          className="size-7 shrink-0 text-muted-foreground"
          data-geofence-menu={geofenceId}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={onRemove}
        >
          {copy.remove.action}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
