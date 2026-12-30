import {
  useEffect,
  useRef,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Controller } from "react-hook-form";
import { Link } from "react-router-dom";
import { Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@shared/ui/button";
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";
import { FieldInlineError } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { geofencePath, type GeofenceTypeCode } from "../../domain";
import { monitoringCopy } from "../copy/monitoringCopy";
import type { GeofenceEditor } from "../hooks/useGeofenceEditor";
import {
  crossingText,
  GEOFENCE_RADIUS,
  parseCoordinates,
  parseRadius,
  stepRadius,
} from "../utils/geofenceForm";
import { GeofenceFormNotice } from "./GeofenceFormNotice";
import {
  GeofencePlaceSearch,
  type GeofencePlaceSearchHandle,
} from "./GeofencePlaceSearch";

const geofencesCopy = monitoringCopy.geofences;
const copy = geofencesCopy.form;
const HELP_CLASS = "text-xs leading-4 text-muted-foreground";
const SAVE = "data-geofence-save";
/** El radio del navegador se rellena de gris en oscuro y parece a medio marcar. */
const RADIO_CLASS =
  "[&_input]:appearance-none [&_input]:rounded-full [&_input]:border [&_input]:border-muted-foreground [&_input]:bg-card [&_input:checked]:border-primary [&_input:checked]:bg-primary [&_input:checked]:shadow-[inset_0_0_0_3px_var(--card)] [&_input]:forced-colors:appearance-auto";

const TYPE_OPTIONS = (["yard", "client"] as const).map((value) => ({
  value,
  title: geofencesCopy.type[value],
  hint: copy.typeHint[value],
}));

export interface GeofenceFormProps {
  readonly editor: GeofenceEditor;
  readonly onCancel: () => void;
  readonly onBackToList: () => void;
}

/** Formulario de crear y editar. Ocupa todo el panel; el pie queda siempre a la vista. */
export function GeofenceForm({
  editor,
  onCancel,
  onBackToList,
}: GeofenceFormProps) {
  const { form, session, values, crossing, isSaving, canSave } = editor;
  const { errors } = form.formState;
  const searchRef = useRef<GeofencePlaceSearchHandle | null>(null);
  const fieldsRef = useRef<HTMLDivElement | null>(null);
  const addressIssue = session?.addressIssue ?? null;
  const saveIssue = session?.saveIssue ?? null;
  const isStopped = saveIssue?.kind === "conflict" || saveIssue?.kind === "gone";

  // El foco entra en «Buscar lugar» y regresa ahí si el domicilio no se puede usar.
  useEffect(() => searchRef.current?.focus(), []);
  useEffect(() => {
    if (addressIssue) searchRef.current?.focus();
  }, [addressIssue]);
  useEffect(() => {
    if (isStopped && fieldsRef.current) fieldsRef.current.scrollTop = 0;
  }, [isStopped]);

  if (!session) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    editor.save();
  };

  const coordinates = form.register("coordinates");
  const handleCoordinatesBlur = (event: FocusEvent<HTMLInputElement>) => {
    void coordinates.onBlur(event);
    // Al ir directo a guardar lo resuelve `save`: primero se ve dónde quedó.
    const goesToSave = event.relatedTarget?.hasAttribute(SAVE);
    if (goesToSave && event.target.value.trim()) return;
    editor.commitCoordinates();
  };
  const handleCoordinatesKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    // Enter lleva el punto al mapa; no guarda algo que aún no se ve.
    event.preventDefault();
    editor.commitCoordinates();
  };

  const step = (direction: 1 | -1) =>
    editor.changeRadius(stepRadius(values.radius, direction));
  const handleRadiusKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(event.key === "ArrowUp" ? 1 : -1);
  };

  return (
    <form
      noValidate
      aria-label={
        session.base ? copy.editTitle(session.base.name) : geofencesCopy.create
      }
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col"
      data-testid="geofence-form"
    >
      <div
        ref={fieldsRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2.5"
      >
        {saveIssue?.kind === "conflict" ? (
          <GeofenceFormNotice
            role="alert"
            testId="geofence-conflict"
            action={
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-foreground"
                disabled={editor.isReloading}
                onClick={() => void editor.openCurrentVersion()}
              >
                {copy.seeCurrent}
              </Button>
            }
          >
            <p>{copy.conflict(saveIssue.person)}</p>
          </GeofenceFormNotice>
        ) : null}
        {saveIssue?.kind === "gone" ? (
          <GeofenceFormNotice
            role="alert"
            testId="geofence-gone"
            action={
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-foreground"
                onClick={onBackToList}
              >
                {geofencesCopy.backToList}
              </Button>
            }
          >
            <p>{geofencesCopy.missing}</p>
          </GeofenceFormNotice>
        ) : null}

        <GeofencePlaceSearch
          ref={searchRef}
          value={session.placeLabel}
          onSelect={editor.selectPlace}
          onClear={editor.clearPlace}
        />
        {addressIssue ? (
          <GeofenceFormNotice role="alert" testId="geofence-address-issue">
            {addressIssue.kind === "taken" ? (
              <p>
                {copy.addressTaken(addressIssue.name)}{" "}
                <Link
                  to={geofencePath(addressIssue.id)}
                  className="font-medium underline underline-offset-2"
                >
                  {copy.seeGeofence}
                </Link>
              </p>
            ) : (
              <p>{copy.addressInvalid}</p>
            )}
          </GeofenceFormNotice>
        ) : null}
        {session.pointNotice ? (
          <GeofenceFormNotice testId="geofence-point-notice">
            {session.pointNotice === "review" ? (
              <p>
                <strong className="font-semibold">
                  {copy.reviewPoint.lead}
                </strong>{" "}
                {copy.reviewPoint.body}
              </p>
            ) : (
              <p>{copy.addressWithoutPoint}</p>
            )}
          </GeofenceFormNotice>
        ) : null}
        {session.isBilling ? (
          <GeofenceFormNotice testId="geofence-billing-notice">
            <p>{copy.billingAddress}</p>
          </GeofenceFormNotice>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="geofence-coordinates" className="block text-xs leading-4">
            {copy.coordinates}
          </Label>
          <Input
            {...coordinates}
            id="geofence-coordinates"
            autoComplete="off"
            placeholder={copy.coordinatesPlaceholder}
            onChange={(event) => {
              void coordinates.onChange(event);
              const { inputType } = event.nativeEvent as InputEvent;
              const isPasted = inputType === "insertFromPaste";
              if (isPasted && parseCoordinates(event.target.value)) {
                editor.commitCoordinates();
              }
            }}
            onBlur={handleCoordinatesBlur}
            onKeyDown={handleCoordinatesKeyDown}
            error={errors.coordinates != null}
            aria-invalid={errors.coordinates != null}
            aria-describedby={
              errors.coordinates ? "geofence-coordinates-error" : undefined
            }
            className="h-9 bg-card font-mono"
          />
          <FieldInlineError
            fieldId="geofence-coordinates"
            message={errors.coordinates?.message}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="geofence-name" className="block text-xs leading-4">
            {copy.name}
          </Label>
          <Input
            {...form.register("name")}
            id="geofence-name"
            autoComplete="off"
            placeholder={copy.namePlaceholder}
            error={errors.name != null}
            aria-invalid={errors.name != null}
            aria-describedby={errors.name ? "geofence-name-error" : undefined}
            className="h-9 bg-card"
          />
          <FieldInlineError
            fieldId="geofence-name"
            message={errors.name?.message}
          />
        </div>

        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <div
              ref={(element) => {
                field.ref(
                  element && {
                    focus: () => element.querySelector("input")?.focus(),
                  },
                );
              }}
              className="space-y-1"
            >
              <ChoiceCardGroup<GeofenceTypeCode>
                name="geofence-type"
                legend={<span className="text-xs">{copy.type}</span>}
                columns={2}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  form.clearErrors("type");
                }}
                options={TYPE_OPTIONS}
                error={errors.type != null}
                aria-describedby={
                  errors.type ? "geofence-type-error" : undefined
                }
                // Dos opciones en 288 px: la ayuda cabe en dos renglones.
                className={`space-y-1.5 [&_label]:gap-2 [&_label]:px-2.5 [&_label]:py-2 [&_label]:text-[13px] ${RADIO_CLASS}`}
              />
              <FieldInlineError
                fieldId="geofence-type"
                message={errors.type?.message}
              />
            </div>
          )}
        />

        <div className="space-y-1.5">
          <Label htmlFor="geofence-radius" className="block text-xs leading-4">
            {copy.radius}
          </Label>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label={copy.radiusDown}
              title={copy.radiusDown}
              onClick={() => step(-1)}
              className="size-9 shrink-0"
            >
              <Minus aria-hidden />
            </Button>
            <Controller
              control={form.control}
              name="radius"
              render={({ field }) => (
                <Input
                  ref={field.ref}
                  id="geofence-radius"
                  role="spinbutton"
                  inputMode="numeric"
                  autoComplete="off"
                  value={field.value}
                  onChange={(event) => editor.changeRadius(event.target.value)}
                  onBlur={() => {
                    field.onBlur();
                    editor.checkRadius();
                  }}
                  onKeyDown={handleRadiusKeyDown}
                  aria-valuemin={GEOFENCE_RADIUS.min}
                  aria-valuemax={GEOFENCE_RADIUS.max}
                  aria-valuenow={parseRadius(field.value) ?? undefined}
                  aria-valuetext={field.value}
                  error={errors.radius != null}
                  aria-invalid={errors.radius != null}
                  aria-describedby={
                    errors.radius
                      ? "geofence-radius-error"
                      : "geofence-radius-help"
                  }
                  className="h-9 bg-card text-center font-mono"
                />
              )}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label={copy.radiusUp}
              title={copy.radiusUp}
              onClick={() => step(1)}
              className="size-9 shrink-0"
            >
              <Plus aria-hidden />
            </Button>
          </div>
          {errors.radius ? (
            <FieldInlineError
              fieldId="geofence-radius"
              message={errors.radius.message}
            />
          ) : (
            <p id="geofence-radius-help" className={HELP_CLASS}>
              {copy.radiusHelp}
            </p>
          )}
        </div>

        {/* La regla depende del tipo: sin elegirlo solo se marca en el mapa. */}
        {values.type && crossing.length > 0 ? (
          <GeofenceFormNotice testId="geofence-crossing">
            {crossing.map((other) => (
              <p key={other.id}>{crossingText(values.type!, other)}</p>
            ))}
          </GeofenceFormNotice>
        ) : null}

        <div className={`space-y-1 ${HELP_CLASS}`}>
          <p>{copy.appliesToAll}</p>
          {values.source?.owner ? (
            <p>{copy.addressUntouched(values.source.owner)}</p>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 space-y-3 border-t border-border bg-card px-4 py-3">
        {saveIssue?.kind === "failed" || saveIssue?.kind === "limit" ? (
          <GeofenceFormNotice role="alert" testId="geofence-save-issue">
            <p>
              {saveIssue.kind === "failed"
                ? copy.saveFailed
                : copy.limit(editor.limit)}
            </p>
          </GeofenceFormNotice>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-9" onClick={onCancel}>
            {copy.cancel}
          </Button>
          <Button
            type="submit"
            className="h-9"
            disabled={!canSave}
            {...{ [SAVE]: "" }}
          >
            {isSaving ? (
              <>
                <Loader2 className="animate-spin" aria-hidden />
                {copy.saving}
              </>
            ) : (
              copy.save
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
