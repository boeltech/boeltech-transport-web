import { useId, useRef, useState } from "react";
import { useAuth } from "@features/auth";
import { useToast } from "@shared/hooks";
import { Button } from "@shared/ui/button";
import { useUpdateGpsAlertSettings } from "../../application";
import { monitoringCopy } from "../copy/monitoringCopy";
import { GeofenceFormNotice } from "./GeofenceFormNotice";

const copy = monitoringCopy.geofences.longStopOffer;

function readDismissed(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) === "true";
  } catch {
    return false;
  }
}

function writeDismissed(storageKey: string): void {
  try {
    window.localStorage.setItem(storageKey, "true");
  } catch {
    // Sin almacenamiento se oculta solo mientras la página siga abierta.
  }
}

export interface LongStopOfferProps {
  readonly thresholdMinutes: number;
  /** Solo un administrador cambia alertas; a los demás se les dice a quién pedirlo. */
  readonly canTurnOn: boolean;
  /** Se cerró con el foco dentro: hay que darle otro lugar. */
  readonly onClosed: () => void;
}

/** Ofrece encender «Parada prolongada». Nunca se enciende sola. */
export function LongStopOffer({
  thresholdMinutes,
  canTurnOn,
  onClosed,
}: LongStopOfferProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const titleId = useId();
  const rootRef = useRef<HTMLElement | null>(null);
  const storageKey = `gps.long-stop-offer.${user?.tenant?.id ?? ""}.${user?.id ?? ""}.dismissed`;
  const [isHidden, setIsHidden] = useState(false);

  const moveFocus = () => {
    const active = document.activeElement;
    // Al deshabilitarse, el botón puede haber soltado el foco.
    if (active === document.body || rootRef.current?.contains(active)) onClosed();
  };
  const update = useUpdateGpsAlertSettings({
    onSuccess: () => {
      toast({ title: copy.turnedOn, variant: "success" });
      moveFocus();
    },
    onError: () =>
      toast({
        title: monitoringCopy.alertSettings.errorGeneric,
        variant: "destructive",
      }),
  });

  if (canTurnOn && (isHidden || readDismissed(storageKey))) return null;

  return (
    <section
      ref={rootRef}
      aria-labelledby={titleId}
      className="flex flex-col gap-2 border-b border-border px-4 py-3"
      data-testid="long-stop-offer"
    >
      <h2 id={titleId} className="text-sm font-semibold leading-5">
        {copy.title}
      </h2>
      <p className="text-xs leading-4 text-muted-foreground">
        {copy.body(thresholdMinutes)}
      </p>
      <GeofenceFormNotice role="note" testId="long-stop-offer-devices">
        <p>{monitoringCopy.alertSettings.longStopDevices}</p>
      </GeofenceFormNotice>
      {canTurnOn ? (
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={update.isPending}
            onClick={() =>
              update.mutate([
                {
                  alertType: "long_stop",
                  enabled: true,
                  thresholdValue: thresholdMinutes,
                },
              ])
            }
          >
            {copy.turnOn}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={update.isPending}
            onClick={() => {
              writeDismissed(storageKey);
              moveFocus();
              setIsHidden(true);
            }}
          >
            {copy.notNow}
          </Button>
        </div>
      ) : (
        <p className="text-xs leading-4">{copy.askAdmin}</p>
      )}
    </section>
  );
}
