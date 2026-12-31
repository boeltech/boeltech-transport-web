import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  CardElement,
  Elements,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { ChevronDown, CreditCard, Trash2 } from "lucide-react";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { AlertWithIcon } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import {
  useConfirmSetupIntent,
  useCreateSetupIntent,
  useDeletePaymentMethod,
  usePaymentMethods,
  useSetDefaultPaymentMethod,
} from "../../application/hooks/usePaymentMethods";
import type { BillingPaymentMethod } from "../../domain/entities";
import {
  getStripePromise,
  isSaasStripeNotConfiguredError,
  isStripePublishableConfigured,
} from "../../infrastructure/stripeClient";
import { billingCopy } from "../copy/billingCopy";
import {
  isStripeOverlayTarget,
  stripeOverlayEventTarget,
} from "../utils/isStripeOverlayTarget";

interface PaymentMethodsCardProps {
  /** When API returns SAAS_STRIPE_NOT_CONFIGURED, parent can hide pay CTAs. */
  onGatewayUnavailable?: () => void;
  enabled?: boolean;
  description?: string;
  hideCard?: boolean;
  hideActions?: boolean;
  cardNote?: string | null;
  saveHint?: string | null;
  manageOpen?: boolean;
  onManageOpenChange?: (open: boolean) => void;
  onCardSaved?: () => void | Promise<void>;
  /** Aviso sobre la lista de tarjetas, también con el formulario abierto. */
  manageWarning?: string | null;
  /** Hay un cargo no encontrado: no se invita a transferir. */
  hasNotFoundCharge?: boolean;
  /** Con avisos, «Ver datos para transferir» va en su propio renglón. */
  transferToggleOwnRow?: boolean;
  /** S5 se muestra aunque falte la llave pública. */
  allowWithoutStripe?: boolean;
  /** Renglones bancarios. Null si no hay datos completos. */
  transferDetails?: ReactNode;
  /** Tarjeta activa: los datos quedan cerrados detrás de «Ver datos para transferir». */
  transferCollapsed?: boolean;
  transferOpen?: boolean;
  onTransferOpenChange?: (open: boolean) => void;
  /** S4, S4b o ventana del banco: ni datos ni enlace. */
  hideTransfer?: boolean;
  /** Sin configurar: el enlace de hoy, dentro de la tarjeta. */
  showTransferContact?: boolean;
  /** Texto antes del enlace de contacto. */
  transferContactPrompt?: string | null;
  /**
   * Transferencias avisadas. Van tras la tarjeta y antes de los datos para
   * pagar; reciben «Cambiar tarjeta» para ponerlo junto a sus acciones.
   */
  renderTransferNotices?: ((cardAction: ReactNode) => ReactNode) | null;
  /** «Ya transferí». Al final, también con los datos cerrados o sin ellos. */
  reportTransfer?: ReactNode;
}

function formatCardLabel(pm: BillingPaymentMethod): string {
  const brand = (pm.brand ?? billingCopy.paymentMethods.brandFallback).trim();
  const last4 = pm.last4?.trim() || "••••";
  return billingCopy.paymentMethods.cardLabel(brand, last4);
}

function formatExpiry(pm: BillingPaymentMethod): string | null {
  if (pm.expMonth == null || pm.expYear == null) return null;
  const month = String(pm.expMonth).padStart(2, "0");
  const year = String(pm.expYear).slice(-2);
  return billingCopy.paymentMethods.expires(month, year);
}

function SetupCardForm({
  clientSecret,
  setupIntentId,
  onCancel,
  onSuccess,
  onGatewayUnavailable,
  skipSuccessToast = false,
}: {
  clientSecret: string;
  setupIntentId: string;
  onCancel: () => void;
  onSuccess: () => void;
  onGatewayUnavailable?: () => void;
  skipSuccessToast?: boolean;
}) {
  const copy = billingCopy.paymentMethods;
  const stripe = useStripe();
  const elements = useElements();
  const { success: toastSuccess } = useToast();
  const confirmMutation = useConfirmSetupIntent();
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!stripe || !elements) return;

    const card = elements.getElement(CardElement);
    if (!card) return;

    setSubmitting(true);
    setFormError(null);
    try {
      const result = await stripe.confirmCardSetup(clientSecret, {
        payment_method: { card },
      });

      if (result.error) {
        setFormError(copy.setupError);
        return;
      }

      const intentId =
        result.setupIntent?.id?.trim() || setupIntentId.trim();
      if (!intentId) {
        setFormError(copy.setupError);
        return;
      }

      await confirmMutation.mutateAsync(intentId);
      if (!skipSuccessToast) {
        toastSuccess(copy.setupSuccess);
      }
      onSuccess();
    } catch (error) {
      if (isSaasStripeNotConfiguredError(error)) {
        onGatewayUnavailable?.();
        return;
      }
      setFormError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <p className="text-xs text-muted-foreground">{copy.elementsHint}</p>
      <div className="rounded-lg border border-border bg-background px-3 py-2.5">
        <CardElement
          options={{
            hidePostalCode: true,
            style: {
              base: {
                fontSize: "14px",
                color: "hsl(var(--foreground))",
                "::placeholder": { color: "hsl(var(--muted-foreground))" },
              },
            },
          }}
        />
      </div>
      {formError ? (
        <AlertWithIcon variant="destructive">{formError}</AlertWithIcon>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={!stripe || submitting}>
          {submitting ? copy.saving : copy.saveCard}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={submitting}
          onClick={onCancel}
        >
          {copy.cancel}
        </Button>
      </div>
    </form>
  );
}

function PaymentMethodRow({
  pm,
  showMutations,
  setDefaultPending,
  deletePending,
  onSetDefault,
  onDelete,
}: {
  pm: BillingPaymentMethod;
  showMutations: boolean;
  setDefaultPending: boolean;
  deletePending: boolean;
  onSetDefault: (pm: BillingPaymentMethod) => void;
  onDelete: (pm: BillingPaymentMethod) => void;
}) {
  const copy = billingCopy.paymentMethods;
  const expiry = formatExpiry(pm);
  return (
    <li className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{formatCardLabel(pm)}</p>
          {pm.isDefault ? (
            <Badge variant="secondary">{copy.defaultBadge}</Badge>
          ) : null}
        </div>
        {expiry ? (
          <p className="text-xs text-muted-foreground">{expiry}</p>
        ) : null}
      </div>
      {showMutations ? (
        <div className="flex flex-wrap gap-2">
          {!pm.isDefault ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={setDefaultPending}
              onClick={() => onSetDefault(pm)}
            >
              {copy.setDefault}
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-destructive"
            disabled={deletePending}
            onClick={() => onDelete(pm)}
          >
            <Trash2 className="mr-1 h-4 w-4" />
            {copy.delete}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

export function PaymentMethodsCard({
  onGatewayUnavailable,
  enabled = true,
  description,
  hideCard = false,
  hideActions = false,
  cardNote = null,
  saveHint = null,
  manageOpen: manageOpenProp,
  onManageOpenChange,
  onCardSaved,
  manageWarning = null,
  hasNotFoundCharge = false,
  transferToggleOwnRow = false,
  allowWithoutStripe = false,
  transferDetails = null,
  transferCollapsed = false,
  transferOpen = false,
  onTransferOpenChange,
  hideTransfer = false,
  showTransferContact = false,
  transferContactPrompt = null,
  renderTransferNotices = null,
  reportTransfer = null,
}: PaymentMethodsCardProps) {
  const copy = billingCopy.paymentMethods;
  const { hasPermission } = usePermissions();
  const canUpdate = hasPermission("billing", "update");
  const stripeReady = isStripePublishableConfigured();
  const { success: toastSuccess, error: toastError } = useToast();

  const methodsQuery = usePaymentMethods({
    enabled: enabled && stripeReady && !hideCard,
  });
  const createSetup = useCreateSetupIntent();
  const setDefault = useSetDefaultPaymentMethod();
  const deletePm = useDeletePaymentMethod();

  const [manageOpenUncontrolled, setManageOpenUncontrolled] = useState(false);
  const manageOpen = manageOpenProp ?? manageOpenUncontrolled;
  const setManageOpen = (open: boolean) => {
    onManageOpenChange?.(open);
    if (manageOpenProp === undefined) setManageOpenUncontrolled(open);
  };
  const [setupClientSecret, setSetupClientSecret] = useState<string | null>(
    null,
  );
  const [setupIntentId, setSetupIntentId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BillingPaymentMethod | null>(
    null,
  );
  const [gatewayDown, setGatewayDown] = useState(false);
  const [cardActionError, setCardActionError] = useState<string | null>(null);

  const stripePromise = useMemo(
    () => (stripeReady ? getStripePromise() : null),
    [stripeReady],
  );

  const listGatewayDown =
    methodsQuery.isError && isSaasStripeNotConfiguredError(methodsQuery.error);
  const gatewayUnavailable = gatewayDown || listGatewayDown;

  useEffect(() => {
    if (listGatewayDown) {
      onGatewayUnavailable?.();
    }
  }, [listGatewayDown, onGatewayUnavailable]);

  if (!stripeReady && !allowWithoutStripe) {
    return null;
  }

  const markGatewayDown = () => {
    setGatewayDown(true);
    setSetupClientSecret(null);
    setSetupIntentId(null);
    setCardActionError(null);
    setManageOpen(false);
    onGatewayUnavailable?.();
  };

  const handleStartSetup = async () => {
    setCardActionError(null);
    try {
      const intent = await createSetup.mutateAsync();
      setSetupClientSecret(intent.clientSecret);
      setSetupIntentId(intent.setupIntentId);
    } catch (error) {
      if (isSaasStripeNotConfiguredError(error)) {
        markGatewayDown();
        return;
      }
      setCardActionError(getErrorMessage(error));
    }
  };

  const handleSetDefault = async (pm: BillingPaymentMethod) => {
    try {
      await setDefault.mutateAsync(pm.id);
      if (onCardSaved) {
        setManageOpen(false);
        await onCardSaved();
      } else {
        toastSuccess(copy.defaultSuccess);
      }
    } catch (error) {
      if (isSaasStripeNotConfiguredError(error)) {
        markGatewayDown();
        return;
      }
      toastError(getErrorMessage(error));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deletePm.mutateAsync(deleteTarget.id);
      toastSuccess(copy.deleteSuccess);
      setDeleteTarget(null);
    } catch (error) {
      if (isSaasStripeNotConfiguredError(error)) {
        markGatewayDown();
        return;
      }
      toastError(getErrorMessage(error));
    }
  };

  const methods = methodsQuery.data ?? [];
  const showMutations = canUpdate && !gatewayUnavailable;
  const showSurfaceManage = showMutations && !hideActions;
  const listError =
    methodsQuery.isError &&
    !listGatewayDown &&
    isApiError(methodsQuery.error)
      ? getErrorMessage(methodsQuery.error)
      : null;
  const surfaceCard =
    methods.find((pm) => pm.isDefault) ?? methods[0] ?? null;
  const showCardSection =
    !hideCard &&
    (gatewayUnavailable ||
      methodsQuery.isLoading ||
      Boolean(listError) ||
      methods.length === 0 ||
      Boolean(surfaceCard));
  const showManage = showSurfaceManage && !gatewayUnavailable;
  const showReadOnly = !canUpdate && !hideCard;
  const transferVisible =
    !hideTransfer && Boolean(transferDetails) && (!transferCollapsed || transferOpen);
  const showTransferToggle =
    !hideTransfer && Boolean(transferDetails) && transferCollapsed;
  const showBody =
    showCardSection ||
    Boolean(renderTransferNotices) ||
    Boolean(reportTransfer) ||
    showManage ||
    showReadOnly ||
    transferVisible ||
    showTransferToggle ||
    showTransferContact;
  const manageAction = showManage ? (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="min-h-11 sm:min-h-8"
      onClick={() => setManageOpen(true)}
    >
      {copy.manageCards}
    </Button>
  ) : null;
  const expiredNote = Boolean(cardNote?.startsWith("Venció"));
  const expiry = surfaceCard ? formatExpiry(surfaceCard) : null;
  const expiryLine =
    expiry && cardNote && !expiredNote
      ? `${expiry} · ${cardNote}`
      : expiredNote
        ? cardNote
        : (cardNote ?? expiry);

  const closeManage = (open: boolean) => {
    setManageOpen(open);
    if (!open) {
      setSetupClientSecret(null);
      setSetupIntentId(null);
      setCardActionError(null);
    }
  };

  const preventDismissOnStripeUi = (event: Event) => {
    if (setupClientSecret == null) return;
    if (isStripeOverlayTarget(stripeOverlayEventTarget(event))) {
      event.preventDefault();
    }
  };

  return (
    <>
      <Card
        id={copy.howYouPayAnchor}
        tabIndex={-1}
        className="scroll-mt-20 outline-none"
      >
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-4 w-4" />
            {copy.title}
          </CardTitle>
          {description === "" ? null : (
            <CardDescription>{description ?? copy.description}</CardDescription>
          )}
        </CardHeader>
        {showBody ? (
          <CardContent className="space-y-4">
          {hideCard ? null : gatewayUnavailable ? (
            <AlertWithIcon variant="destructive">
              {hasNotFoundCharge
                ? copy.gatewayUnavailableNotFound
                : copy.gatewayUnavailable}
            </AlertWithIcon>
          ) : methodsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{copy.loading}</p>
          ) : listError ? (
            <AlertWithIcon variant="destructive">{listError}</AlertWithIcon>
          ) : methods.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.empty}</p>
          ) : surfaceCard ? (
            <>
              <div className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="whitespace-nowrap font-medium">
                      {formatCardLabel(surfaceCard)}
                    </p>
                    {surfaceCard.isDefault ? (
                      <Badge variant="secondary">{copy.defaultBadge}</Badge>
                    ) : null}
                  </div>
                  {expiryLine ? (
                    <p
                      className={
                        expiredNote
                          ? "whitespace-nowrap text-xs font-semibold text-warning-soft-foreground"
                          : "whitespace-nowrap text-xs text-muted-foreground"
                      }
                    >
                      {expiryLine}
                    </p>
                  ) : null}
                </div>
              </div>
              {saveHint && canUpdate ? (
                <p className="text-sm text-muted-foreground">{saveHint}</p>
              ) : null}
            </>
          ) : null}

          {renderTransferNotices
            ? renderTransferNotices(manageAction)
            : manageAction}

          {showReadOnly ? (
            <p className="text-xs text-muted-foreground">{copy.readOnlyHint}</p>
          ) : null}

          {showTransferToggle ? (
            <button
              type="button"
              className={
                transferToggleOwnRow
                  ? "flex min-h-11 w-fit items-center gap-1 text-[13px] font-medium text-foreground sm:min-h-8"
                  : "inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-foreground sm:min-h-8"
              }
              aria-expanded={transferOpen}
              onClick={() => onTransferOpenChange?.(!transferOpen)}
            >
              {copy.viewTransferData}
              <ChevronDown
                className={transferOpen ? "h-4 w-4 rotate-180" : "h-4 w-4"}
                aria-hidden
              />
            </button>
          ) : null}

          {transferVisible ? transferDetails : null}

          {reportTransfer}

          {showTransferContact ? (
            <p className="text-[13px] leading-5 text-muted-foreground">
              {transferContactPrompt ? `${transferContactPrompt} ` : null}
              <a
                className="font-medium text-foreground underline underline-offset-4"
                href={`mailto:${billingCopy.contact.email}`}
              >
                {billingCopy.contact.cta}
              </a>
            </p>
          ) : null}
          </CardContent>
        ) : null}
      </Card>

      {hideCard ? null : (
      <Sheet open={manageOpen} onOpenChange={closeManage}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-md"
          data-testid="billing-manage-cards-sheet"
          // Sheet no-modal: el iframe de CardElement, Link y el 3DS de
          // confirmCardSetup mueven el foco fuera del árbol React y Radix cierra.
          onFocusOutside={(e) => e.preventDefault()}
          onPointerDownOutside={preventDismissOnStripeUi}
          onInteractOutside={preventDismissOnStripeUi}
        >
          <SheetHeader>
            <SheetTitle>{copy.manageTitle}</SheetTitle>
            <SheetDescription>{copy.manageDescription}</SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-4">
            {manageWarning && showMutations ? (
              <AlertWithIcon
                variant="warning"
                role="note"
                className="[&>svg]:mt-0.5 [&>svg]:self-start"
              >
                {manageWarning}
              </AlertWithIcon>
            ) : null}
            {methodsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">{copy.loading}</p>
            ) : listError ? (
              <AlertWithIcon variant="destructive">{listError}</AlertWithIcon>
            ) : methods.length === 0 ? (
              <p className="text-sm text-muted-foreground">{copy.empty}</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {methods.map((pm) => (
                  <PaymentMethodRow
                    key={pm.id}
                    pm={pm}
                    showMutations={showMutations}
                    setDefaultPending={setDefault.isPending}
                    deletePending={deletePm.isPending}
                    onSetDefault={(target) => void handleSetDefault(target)}
                    onDelete={setDeleteTarget}
                  />
                ))}
              </ul>
            )}

            {cardActionError && !gatewayUnavailable ? (
              <AlertWithIcon variant="destructive">
                {cardActionError}
              </AlertWithIcon>
            ) : null}

            {showMutations && !setupClientSecret ? (
              <Button
                type="button"
                size="sm"
                disabled={createSetup.isPending}
                onClick={() => void handleStartSetup()}
              >
                {createSetup.isPending ? copy.startingSetup : copy.addCard}
              </Button>
            ) : null}

            {showMutations &&
            setupClientSecret &&
            setupIntentId &&
            stripePromise ? (
              <Elements stripe={stripePromise}>
                <SetupCardForm
                  clientSecret={setupClientSecret}
                  setupIntentId={setupIntentId}
                  onCancel={() => {
                    setSetupClientSecret(null);
                    setSetupIntentId(null);
                  }}
                  skipSuccessToast={Boolean(onCardSaved)}
                  onSuccess={() => {
                    setSetupClientSecret(null);
                    setSetupIntentId(null);
                    setManageOpen(false);
                    void onCardSaved?.();
                  }}
                  onGatewayUnavailable={markGatewayDown}
                />
              </Elements>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
      )}

      <AlertDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? copy.deleteDescription(formatCardLabel(deleteTarget))
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{copy.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {copy.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
