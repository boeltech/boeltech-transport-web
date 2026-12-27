import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Info } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { ChoiceCardGroup } from "@shared/ui/choice-card-group";
import { EmployeeAsyncCombobox } from "@shared/ui/employee-async-combobox";
import { FieldInlineError, FormValidationSummary, getFieldErrorAriaProps } from "@shared/ui/form";
import { Label } from "@shared/ui/label";
import { FormPageShell } from "@shared/ui/page-shells/FormPageShell";
import { Textarea } from "@shared/ui/text-area/textarea";
import { getTodayString } from "@shared/utils/dateUtils";
import { useCreateComplementSettlement, useSettlements } from "../../application/hooks";
import { useSelectedEmployee } from "../../application/hooks/useSelectedEmployee";
import { settlementAdjustPath, settlementDetailPath } from "../../application/settlementsRoutes";
import { CHOICE_GRID } from "../components/out-of-cycle/choiceGrid";
import { ComplementItems } from "../components/out-of-cycle/ComplementItems";
import { ComplementSummary, SummaryCard } from "../components/out-of-cycle/ComplementSummary";
import { CorrectedPaymentSelect } from "../components/out-of-cycle/CorrectedPaymentSelect";
import { WhatToPayChooser } from "../components/out-of-cycle/WhatToPayChooser";
import { OutOfCyclePeriodSelect } from "../components/OutOfCyclePeriodSelect";
import { periodNoun } from "../copy/externalPaymentsCopy";
import { outOfCycleCopy } from "../copy/outOfCycleCopy";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  alignToSalaryPeriod,
  type SalaryPeriodKind,
} from "../utils/buildSuggestedSettlementPeriod";
import {
  complementFormSchema,
  createIdempotencyKeys,
  EMPTY_COMPLEMENT_ITEM,
  isUncertainError,
  toComplementPayload,
  type ComplementFormValues,
} from "../utils/complementForm";
import { outOfCycleHeader } from "../utils/outOfCycleHeader";
import { resolveCreateSettlementFeedback } from "../utils/settlementCta";
import { resolveSettlementBackHref, useSettlementQueueFromState } from "../utils/settlementWayfinding";

const copy = outOfCycleCopy.complement;
const toastCopy = settlementsCopy.createPage.toasts;

type Corrects = "no" | "yes";

function salaryPeriodOf(raw: string | null | undefined): SalaryPeriodKind | null {
  return raw === "weekly" || raw === "biweekly" || raw === "monthly" ? raw : null;
}

/**
 * Complemento y finiquito: solo los conceptos escritos. No cuenta como pago del periodo, así que
 * no pide tarifa ni calcula nada.
 */
export function SettlementComplementCreatePage({ motive }: { motive: "finiquito" | null }) {
  const isFiniquito = motive === "finiquito";
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const backHref = resolveSettlementBackHref(location.state?.from as string | undefined);
  const linkState = useSettlementQueueFromState();
  const createMutation = useCreateComplementSettlement();
  const [keyFor] = useState(() => createIdempotencyKeys());
  const [sending, setSending] = useState<"draft" | "submit" | null>(null);

  const form = useForm<ComplementFormValues>({
    resolver: zodResolver(complementFormSchema),
    defaultValues: {
      employeeId: searchParams.get("employeeId") ?? "",
      items: [EMPTY_COMPLEMENT_ITEM],
      notes: "",
    },
  });
  const { control, formState, getValues, handleSubmit, register, setValue } = form;
  const employeeId = useWatch({ control, name: "employeeId" });
  const items = useWatch({ control, name: "items" });

  const [day, setDay] = useState(() => searchParams.get("periodStart") || getTodayString());
  const [corrects, setCorrects] = useState<Corrects>("no");
  const [chosenPaymentId, setChosenPaymentId] = useState("");

  // Un finiquito puede ser de alguien ya dado de baja; los demás pagos, no.
  const employee = useSelectedEmployee(employeeId);
  const isInactive = employee !== null && !employee.isActive;
  const operatorName = employee ? `${employee.firstName} ${employee.lastName}`.trim() : "";
  // Sin frecuencia de pago el complemento también procede: la semana solo lo ubica.
  const salaryPeriod = salaryPeriodOf(employee?.salaryType) ?? "weekly";
  const noun = periodNoun(salaryPeriod);
  const { periodStart, periodEnd } = alignToSalaryPeriod(salaryPeriod, day);

  const isCorrecting = !isFiniquito && corrects === "yes";
  const paid = useSettlements({
    employeeId,
    status: "disbursed",
    pageSize: 100,
    enabled: isCorrecting && Boolean(employeeId),
  });
  const payments = (paid.data?.data ?? []).filter(
    ({ settlementKind = "regular" }) =>
      settlementKind === "regular" || settlementKind === "complement",
  );
  const chosenPayment =
    payments.find((payment) => payment.id === chosenPaymentId) ??
    payments.find(
      (payment) => payment.settlementKind !== "complement" && payment.periodStart === periodStart,
    );

  const isPending = createMutation.isPending;
  const messages = [
    formState.errors.employeeId?.message,
    ...(Array.isArray(formState.errors.items) ? formState.errors.items : []).flatMap((row) => [
      row?.description?.message,
      row?.amount?.message,
    ]),
    formState.errors.notes?.message,
  ].filter((message): message is string => Boolean(message));

  const changeEmployee = (next: string) => {
    setValue("employeeId", next, { shouldValidate: formState.isSubmitted });
    // Los viajes y el pago elegido eran del operador anterior.
    setValue(
      "items",
      getValues("items").map((item) => ({ ...item, tripId: null })),
    );
    setChosenPaymentId("");
  };

  // Al cambiar de finiquito a complemento se queda la misma pantalla con su operador.
  useEffect(() => {
    if (isInactive && !isFiniquito) {
      setValue("employeeId", "");
      setChosenPaymentId("");
    }
  }, [isFiniquito, isInactive, setValue]);

  const save = (submitForApproval: boolean) =>
    handleSubmit(async (values) => {
      const payload = toComplementPayload(values, {
        periodStart,
        periodEnd,
        motive,
        submitForApproval,
      });
      setSending(submitForApproval ? "submit" : "draft");
      try {
        const result = await createMutation.mutateAsync({
          payload,
          idempotencyKey: keyFor(payload),
        });
        const feedback = resolveCreateSettlementFeedback({
          submitForApproval,
          resultStatus: result.status,
        });
        const degraded = feedback === "degraded_to_draft";
        toast({
          title: degraded
            ? toastCopy.submitDegradedToDraft
            : feedback === "submitted_for_approval"
              ? toastCopy.submitSuccess
              : toastCopy.draftSuccess,
          description: degraded ? toastCopy.submitDegradedToDraftHint : undefined,
          variant: degraded ? "default" : "success",
        });
        navigate(settlementDetailPath(result.id), { state: { from: backHref } });
      } catch {
        // El motivo queda junto a los botones.
      } finally {
        setSending(null);
      }
    })();

  const cancel = (
    <Button
      type="button"
      variant="ghost"
      className="w-full text-muted-foreground"
      disabled={isPending}
      onClick={() => navigate(backHref)}
    >
      {copy.summary.cancel}
    </Button>
  );

  return (
    <FormPageShell isLoading={false} header={outOfCycleHeader}>
      <WhatToPayChooser
        selection={employeeId && !isInactive ? { employeeId, periodStart, periodEnd } : {}}
        disabled={isPending}
      />
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card className="border-border shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">{outOfCycleCopy.who(noun)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {isFiniquito ? (
                <Alert variant="info" className="[&>svg]:mt-0.5 [&>svg]:self-start">
                  <Info aria-hidden />
                  <div className="space-y-1">
                    <AlertTitle className="mb-0 leading-snug">{copy.finiquitoTitle}</AlertTitle>
                    <AlertDescription>{copy.finiquitoBody}</AlertDescription>
                  </div>
                </Alert>
              ) : null}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Controller
                    control={control}
                    name="employeeId"
                    render={({ field }) => (
                      <EmployeeAsyncCombobox
                        id="complement-employee"
                        label={copy.employee}
                        value={field.value}
                        onChange={changeEmployee}
                        placeholder={copy.employeePlaceholder}
                        includeInactive={isFiniquito}
                        selected={employee}
                        error={formState.errors.employeeId?.message}
                        disabled={isPending}
                      />
                    )}
                  />
                </div>
                {employeeId ? (
                  <OutOfCyclePeriodSelect
                    label={copy.belongsTo(noun)}
                    salaryPeriod={salaryPeriod}
                    periodStart={periodStart}
                    periodEnd={periodEnd}
                    asOfDate={getTodayString()}
                    onChange={setDay}
                    disabled={isPending}
                  />
                ) : (
                  <div className="space-y-1.5">
                    <Label>{copy.belongsTo(noun)}</Label>
                    <p className="text-sm text-muted-foreground">{copy.needsEmployee}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {isFiniquito ? null : (
            <div className="space-y-3">
              <ChoiceCardGroup
                name="complement-corrects"
                legend={<span className="font-semibold">{copy.corrects.legend}</span>}
                value={corrects}
                onChange={setCorrects}
                options={[
                  { value: "no", title: copy.corrects.no, hint: copy.corrects.noHint },
                  { value: "yes", title: copy.corrects.yes, hint: copy.corrects.yesHint },
                ]}
                columns={2}
                disabled={isPending}
                className={CHOICE_GRID}
              />
              {isCorrecting ? (
                <CorrectedPaymentSelect
                  employeeId={employeeId}
                  employeeName={operatorName}
                  payments={payments}
                  isLoading={paid.isLoading}
                  isError={paid.isError}
                  onRetry={() => void paid.refetch()}
                  value={chosenPayment?.id ?? ""}
                  onChange={setChosenPaymentId}
                />
              ) : null}
            </div>
          )}

          {isCorrecting ? null : (
            <>
              <ComplementItems
                form={form}
                employeeId={employeeId}
                title={copy.itemsTitle(isFiniquito ? 3 : 4)}
                disabled={isPending}
              />
              <div className="space-y-2">
                <Label htmlFor="complement-notes" className="text-sm font-semibold">
                  {copy.notesTitle(isFiniquito ? 4 : 5)}
                </Label>
                <Textarea
                  id="complement-notes"
                  rows={2}
                  placeholder={copy.notesPlaceholder}
                  disabled={isPending}
                  {...register("notes")}
                  {...getFieldErrorAriaProps("complement-notes", formState.errors.notes?.message)}
                />
                <FieldInlineError
                  fieldId="complement-notes"
                  message={formState.errors.notes?.message}
                />
              </div>
            </>
          )}
        </div>

        <div className="lg:sticky lg:top-20 lg:col-span-4">
          {isCorrecting ? (
            <SummaryCard>
              <p className="text-muted-foreground">{copy.corrects.summary}</p>
              <div className="space-y-2">
                {chosenPayment ? (
                  <Button className="w-full" asChild>
                    <Link to={settlementAdjustPath(chosenPayment.id)} state={linkState}>
                      {copy.corrects.open}
                    </Link>
                  </Button>
                ) : (
                  <Button className="w-full" disabled>
                    {copy.corrects.open}
                  </Button>
                )}
                {cancel}
              </div>
            </SummaryCard>
          ) : (
            <ComplementSummary
              items={items}
              employeeId={employeeId}
              operatorName={operatorName}
              noun={noun}
              isFiniquito={isFiniquito}
            >
              <FormValidationSummary
                messages={[...new Set(messages)]}
                title={copy.validationTitle}
              />
              {createMutation.isError && !isPending ? (
                <Alert variant="destructive" data-testid="complement-error">
                  {isUncertainError(createMutation.error) ? (
                    <AlertDescription>{copy.failedUnknown}</AlertDescription>
                  ) : (
                    <>
                      <AlertTitle>{copy.failed}</AlertTitle>
                      <AlertDescription>{getErrorMessage(createMutation.error)}</AlertDescription>
                    </>
                  )}
                </Alert>
              ) : null}
              <div className="space-y-2">
                <Button
                  type="button"
                  className="w-full"
                  disabled={isPending}
                  onClick={() => void save(true)}
                >
                  {sending === "submit" ? copy.summary.submitting : copy.summary.submit}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={isPending}
                  onClick={() => void save(false)}
                >
                  {copy.summary.saveDraft}
                </Button>
                {cancel}
              </div>
            </ComplementSummary>
          )}
        </div>
      </div>
    </FormPageShell>
  );
}
