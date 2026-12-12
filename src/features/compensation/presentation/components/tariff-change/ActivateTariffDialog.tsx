import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Label } from "@shared/ui/label";
import type {
  CompensationTemplate,
  CompensationTemplateVersionRef,
} from "../../../domain/entities";
import { compensationCopy } from "../../copy/compensationCopy";
import { getTemplateDisplayStatus } from "../../utils/getTemplateDisplayStatus";

const copy = compensationCopy.templateActions;

type ActivatePath = "migrate" | "only";

export interface ActivateTariffDialogProps {
  template: CompensationTemplate;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending?: boolean;
  /**
   * Versión activa de la familia (PRD D24). `undefined` = aviso genérico;
   * `null` = familia conocida sin activa.
   */
  familyActiveVersion?: CompensationTemplateVersionRef | null;
  /** Operadores actuales/programados de la versión que se reemplaza. */
  previousOperators?: { employeeId: string; fullName: string | null }[];
  /**
   * Si hay operadores en la versión previa y se elige «Pasarlos», se llama
   * tras activar con éxito (mismo contrato que CompensationTemplateActions).
   */
  onConfirm: (path: ActivatePath) => void | Promise<void>;
}

/**
 * Diálogo de activar compartido ficha ↔ builder (TEC-B F5/F6 · Tar-Activar / Bld-Activar).
 */
export function ActivateTariffDialog({
  template,
  open,
  onOpenChange,
  pending = false,
  familyActiveVersion,
  previousOperators = [],
  onConfirm,
}: ActivateTariffDialogProps) {
  const [activatePath, setActivatePath] = useState<ActivatePath>("migrate");

  const displayStatus = getTemplateDisplayStatus(template);
  const isSuperseded = displayStatus === "superseded";

  const activeVersion =
    familyActiveVersion !== undefined
      ? familyActiveVersion
      : template.family
        ? template.family.activeVersion
        : undefined;

  const replacedVersion =
    activeVersion && activeVersion.id !== template.id ? activeVersion.version : null;
  const previousOperatorCount = previousOperators.length;
  const showMigrateChoice =
    !isSuperseded && replacedVersion !== null && previousOperatorCount > 0;

  const activateDescription =
    activeVersion === undefined
      ? isSuperseded
        ? copy.activateDialog.reactivateSupersededDescription
        : copy.activateDialog.description
      : [
          isSuperseded
            ? copy.activateDialog.reactivateSupersededDescriptionKnownFamily
            : copy.activateDialog.descriptionKnownFamily,
          replacedVersion !== null
            ? copy.activateDialog.replacesActiveVersion(replacedVersion)
            : null,
        ]
          .filter(Boolean)
          .join(" ");

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
        else {
          setActivatePath("migrate");
          onOpenChange(true);
        }
      }}
    >
      <AlertDialogContent data-testid="tariff-activate-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isSuperseded
              ? copy.activateDialog.reactivateSupersededTitle(template.version)
              : showMigrateChoice
                ? copy.activateDialog.titleNamed(template.name, template.version)
                : copy.activateDialog.title}
          </AlertDialogTitle>
          <AlertDialogDescription>{activateDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        {showMigrateChoice && replacedVersion !== null ? (
          <div
            className="space-y-3"
            role="radiogroup"
            aria-label={copy.activateDialog.operatorsQuestion(
              previousOperatorCount,
              replacedVersion,
            )}
          >
            <Label className="text-sm font-medium">
              {copy.activateDialog.operatorsQuestion(previousOperatorCount, replacedVersion)}
            </Label>
            {(
              [
                [
                  "migrate",
                  copy.activateDialog.migrateOption(template.version),
                  copy.activateDialog.migrateOptionHint,
                ],
                [
                  "only",
                  copy.activateDialog.activateOnlyOption,
                  copy.activateDialog.activateOnlyHint,
                ],
              ] as const
            ).map(([value, label, hint]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={activatePath === value}
                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm ${
                  activatePath === value
                    ? "border-primary bg-primary/5"
                    : "border-border"
                }`}
                onClick={() => setActivatePath(value)}
              >
                <span
                  className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border ${
                    activatePath === value
                      ? "border-primary border-[5px]"
                      : "border-muted-foreground"
                  }`}
                  aria-hidden
                />
                <span>
                  <span className="font-medium">{label}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        ) : !isSuperseded && template.version > 1 ? (
          <Alert variant="warning">
            <AlertDescription>{copy.activateDialog.reassignWarning}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>{copy.activateDialog.cancel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              void onConfirm(activatePath);
            }}
          >
            {pending
              ? copy.activateDialog.pending
              : showMigrateChoice && activatePath === "migrate"
                ? copy.activateDialog.confirmAndReview(previousOperatorCount)
                : copy.activateDialog.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
