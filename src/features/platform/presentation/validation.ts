import { z } from "zod";
import {
  VOID_ONLY_REASON_CODES,
} from "../domain/entities";
import {
  earliestComplementDate,
  externalCloseQuestions,
  isCompleteRfc,
  normalizeRfc,
  type PlatformExternalClosePreview,
} from "../domain/externalClose";
import { platformCopy } from "./copy/platformCopy";
import { isResponsibleName } from "../domain/externalComplements";
import { formatDeadlineDay, opsReleaseCardPauseCopy } from "./ops/opsCollectionsCopy";
import { opsExternalComplementCopy } from "./ops/opsExternalComplementCopy";
import { parseAmountToCents } from "./ops/registerPaymentForm";

const createValidation = platformCopy.tenants.create.validation;
const loginValidation = platformCopy.login.validation;

export const platformLoginSchema = z.object({
  email: z.string().trim().email(loginValidation.emailInvalid),
  password: z.string().min(1, loginValidation.passwordRequired),
});

export type PlatformLoginFormData = z.infer<typeof platformLoginSchema>;

export const platformMfaCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, loginValidation.mfaCodeMin)
    .max(64, loginValidation.mfaCodeMax),
});

export type PlatformMfaCodeFormData = z.infer<typeof platformMfaCodeSchema>;

export const createPlatformTenantSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, createValidation.companyNameRequired)
    .max(255, createValidation.companyNameMax),
  subdomain: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, createValidation.subdomainMin)
    .max(50, createValidation.subdomainMax)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, createValidation.subdomainFormat),
  adminEmail: z.string().trim().email(createValidation.adminEmailInvalid),
  adminPassword: z
    .string()
    .min(8, createValidation.adminPasswordMin)
    .max(128, createValidation.adminPasswordMax)
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      createValidation.adminPasswordComplexity,
    ),
  adminFirstName: z
    .string()
    .trim()
    .min(1, createValidation.adminFirstNameRequired)
    .max(100, createValidation.adminFirstNameMax),
  adminLastName: z
    .string()
    .trim()
    .min(1, createValidation.adminLastNameRequired)
    .max(100, createValidation.adminLastNameMax),
  planCode: z.string().min(1, createValidation.planRequired),
  declaredFleetBand: z
    .enum(["1_5", "6_30", "31_100", "100_plus"])
    .optional()
    .nullable(),
});

export type CreatePlatformTenantFormData = z.infer<
  typeof createPlatformTenantSchema
>;

export const assignPlatformPlanSchema = z.object({
  planCode: z.string().min(1, "Selecciona un plan"),
  reason: z
    .string()
    .trim()
    .min(10, "La razón debe tener entre 10 y 500 caracteres")
    .max(500, "La razón debe tener entre 10 y 500 caracteres"),
});

export type AssignPlatformPlanFormData = z.infer<typeof assignPlatformPlanSchema>;

/** Preview add-on (activate) — sin reason en API (audit MODULE_ENTITLED). */
export const attachPlatformAddonSchema = z.object({
  moduleCode: z.string().min(1, "Selecciona un complemento"),
});

export type AttachPlatformAddonFormData = z.infer<
  typeof attachPlatformAddonSchema
>;

export const suspendPlatformTenantSchema = z.object({
  reason: z.string().max(500, "Máximo 500 caracteres").optional(),
});

export type SuspendPlatformTenantFormData = z.infer<
  typeof suspendPlatformTenantSchema
>;

/** Suspend tipado F1 + confirmación tipada PRD (match se valida en UI). */
export const typedSuspendPlatformTenantSchema = z
  .object({
    reasonCode: z.enum([
      "past_due_policy",
      "customer_request",
      "abuse",
      "other",
    ]),
    reasonDetail: z
      .string()
      .max(500, "Máximo 500 caracteres")
      .optional()
      .or(z.literal("")),
    confirmation: z
      .string()
      .trim()
      .min(1, "Escribe el identificador de la cuenta para confirmar"),
  })
  .superRefine((data, ctx) => {
    if (data.reasonCode === "other" && !data.reasonDetail?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reasonDetail"],
        message: "Describe el motivo cuando eliges Otro",
      });
    }
    if (
      data.reasonCode === "other" &&
      data.reasonDetail &&
      data.reasonDetail.trim().length > 0 &&
      data.reasonDetail.trim().length < 3
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reasonDetail"],
        message: "Mínimo 3 caracteres",
      });
    }
  });

export type TypedSuspendPlatformTenantFormData = z.infer<
  typeof typedSuspendPlatformTenantSchema
>;

/** Normaliza para comparar subdomain o nombre comercial. */
export function matchesTypedTenantConfirmation(
  input: string,
  tenant: { name: string; subdomain: string },
): boolean {
  const normalized = input.trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized === tenant.subdomain.trim().toLowerCase() ||
    normalized === tenant.name.trim().toLowerCase()
  );
}

export const rotateAdminCredentialsSchema = z.object({
  password: z
    .string()
    .min(8, createValidation.adminPasswordMin)
    .max(128, createValidation.adminPasswordMax)
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      createValidation.adminPasswordComplexity,
    ),
  resendActivation: z.boolean().default(true),
});

export type RotateAdminCredentialsFormData = z.infer<
  typeof rotateAdminCredentialsSchema
>;

export const managePlatformSubscriptionSchema = z.object({
  planCode: z.string().min(1, "Selecciona un plan"),
  status: z.enum(["trialing", "active", "past_due", "paused", "canceled"]),
  billingCycle: z.enum(["monthly", "annual"]),
  trialEndsAt: z.string().optional(),
  notes: z.string().max(1000, "Máximo 1000 caracteres").optional(),
});

export type ManagePlatformSubscriptionFormData = z.infer<
  typeof managePlatformSubscriptionSchema
>;

import { isClosedBillingPeriodKey } from "./utils/billingPeriod";

const issueCopy = platformCopy.ar.issue;

const adjustmentReasonError = platformCopy.ar.closeExternal.reasonError;

export const issueSaasInvoiceSchema = z
  .object({
    periodKey: z
      .string()
      .regex(/^\d{4}-\d{2}$/, "Usa el formato AAAA-MM (ej. 2026-07)")
      .refine((value) => isClosedBillingPeriodKey(value), {
        message: issueCopy.periodKeyClosedOnly,
      }),
    status: z.enum(["draft", "open"]).default("open"),
    notes: z.string().max(2000).optional(),
    dueDays: z.coerce.number().int().min(1).max(90).optional().default(14),
    // Texto: lo valida contra el corte `computeReissueAdjustment`.
    billedMotrices: z.string().optional(),
    discountPercent: z.string().optional(),
    adjustmentReason: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.billedMotrices && !data.discountPercent) return;
    const length = data.adjustmentReason?.trim().length ?? 0;
    if (length < 10 || length > 500) {
      ctx.addIssue({
        code: "custom",
        path: ["adjustmentReason"],
        message: adjustmentReasonError,
      });
    }
  });

export type IssueSaasInvoiceFormData = z.infer<typeof issueSaasInvoiceSchema>;

export const voidSaasInvoiceSchema = z
  .object({
    voidReasonCode: z.enum(VOID_ONLY_REASON_CODES, {
      message: "Elige un motivo",
    }),
    voidReason: z.string().max(2000).optional(),
    confirmed: z.boolean().refine((value) => value === true, {
      message: "Confirma que entiendes que el cobro no se puede recuperar",
    }),
  })
  .superRefine((data, ctx) => {
    if (
      data.voidReasonCode === "other" &&
      !(data.voidReason && data.voidReason.trim().length > 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["voidReason"],
        message: "El detalle es obligatorio si eliges Otro",
      });
    }
  });

export type VoidSaasInvoiceFormData = z.infer<typeof voidSaasInvoiceSchema>;

export const releaseCardPauseSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, opsReleaseCardPauseCopy.reason.error)
    .max(500, opsReleaseCardPauseCopy.reason.error),
  confirmed: z.boolean().refine((value) => value, opsReleaseCardPauseCopy.confirm.error),
});

export type ReleaseCardPauseFormData = z.infer<typeof releaseCardPauseSchema>;

const folioCopy = opsExternalComplementCopy.capture;
const FISCAL_FOLIO = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Folio de un complemento hecho a mano: se emite entre el día del pago y hoy. El monto, solo junto con el del sistema. */
export const captureExternalFolioSchema = (minDay: string | null, today: string, asksAmount: boolean) =>
  z.object({
    uuid: z.string().trim().regex(FISCAL_FOLIO, folioCopy.uuid.error),
    issuedOn: z
      .string()
      .refine((day) => day !== "" && day <= today && (!minDay || day >= minDay), folioCopy.issuedOn.error(minDay)),
    amount: z
      .string()
      .refine((text) => !asksAmount || (parseAmountToCents(text) ?? 0) > 0, platformCopy.ar.closeExternal.complementAmountError),
    issuedByName: z.string().trim().refine(isResponsibleName, folioCopy.issuedBy.error),
    filesLocation: z.string().trim().min(5, folioCopy.files.error).max(200, folioCopy.files.error),
    confirmed: z.boolean().refine((value) => value, folioCopy.confirmed.error),
  });

export type CaptureExternalFolioFormData = z.infer<ReturnType<typeof captureExternalFolioSchema>>;

const voidCopy = opsExternalComplementCopy.void;

export const voidExternalFolioSchema = z.object({
  /** RHF entrega `null` si no se eligió ninguno. */
  cause: z
    .enum(["capture_error", "complement_invalid"])
    .nullable()
    .refine((cause) => cause !== null, voidCopy.cause.error),
  reason: z.string().trim().min(1, voidCopy.reason.error).max(500, voidCopy.reason.error),
});

export type VoidExternalFolioInput = z.input<typeof voidExternalFolioSchema>;
export type VoidExternalFolioFormData = z.output<typeof voidExternalFolioSchema>;

/** RHF entrega `null` si no se eligió ningún radio. */
const requiredChoice = (options: readonly { value: string }[], message: string) =>
  z
    .string()
    .nullable()
    .refine((value) => options.some((option) => option.value === value), message);
const fileRef = (message: string) => z.string().trim().min(5, message).max(200, message);
const confirmation = (message: string) => z.boolean().refine((value) => value, message);


const closeCopy = platformCopy.ar.closeExternal;

/** Lo que se exige depende de lo ya respondido y del pago: ver `externalCloseQuestions`. */
export const closeExternalCfdiSchema = (
  preview: Pick<PlatformExternalClosePreview, "charge" | "depositGroups">,
  today: string,
) => {
  const isIssueDate = (day: string) => day !== "" && day <= today;
  return z
    .object({
      externalUuid: z.string().trim().regex(FISCAL_FOLIO, closeCopy.uuidError),
      issuedOn: z.string().refine(isIssueDate, closeCopy.issuedOnError),
      paymentMethod: requiredChoice(closeCopy.methods, closeCopy.methodError),
      receiverRfc: z.string().transform(normalizeRfc),
      paymentForm: z.string(),
      ppdCase: z.string().nullable(),
      replacedUuid: z.string().trim(),
      replacedIssuedOn: z.string(),
      replacedConfirmed: z.boolean(),
      conserveConfirmed: z.boolean(),
      complementAnswer: z.string().nullable(),
      complementUuid: z.string().trim(),
      complementIssuedOn: z.string(),
      complementAmount: z.string(),
      complementBy: z.string().trim(),
      complementFiles: z.string().trim(),
      complementConfirmed: z.boolean(),
      responsibleName: z.string().trim(),
      filesRef: fileRef(closeCopy.filesError),
      reason: z.string().trim().min(10, closeCopy.reasonError).max(500, closeCopy.reasonError),
      satValidConfirmed: confirmation(closeCopy.satCheckError),
      confirmed: confirmation(closeCopy.confirmError),
    })
    .superRefine((data, ctx) => {
      const asked = externalCloseQuestions(data, preview);
      const need = (ok: boolean, field: keyof typeof data, message: string) => {
        if (!ok) ctx.addIssue({ code: "custom", path: [field], message });
      };
      if (asked.paymentForm) need(data.paymentForm !== "", "paymentForm", closeCopy.paymentFormError);
      if (asked.ppd) need(isCompleteRfc(data.receiverRfc), "receiverRfc", closeCopy.receiverRfcError);
      if (asked.afterPayment) need(data.ppdCase !== null, "ppdCase", closeCopy.ppdCaseError);
      if (asked.replacedPue) {
        need(FISCAL_FOLIO.test(data.replacedUuid), "replacedUuid", closeCopy.uuidError);
        need(
          data.replacedUuid.toUpperCase() !== data.externalUuid.toUpperCase(),
          "replacedUuid",
          closeCopy.replacedUuidRepeated,
        );
        need(isIssueDate(data.replacedIssuedOn), "replacedIssuedOn", closeCopy.issuedOnError);
        need(
          data.replacedIssuedOn.slice(0, 7) < asked.paidOn!.slice(0, 7),
          "replacedIssuedOn",
          closeCopy.replacedPaidInMonth(formatDeadlineDay(asked.paidOn!)),
        );
        need(data.replacedConfirmed, "replacedConfirmed", closeCopy.replacedConfirmedError);
      }
      if (asked.conserve) need(data.conserveConfirmed, "conserveConfirmed", closeCopy.conserveError);
      const between = (
        field: "complementFiles",
        min: number,
        max: number,
        message: string,
      ) => need(data[field].length >= min && data[field].length <= max, field, message);
      if (asked.complement) {
        need(data.complementAnswer !== null, "complementAnswer", closeCopy.existingError);
      }
      if (asked.complement && asked.complementDone) {
        const folio = data.complementUuid.toUpperCase();
        const used = [data.externalUuid, asked.complement.ours.uuid];
        if (asked.replacedPue) used.push(data.replacedUuid);
        need(FISCAL_FOLIO.test(folio), "complementUuid", closeCopy.complementUuidError);
        need(
          !used.some((other) => other?.toUpperCase() === folio),
          "complementUuid",
          closeCopy.complementUuidRepeated,
        );
        const earliest = earliestComplementDate(asked, data.issuedOn, today);
        need(
          data.complementIssuedOn >= earliest && data.complementIssuedOn <= today,
          "complementIssuedOn",
          closeCopy.complementIssuedOnError(formatDeadlineDay(earliest)),
        );
        if (asked.complement.kind === "coexists") {
          need(
            (parseAmountToCents(data.complementAmount) ?? 0) > 0,
            "complementAmount",
            closeCopy.complementAmountError,
          );
        }
        need(isResponsibleName(data.complementBy), "complementBy", closeCopy.complementByError);
        between("complementFiles", 5, 200, closeCopy.complementFilesError);
        need(data.complementConfirmed, "complementConfirmed", closeCopy.complementCheckError);
      }
      if (asked.responsible) need(isResponsibleName(data.responsibleName), "responsibleName", closeCopy.responsibleError);
    });
};

export type CloseExternalCfdiFormData = z.infer<ReturnType<typeof closeExternalCfdiSchema>>;

const releaseCopy = platformCopy.ar.releaseCfdi;

export const releaseCfdiSchema = z
  .object({
    cancelReason: requiredChoice(releaseCopy.reasons, releaseCopy.reasonError),
    cancelAckRef: fileRef(releaseCopy.ackRefError),
    searchResult: requiredChoice(releaseCopy.searchResults, releaseCopy.searchError),
    searchRef: fileRef(releaseCopy.searchRefError),
    serviceProof: z.string().trim(),
    noOtherInProgress: confirmation(releaseCopy.confirmError),
    serviceGiven: confirmation(releaseCopy.serviceGivenError),
    dataCorrect: confirmation(releaseCopy.confirmError),
    accountantNotified: z.boolean(),
  })
  .superRefine((data, ctx) => {
    // Con 03 el SAT entiende que no hubo operación: se pide probar que sí la hubo.
    if (data.cancelReason !== "03") return;
    if (data.serviceProof.length < 10 || data.serviceProof.length > 500) {
      ctx.addIssue({ code: "custom", path: ["serviceProof"], message: releaseCopy.proofError });
    }
    if (!data.accountantNotified) {
      ctx.addIssue({
        code: "custom",
        path: ["accountantNotified"],
        message: releaseCopy.confirmError,
      });
    }
  });

export type ReleaseCfdiFormData = z.infer<typeof releaseCfdiSchema>;
