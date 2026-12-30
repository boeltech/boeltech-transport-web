import { useMemo, useState } from "react";
import { SettingsPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Skeleton } from "@shared/ui/skeleton";
import { useToast } from "@shared/hooks";
import {
  useGpsAlertSettings,
  useGpsTrackingEntitlement,
  useUpdateGpsAlertSettings,
} from "../../application";
import {
  AVAILABLE_GPS_ALERT_TYPES,
  type GpsAlertSetting,
  type GpsAlertSettingsUpdateItem,
  type GpsAlertTypeCode,
} from "../../domain";
import { AlertSettingsCard } from "../components/AlertSettingsCard";
import { monitoringCopy } from "../copy/monitoringCopy";
import { isModuleNotEntitledError } from "../utils/isModuleNotEntitledError";

type DraftMap = Record<
  GpsAlertTypeCode,
  { enabled: boolean; thresholdValue: number | null }
>;

function toDraft(settings: GpsAlertSetting[]): DraftMap {
  const draft = {} as DraftMap;
  for (const s of settings) {
    draft[s.alertType] = {
      enabled: s.enabled,
      thresholdValue: s.thresholdValue,
    };
  }
  return draft;
}

export function AlertSettingsPage() {
  const copy = monitoringCopy.alertSettings;
  const { success, error } = useToast();
  const entitlement = useGpsTrackingEntitlement();
  const query = useGpsAlertSettings({ enabled: entitlement.canUseModule });
  const update = useUpdateGpsAlertSettings({
    onSuccess: () => success(copy.saved),
    onError: (err) => error(err.message || copy.errorGeneric),
  });
  const notEntitled =
    query.isError && isModuleNotEntitledError(query.error);

  // Lo que no se muestra tampoco se guarda.
  const settings = useMemo(
    () =>
      (query.data?.settings ?? []).filter((s) =>
        AVAILABLE_GPS_ALERT_TYPES.includes(s.alertType),
      ),
    [query.data?.settings],
  );
  const baseline = useMemo(
    () => (settings.length > 0 ? toDraft(settings) : null),
    [settings],
  );
  const [dirty, setDirty] = useState<DraftMap | null>(null);
  const [baselineKey, setBaselineKey] = useState<GpsAlertSetting[] | null>(
    null,
  );

  if (settings !== baselineKey) {
    setBaselineKey(settings);
    setDirty(null);
  }

  const draft = dirty ?? baseline;

  const payload = useMemo((): GpsAlertSettingsUpdateItem[] | null => {
    if (!draft || settings.length === 0) return null;
    return settings.map((s) => ({
      alertType: s.alertType,
      enabled: draft[s.alertType]?.enabled ?? s.enabled,
      thresholdValue:
        draft[s.alertType]?.thresholdValue ?? s.thresholdValue,
    }));
  }, [draft, settings]);

  const handleSave = () => {
    if (!payload) return;
    update.mutate(payload);
  };

  return (
    <SettingsPageShell
      title={copy.title}
      description={copy.description}
      hideSidebar
      headerSlot={
        notEntitled ? null : (
          <Button
            type="button"
            onClick={handleSave}
            disabled={!payload || update.isPending || query.isLoading}
          >
            {update.isPending ? copy.saving : copy.save}
          </Button>
        )
      }
    >
      {notEntitled ? (
        <Alert variant="destructive" data-testid="gps-settings-not-entitled">
          <AlertTitle>{copy.errorNotEntitled}</AlertTitle>
        </Alert>
      ) : null}

      {!notEntitled && query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : null}

      {!notEntitled && query.isError ? (
        <Alert variant="destructive">
          <AlertTitle>{copy.loadError}</AlertTitle>
          <AlertDescription className="flex items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void query.refetch()}
            >
              {copy.retry}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {!notEntitled && draft && settings.length > 0 ? (
        <div className="space-y-4" data-testid="alert-settings-list">
          {settings.map((setting) => (
            <AlertSettingsCard
              key={setting.alertType}
              setting={setting}
              enabled={draft[setting.alertType]?.enabled ?? setting.enabled}
              thresholdValue={
                draft[setting.alertType]?.thresholdValue ??
                setting.thresholdValue
              }
              disabled={update.isPending}
              onEnabledChange={(enabled) => {
                setDirty((prev) => {
                  const base = prev ?? draft;
                  return {
                    ...base,
                    [setting.alertType]: {
                      ...base[setting.alertType],
                      enabled,
                    },
                  };
                });
              }}
              onThresholdChange={(thresholdValue) => {
                setDirty((prev) => {
                  const base = prev ?? draft;
                  return {
                    ...base,
                    [setting.alertType]: {
                      ...base[setting.alertType],
                      thresholdValue,
                    },
                  };
                });
              }}
            />
          ))}
        </div>
      ) : null}
    </SettingsPageShell>
  );
}

export default AlertSettingsPage;
