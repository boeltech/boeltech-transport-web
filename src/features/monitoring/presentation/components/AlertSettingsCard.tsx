import { Switch } from "@shared/ui/switch";
import { Label } from "@shared/ui/label";
import { Input } from "@shared/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import type { GpsAlertSetting } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import { GeofenceFormNotice } from "./GeofenceFormNotice";

const TYPE_COPY: Partial<
  Record<
    GpsAlertSetting["alertType"],
    { readonly title: string; readonly description: string; readonly unit: string }
  >
> = monitoringCopy.alertSettings.types;

export interface AlertSettingsCardProps {
  readonly setting: GpsAlertSetting;
  readonly enabled: boolean;
  readonly thresholdValue: number | null;
  readonly onEnabledChange: (enabled: boolean) => void;
  readonly onThresholdChange: (value: number | null) => void;
  readonly disabled?: boolean;
}

export function AlertSettingsCard({
  setting,
  enabled,
  thresholdValue,
  onEnabledChange,
  onThresholdChange,
  disabled = false,
}: AlertSettingsCardProps) {
  const copy = monitoringCopy.alertSettings;
  const typeCopy = TYPE_COPY[setting.alertType];

  return (
    <Card data-testid={`alert-settings-card-${setting.alertType}`}>
      <CardHeader className="pb-3 flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="text-base">{typeCopy?.title}</CardTitle>
          <CardDescription>{typeCopy?.description}</CardDescription>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Label
            htmlFor={`alert-enabled-${setting.alertType}`}
            className="text-xs text-muted-foreground"
          >
            {copy.enabledLabel}
          </Label>
          <Switch
            id={`alert-enabled-${setting.alertType}`}
            checked={enabled}
            disabled={disabled}
            onCheckedChange={onEnabledChange}
          />
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        {setting.alertType === "long_stop" ? (
          <GeofenceFormNotice role="note" testId="alert-settings-devices-notice">
            <p>{copy.longStopDevices}</p>
          </GeofenceFormNotice>
        ) : null}
        {setting.thresholdUnit != null ? (
          <div className="flex max-w-xs items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor={`alert-threshold-${setting.alertType}`}>
                {copy.thresholdLabel}
                {typeCopy?.unit ? ` (${typeCopy.unit})` : ""}
              </Label>
              <Input
                id={`alert-threshold-${setting.alertType}`}
                type="number"
                inputMode="numeric"
                value={thresholdValue ?? ""}
                disabled={disabled || !enabled}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    onThresholdChange(null);
                    return;
                  }
                  const n = Number(raw);
                  onThresholdChange(Number.isFinite(n) ? n : null);
                }}
              />
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
