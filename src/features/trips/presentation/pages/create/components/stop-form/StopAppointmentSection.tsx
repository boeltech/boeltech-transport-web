import { Calendar } from "lucide-react";
import { Controller, useWatch, type Control, type UseFormSetValue } from "react-hook-form";

import { Button } from "@shared/ui/button";
import {
  DateTimeField,
  FormFieldShell,
  getFieldErrorAriaProps,
  TRIP_SCHEDULE_DEFAULT_TIME,
} from "@shared/ui/form";

import { StopTimeNotice } from "../../../../components/trip-tracking/StopTimeNotice";
import { appointmentCopy as copy } from "../../../../copy/tripDetail/appointmentCopy";
import {
  appointmentFromFormValues,
  formatAppointment,
  isAppointmentToInvalid,
} from "../../../../helpers/stopAppointmentDisplay";
import type { StopDialogFormValues } from "../stopDialogAddressMapper";

export const STOP_APPOINTMENT_FROM_ID = "stop-appointmentFrom";
export const STOP_APPOINTMENT_TO_ID = "stop-appointmentTo";
const HELP_ID = "stop-appointment-help";
const TITLE_ID = "stop-appointment-title";

/** La hoja es angosta: la hora cede lugar para que la fecha se lea completa. */
const FIELD_CLASS = "md:[&_input]:w-[124px] [&_input]:scroll-my-3";

/**
 * Elegir el día propone una hora. En celular el campo de hora queda debajo y podría
 * taparlo el pie: se trae a la vista para que nadie guarde una hora que no vio.
 */
function revealProposedTime(fieldId: string, previous: string, next: string) {
  if (!next || next.slice(0, 10) === previous.slice(0, 10)) return;
  requestAnimationFrame(() => {
    document
      .getElementById(`${fieldId}-time`)
      ?.scrollIntoView({ block: "nearest" });
  });
}

type StopFormControl = {
  control: Control<StopDialogFormValues>;
  setValue: UseFormSetValue<StopDialogFormValues>;
};

function useAppointmentValues(control: Control<StopDialogFormValues>) {
  const appointmentFrom = useWatch({ control, name: "appointmentFrom" });
  const appointmentTo = useWatch({ control, name: "appointmentTo" });
  return { appointmentFrom, appointmentTo };
}

/** Aviso que no bloquea; compara con «A», o con «De» si no hay «A». */
function EstimatedAfterAppointment({ control }: Pick<StopFormControl, "control">) {
  const { appointmentFrom, appointmentTo } = useAppointmentValues(control);
  const estimatedArrival = useWatch({ control, name: "estimatedArrival" });
  const due = appointmentTo || appointmentFrom;
  if (!due || !estimatedArrival || estimatedArrival <= due) return null;
  return <StopTimeNotice role="note">{copy.estimatedAfter}</StopTimeNotice>;
}

function AppointmentRow({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 text-sm tabular-nums text-muted-foreground">
      <Calendar className="h-4 w-4 shrink-0" aria-hidden />
      {text}
    </p>
  );
}

export function StopAppointmentSection({
  control,
  setValue,
  isOrigin,
  locked,
}: StopFormControl & {
  isOrigin: boolean;
  /** La llegada ya está registrada: se lee, no se cambia. */
  locked: boolean;
}) {
  const values = useAppointmentValues(control);
  const appointment = appointmentFromFormValues(values);
  if (locked && !appointment) return null;

  const toInvalid = isAppointmentToInvalid(values);

  return (
    <>
      {isOrigin ? null : <EstimatedAfterAppointment control={control} />}
      <section
        aria-labelledby={TITLE_ID}
        className="space-y-3 border-t border-border pt-4"
        data-testid="stop-appointment"
      >
        <h4
          id={TITLE_ID}
          className="flex items-center gap-2 text-sm font-medium text-foreground"
        >
          <Calendar className="h-4 w-4 text-muted-foreground" aria-hidden />
          {copy.section}
        </h4>
        {locked && appointment ? (
          <div className="space-y-1 text-sm text-muted-foreground">
            <AppointmentRow text={copy.window(formatAppointment(appointment))} />
            <p>{copy.locked}</p>
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <Controller
                name="appointmentFrom"
                control={control}
                render={({ field, fieldState }) => {
                  const error = fieldState.error?.message;
                  return (
                    <FormFieldShell
                      fieldId={STOP_APPOINTMENT_FROM_ID}
                      label={copy.from}
                      errorMessage={error}
                    >
                      <DateTimeField
                        id={STOP_APPOINTMENT_FROM_ID}
                        name={field.name}
                        value={field.value ? field.value.slice(0, 16) : ""}
                        onChange={(next) => {
                          revealProposedTime(
                            STOP_APPOINTMENT_FROM_ID,
                            field.value ?? "",
                            next,
                          );
                          field.onChange(next ? `${next}:00` : "");
                          // Sin «De» no hay cita.
                          if (!next) {
                            setValue("appointmentTo", "", { shouldDirty: true });
                          }
                        }}
                        onBlur={field.onBlur}
                        error={Boolean(error)}
                        defaultTimeOnDateSelect={TRIP_SCHEDULE_DEFAULT_TIME}
                        showMexicoCaption={false}
                        className={FIELD_CLASS}
                        {...getFieldErrorAriaProps(
                          STOP_APPOINTMENT_FROM_ID,
                          error,
                        )}
                        aria-describedby={
                          error ? `${STOP_APPOINTMENT_FROM_ID}-error` : HELP_ID
                        }
                      />
                    </FormFieldShell>
                  );
                }}
              />
              <Controller
                name="appointmentTo"
                control={control}
                render={({ field, fieldState }) => {
                  const error = toInvalid
                    ? copy.toBeforeFrom
                    : fieldState.error?.message;
                  return (
                    <FormFieldShell
                      fieldId={STOP_APPOINTMENT_TO_ID}
                      label={copy.to}
                      errorMessage={error}
                    >
                      <DateTimeField
                        id={STOP_APPOINTMENT_TO_ID}
                        name={field.name}
                        value={field.value ? field.value.slice(0, 16) : ""}
                        onChange={(next) => {
                          revealProposedTime(
                            STOP_APPOINTMENT_TO_ID,
                            field.value ?? "",
                            next,
                          );
                          field.onChange(next ? `${next}:00` : "");
                        }}
                        onBlur={field.onBlur}
                        error={Boolean(error)}
                        disabled={!values.appointmentFrom}
                        min={values.appointmentFrom?.slice(0, 10)}
                        defaultTimeOnDateSelect={TRIP_SCHEDULE_DEFAULT_TIME}
                        showMexicoCaption={false}
                        className={FIELD_CLASS}
                        {...getFieldErrorAriaProps(STOP_APPOINTMENT_TO_ID, error)}
                        aria-describedby={
                          error ? `${STOP_APPOINTMENT_TO_ID}-error` : HELP_ID
                        }
                      />
                    </FormFieldShell>
                  );
                }}
              />
            </div>
            <p id={HELP_ID} className="text-xs text-muted-foreground">
              {isOrigin ? copy.helpOrigin : copy.help}
            </p>
          </>
        )}
      </section>
    </>
  );
}

/** El domicilio cambió y la parada tiene cita: la persona decide si sigue. */
export function StopAppointmentReviewCard({
  control,
  setValue,
  onKeep,
}: StopFormControl & { onKeep: () => void }) {
  const appointment = appointmentFromFormValues(useAppointmentValues(control));
  if (!appointment) return null;
  return (
    <div
      className="space-y-3 rounded-lg border border-border bg-card p-3"
      role="group"
      aria-labelledby="stop-appointment-review"
      data-testid="stop-appointment-review"
    >
      <div className="space-y-1">
        <p
          id="stop-appointment-review"
          className="text-sm font-medium text-foreground"
        >
          {copy.addressChanged.title}
        </p>
        <AppointmentRow text={copy.window(formatAppointment(appointment))} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-11 sm:h-8"
          onClick={() => {
            setValue("appointmentFrom", "", { shouldDirty: true });
            setValue("appointmentTo", "", { shouldDirty: true });
          }}
        >
          {copy.addressChanged.remove}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-11 sm:h-8"
          onClick={onKeep}
        >
          {copy.addressChanged.keep}
        </Button>
      </div>
    </div>
  );
}
