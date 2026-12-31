/**
 * Sheet — Clonar viaje (Ola 1 F1).
 * POST /trips/:tripId/clone con fechas obligatorias en UX.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Copy } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { Label } from "@shared/ui/label";
import {
  FormValidationSummary,
  RHFDateTimeField,
} from "@shared/ui/form";
import { useOverlayMutationFeedback, useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import { formatGroupedWarningDescription } from "@shared/utils/overlayErrorFeedback";
import { localInputToUtcIso } from "@shared/utils/dateUtils";

import { useAuth } from "@features/auth";
import { useDriver } from "@features/drivers/application";
import {
  classifyVehicleDocumentationBlock,
  useVehicle,
} from "@features/vehicles/application";
import { useCloneTrip } from "@features/trips/application";
import {
  canAllowExpiredDocs,
  TRIP_CLONE_APPOINTMENTS_NOT_COPIED,
} from "@features/trips/domain";
import { cloneTripCopy } from "../copy/cloneTripCopy";
import { appointmentCopy } from "../copy/tripDetail/appointmentCopy";
import { classifyDriverDocumentationBlock } from "../pages/create/tripAssignmentDrivers";
import { tripScheduleDateTimeFieldProps } from "../scheduleDateTimeField";

const SHEET_CONTENT_CLASS =
  "flex h-full w-full flex-col overflow-hidden sm:max-w-md";
const SHEET_HEADER_CLASS = "shrink-0";
const SHEET_BODY_CLASS = "min-h-0 flex-1 space-y-4 overflow-y-auto py-2";
const SHEET_FOOTER_CLASS =
  "mt-auto shrink-0 flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end sm:space-x-2";

const copy = cloneTripCopy;

const cloneFormSchema = z
  .object({
    scheduledDeparture: z
      .string()
      .trim()
      .min(1, copy.validation.departureRequired),
    scheduledArrival: z
      .string()
      .trim()
      .min(1, copy.validation.arrivalRequired),
  })
  .refine(
    (data) => {
      if (!data.scheduledDeparture || !data.scheduledArrival) return true;
      return (
        localInputToUtcIso(data.scheduledArrival) >=
        localInputToUtcIso(data.scheduledDeparture)
      );
    },
    {
      message: copy.validation.arrivalAfterDeparture,
      path: ["scheduledArrival"],
    },
  );

type CloneFormValues = z.infer<typeof cloneFormSchema>;

export interface CloneTripSheetProps {
  tripId: string;
  tripCode: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Unidad y operador del viaje origen: dicen si hay documentación vencida. */
  vehicleId?: string;
  driverId?: string;
  /** Fechas del viaje origen (local input) para precargar el formulario. */
  defaultDepartureLocal?: string;
  defaultArrivalLocal?: string;
}

/**
 * La casilla solo aparece si el rol puede y algo está vencido. Sin respuesta de las consultas no
 * aparece y se puede clonar: el API rechaza con su motivo.
 */
function useHasExpiredDocs(vehicleId = "", driverId = ""): boolean {
  const { user } = useAuth();
  const allowed = canAllowExpiredDocs(user?.role);
  const { data: vehicle } = useVehicle(vehicleId, {
    enabled: allowed && !!vehicleId,
  });
  const { data: driver } = useDriver(driverId, {
    enabled: allowed && !!driverId,
  });
  if (!allowed) return false;

  const blocks = [
    vehicle ? classifyVehicleDocumentationBlock(vehicle.documentation) : null,
    driver ? classifyDriverDocumentationBlock(driver) : null,
  ];
  return blocks.some((block) => block?.expiredDocsOverridable === true);
}

function CloneTripSheetBody({
  tripId,
  onOpenChange,
  vehicleId,
  driverId,
  defaultDepartureLocal,
  defaultArrivalLocal,
}: Omit<CloneTripSheetProps, "open" | "tripCode">) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { submissionError, showOverlayError, clearOverlayError } =
    useOverlayMutationFeedback({
      errorTitle: copy.toast.error,
      seeInlineCopy: copy.toast.overlayErrorSeeInline,
      toast,
    });
  const scheduleFieldProps = tripScheduleDateTimeFieldProps(copy.preset);

  const form = useForm<CloneFormValues>({
    resolver: zodResolver(cloneFormSchema) as Resolver<CloneFormValues>,
    defaultValues: {
      scheduledDeparture: defaultDepartureLocal ?? "",
      scheduledArrival: defaultArrivalLocal ?? "",
    },
    mode: "onSubmit",
  });

  useEffect(() => {
    form.reset({
      scheduledDeparture: defaultDepartureLocal ?? "",
      scheduledArrival: defaultArrivalLocal ?? "",
    });
    clearOverlayError();
  }, [tripId, defaultDepartureLocal, defaultArrivalLocal, form, clearOverlayError]);

  const mutation = useCloneTrip();

  // El cuerpo se monta al abrir: la casilla siempre nace apagada.
  const [allowExpiredDocs, setAllowExpiredDocs] = useState(false);
  const hasExpiredDocs = useHasExpiredDocs(vehicleId, driverId);

  const onValid = async (values: CloneFormValues) => {
    clearOverlayError();
    try {
      const result = await mutation.mutateAsync({
        sourceTripId: tripId,
        input: {
          scheduledDeparture: localInputToUtcIso(values.scheduledDeparture),
          scheduledArrival: localInputToUtcIso(values.scheduledArrival),
          ...(hasExpiredDocs && allowExpiredDocs
            ? { allowExpiredDocs: true as const }
            : {}),
        },
      });

      toast({
        title: copy.toast.successTitle,
        description: copy.toast.success(result.summary.tripCode),
        variant: "success",
      });

      // D6: máx. 1 toast warning agrupado (no bucle N).
      const overlapWarnings = (result.warnings ?? []).filter(
        (w) => w.code !== TRIP_CLONE_APPOINTMENTS_NOT_COPIED,
      );
      if (overlapWarnings.length !== (result.warnings?.length ?? 0)) {
        toast({ title: appointmentCopy.notCopied, variant: "info" });
      }
      if (overlapWarnings.length > 0) {
        toast({
          title: copy.toast.overlapWarningTitle,
          description: formatGroupedWarningDescription(
            overlapWarnings.map((w) => w.message),
          ),
          variant: "warning",
        });
      }

      onOpenChange(false);
      navigate(`/trips/${result.trip.id}`);
    } catch (error) {
      showOverlayError(getErrorMessage(error));
    }
  };

  const summaryErrors = collectFieldErrorMessages(form.formState.errors);
  const isPending = mutation.isPending;

  return (
    <>
      <form
        id="clone-trip-form"
        className={SHEET_BODY_CLASS}
        onSubmit={form.handleSubmit(onValid)}
        noValidate
      >
        {submissionError ? (
          <Alert variant="destructive">
            <AlertTitle>{copy.toast.error}</AlertTitle>
            <AlertDescription className="select-text whitespace-pre-wrap break-words">
              {submissionError}
            </AlertDescription>
          </Alert>
        ) : null}

        {form.formState.isSubmitted && summaryErrors.length > 0 ? (
          <FormValidationSummary messages={summaryErrors} />
        ) : null}

        <RHFDateTimeField
          control={form.control}
          name="scheduledDeparture"
          fieldId="clone-scheduled-departure"
          label={copy.label.scheduledDeparture}
          required
          disabled={isPending}
          {...scheduleFieldProps}
        />

        <RHFDateTimeField
          control={form.control}
          name="scheduledArrival"
          fieldId="clone-scheduled-arrival"
          label={copy.label.scheduledArrival}
          required
          disabled={isPending}
          {...scheduleFieldProps}
        />

        {hasExpiredDocs ? (
          <div className="flex items-start gap-2">
            <Checkbox
              id="clone-allow-expired-docs"
              className="mt-0.5"
              checked={allowExpiredDocs}
              disabled={isPending}
              aria-describedby="clone-allow-expired-docs-hint"
              onCheckedChange={(checked) =>
                setAllowExpiredDocs(checked === true)
              }
            />
            <div className="space-y-1">
              <Label
                htmlFor="clone-allow-expired-docs"
                className="cursor-pointer text-sm font-normal"
              >
                {copy.label.allowExpiredDocs}
              </Label>
              <p
                id="clone-allow-expired-docs-hint"
                className="text-xs text-muted-foreground"
              >
                {copy.hint.allowExpiredDocs}
              </p>
            </div>
          </div>
        ) : null}
      </form>

      <SheetFooter className={SHEET_FOOTER_CLASS}>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={isPending}
        >
          {copy.action.cancel}
        </Button>
        <Button
          type="submit"
          form="clone-trip-form"
          disabled={isPending}
        >
          {isPending ? copy.action.submitting : copy.action.submit}
        </Button>
      </SheetFooter>
    </>
  );
}

export function CloneTripSheet({
  tripId,
  tripCode,
  open,
  onOpenChange,
  vehicleId,
  driverId,
  defaultDepartureLocal,
  defaultArrivalLocal,
}: CloneTripSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={SHEET_CONTENT_CLASS}
        side="right"
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className={SHEET_HEADER_CLASS}>
          <SheetTitle className="inline-flex items-center gap-2">
            <Copy className="h-5 w-5 shrink-0" />
            {copy.sheet.title}
          </SheetTitle>
          <SheetDescription>
            {copy.sheet.description(tripCode)}
          </SheetDescription>
        </SheetHeader>
        {open ? (
          <CloneTripSheetBody
            key={tripId}
            tripId={tripId}
            onOpenChange={onOpenChange}
            vehicleId={vehicleId}
            driverId={driverId}
            defaultDepartureLocal={defaultDepartureLocal}
            defaultArrivalLocal={defaultArrivalLocal}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
