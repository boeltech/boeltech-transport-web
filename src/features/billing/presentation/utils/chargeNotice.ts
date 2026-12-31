/**
 * Elige aviso, botón de fila y textos de «Tu plan» según el estado de cobro.
 * Función pura: no lee el navegador ni llama a la API.
 */
import { formatDayMonth } from "@shared/utils/dateUtils";
import type {
  BillingArrears,
  BillingArrearsInvoice,
  BillingCollection,
  BillingCollectionCard,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { formatBillingPeriodKeyLong } from "./billingFormatters";
import {
  isChargeNotFound,
  isChargeUnderReview,
  payableInvoices,
} from "./transferNotice";

export type ChargeNoticeKind =
  | "none"
  | "review"
  | "s1"
  | "s1b"
  | "s2"
  | "s3"
  | "s4"
  | "s4b"
  | "bank"
  | "abandon"
  | "auth_failed"
  | "s5"
  | "s5b";

export type ChargeRowAction =
  | "pay"
  | "confirm"
  | "change_card"
  | "confirming"
  | "opening_bank"
  | "none";

export type ChargeGraceMode = "full" | "short" | "none";

export interface ChargeNoticeOverlay {
  bankOpen?: boolean;
  /** Cargo cuyo banco está abierto. Solo esa fila es `bank`. */
  bankInvoiceId?: string | null;
  /** 4b / 4c locales tras payment-sync si el cargo sigue en authentication. */
  localAuth?: { invoiceId: string; kind: "abandon" | "auth_failed" } | null;
  /** Espera local (red, 409, 5xx, cobro tras guardar tarjeta, banco aprobado): S4. */
  waitInvoiceIds?: readonly string[] | null;
  /** Compat: un solo cargo en espera. */
  networkWaitInvoiceId?: string | null;
}

export interface ChargeNoticeInput {
  arrears: BillingArrears;
  canUpdate: boolean;
  overlay?: ChargeNoticeOverlay;
  /** Tarjeta visible en «Cómo pagas». La nota de rechazo solo aplica si coincide. */
  currentCard?: { brand?: string | null; last4?: string | null } | null;
}

export interface ChargeNoticeBanner {
  kind: ChargeNoticeKind;
  title: string;
  body: string;
  icon: "alert" | "clock" | "card";
  invoiceId: string | null;
}

export interface ChargeRowView {
  invoiceId: string;
  action: ChargeRowAction;
  primary: boolean;
  showRail: boolean;
  omitDueStatus: boolean;
  /** Transferencia avisada o depósito en revisión: sin botón ni días de atraso. */
  underReview: boolean;
  /** Aviso no encontrado: antes de cobrar a la tarjeta se confirma. */
  confirmBeforePay: boolean;
  actionLabel: string | null;
}

export interface ChargeHowYouPay {
  description: string;
  hideCard: boolean;
  hideActions: boolean;
  cardNote: string | null;
  saveHint: string | null;
}

export interface ChargeNoticeResult {
  banner: ChargeNoticeBanner | null;
  rows: ChargeRowView[];
  grace: ChargeGraceMode;
  howYouPay: ChargeHowYouPay;
  transferFooter: boolean;
  primaryInvoiceId: string | null;
}

const NOTICE_PRIORITY: Record<string, number> = {
  bank: 0,
  abandon: 1,
  auth_failed: 1,
  s3: 2,
  s2: 3,
  s1b: 4,
  s1: 5,
  s4b: 6,
  s4: 6,
};

function waitIdsOf(overlay?: ChargeNoticeOverlay): readonly string[] {
  if (overlay?.waitInvoiceIds?.length) return overlay.waitInvoiceIds;
  if (overlay?.networkWaitInvoiceId) return [overlay.networkWaitInvoiceId];
  return [];
}

function collectionOf(
  invoice: BillingArrearsInvoice,
  overlay?: ChargeNoticeOverlay,
): BillingCollection | null {
  if (waitIdsOf(overlay).includes(invoice.id)) {
    return {
      state: "confirming",
      attemptedAt: invoice.collection?.attemptedAt ?? null,
      nextAttemptAt: null,
      attemptsExhausted: false,
      card: invoice.collection?.card ?? null,
      waitingSince: invoice.collection?.waitingSince ?? null,
      delayed: false,
      authenticationFailed: false,
      chargesOnCardUpdate: false,
    };
  }
  return invoice.collection ?? null;
}

function cardLabel(card: BillingCollectionCard | null | undefined): string {
  const brand = (card?.brand ?? billingCopy.paymentMethods.brandFallback).trim();
  const pretty =
    brand.length > 0
      ? brand.charAt(0).toUpperCase() + brand.slice(1).toLowerCase()
      : billingCopy.paymentMethods.brandFallback;
  const last4 = card?.last4?.trim() || "••••";
  return billingCopy.paymentMethods.cardLabel(pretty, last4);
}

function invoiceKind(
  invoice: BillingArrearsInvoice,
  outOfCardRail: boolean,
  overlay?: ChargeNoticeOverlay,
): ChargeNoticeKind {
  /** Va antes que todo, también que una espera local: lo avisado no se paga. */
  if (isChargeUnderReview(invoice)) return "review";
  const collection = collectionOf(invoice, overlay);
  const state = collection?.state ?? "none";
  /** F5: confirming va antes que la lista. Fuera de lista con cobro vivo no pide transferir. */
  if (state === "confirming") {
    return collection?.delayed ? "s4b" : "s4";
  }
  if (outOfCardRail) return "s5";
  if (overlay?.bankOpen && overlay.bankInvoiceId === invoice.id) return "bank";
  if (state === "authentication") {
    if (overlay?.localAuth?.invoiceId === invoice.id) {
      return overlay.localAuth.kind;
    }
    if (collection?.authenticationFailed) return "auth_failed";
    return "s3";
  }
  if (state === "new_card") return "s2";
  if (state === "retry") {
    return collection?.attemptsExhausted ? "s1b" : "s1";
  }
  return "none";
}

function isWaitKind(kind: ChargeNoticeKind): boolean {
  return kind === "s4" || kind === "s4b" || kind === "bank";
}

function isActionKind(kind: ChargeNoticeKind): boolean {
  return (
    kind === "s1" ||
    kind === "s1b" ||
    kind === "s2" ||
    kind === "s3" ||
    kind === "abandon" ||
    kind === "auth_failed" ||
    kind === "none"
  );
}

function pickPrimaryInvoice(
  invoices: BillingArrearsInvoice[],
  outOfCardRail: boolean,
  overlay?: ChargeNoticeOverlay,
): BillingArrearsInvoice | null {
  if (invoices.length === 0) return null;
  let best: BillingArrearsInvoice | null = null;
  let bestRank = Number.POSITIVE_INFINITY;
  for (const invoice of invoices) {
    const kind = invoiceKind(invoice, outOfCardRail, overlay);
    const rank = NOTICE_PRIORITY[kind] ?? 50;
    if (rank < bestRank) {
      best = invoice;
      bestRank = rank;
    }
  }
  return best;
}

/** Con un aviso no encontrado no se invita a pagar: primero se corrige. */
function notFoundBody(
  kind: ChargeNoticeKind,
  input: { canUpdate: boolean; next: string; card: string; expired: boolean },
): string | null {
  const copy = billingCopy.arrears.notice.notFound;
  if (kind === "s1") return copy.s1Body(input.next);
  if (isWaitKind(kind)) return null;
  if (!input.canUpdate) return copy.bodyRead;
  switch (kind) {
    case "s1b":
      return copy.s1bBody;
    case "s2":
      return input.expired
        ? copy.s2ExpiredBody(input.card)
        : copy.s2Body(input.card);
    case "s3":
      return copy.s3Body;
    case "abandon":
      return copy.abandonBody;
    case "auth_failed":
      return copy.authFailedBody;
    default:
      return null;
  }
}

function bannerCopy(
  kind: ChargeNoticeKind,
  invoice: BillingArrearsInvoice,
  canUpdate: boolean,
  multi: boolean,
): ChargeNoticeBanner | null {
  const copy = billingCopy.arrears.notice;
  const collection = invoice.collection;
  const next = collection?.nextAttemptAt
    ? formatDayMonth(collection.nextAttemptAt)
    : "";
  const card = cardLabel(collection?.card);
  const expired = Boolean(collection?.card?.expired);

  let title = "";
  let body = "";
  let icon: "alert" | "clock" | "card" = "alert";

  switch (kind) {
    case "s1":
      title = copy.s1Title;
      body = canUpdate ? copy.s1Body(next) : copy.s1BodyRead(next);
      break;
    case "s1b":
      title = copy.s1Title;
      body = canUpdate ? copy.s1bBody : copy.s1bBodyRead;
      break;
    case "s2":
      if (canUpdate) {
        title = copy.s2Title;
        body = expired ? copy.s2ExpiredBody(card) : copy.s2Body(card);
      } else {
        title = copy.s2TitleRead;
        body = copy.s2BodyRead;
      }
      break;
    case "s3":
      title = canUpdate ? copy.s3Title : copy.s3TitleRead;
      body = canUpdate ? copy.s3Body : copy.s3BodyRead;
      break;
    case "s4":
      title = copy.s4Title;
      body = copy.s4Body;
      icon = "clock";
      break;
    case "s4b":
      title = copy.s4bTitle;
      body = copy.s4bBody;
      icon = "clock";
      break;
    case "bank":
      title = copy.bankTitle;
      body = copy.bankBody;
      icon = "card";
      break;
    case "abandon":
      title = copy.abandonTitle;
      body = copy.abandonBody;
      break;
    case "auth_failed":
      title = canUpdate ? copy.authFailedTitle : copy.s3TitleRead;
      body = canUpdate ? copy.authFailedBody : copy.s3BodyRead;
      break;
    default:
      return null;
  }

  if (isChargeNotFound(invoice)) {
    body = notFoundBody(kind, { canUpdate, next, card, expired }) ?? body;
    if (kind === "s2" && canUpdate) title = copy.s1Title;
  }

  if (multi) {
    title = copy.monthPrefix(
      formatBillingPeriodKeyLong(invoice.periodKey),
      title,
    );
  }

  return {
    kind,
    title,
    body,
    icon,
    invoiceId: invoice.id,
  };
}

function rowAction(
  kind: ChargeNoticeKind,
  canUpdate: boolean,
  hasSavedCard: boolean,
  cardRailEnabled: boolean,
): ChargeRowAction {
  if (kind === "review") return "none";
  if (kind === "s4" || kind === "s4b") return "confirming";
  if (!canUpdate || !cardRailEnabled) return "none";
  if (kind === "bank") return "opening_bank";
  if (kind === "s2") return "change_card";
  if (kind === "s3" || kind === "abandon" || kind === "auth_failed") {
    return "confirm";
  }
  if (kind === "s5" || kind === "s5b") return "none";
  if ((kind === "none" || kind === "s1" || kind === "s1b") && hasSavedCard) {
    return "pay";
  }
  return "none";
}

function actionLabel(action: ChargeRowAction): string | null {
  const copy = billingCopy.arrears;
  switch (action) {
    case "pay":
      return copy.payNow;
    case "confirm":
      return copy.confirmPay;
    case "change_card":
      return copy.changeCard;
    case "confirming":
      return copy.confirmingPay;
    case "opening_bank":
      return copy.openingBank;
    default:
      return null;
  }
}

function cardsMatch(
  current: ChargeNoticeInput["currentCard"],
  attempted: BillingCollectionCard | null | undefined,
): boolean {
  if (!current) return true;
  const currentLast4 = current.last4?.trim() ?? "";
  const attemptedLast4 = attempted?.last4?.trim() ?? "";
  if (!currentLast4 || !attemptedLast4) return false;
  const currentBrand = (current.brand ?? "").trim().toLowerCase();
  const attemptedBrand = (attempted?.brand ?? "").trim().toLowerCase();
  return currentBrand === attemptedBrand && currentLast4 === attemptedLast4;
}

function howYouPayFor(
  kind: ChargeNoticeKind,
  cardRail: BillingArrears["cardRail"],
  invoice: BillingArrearsInvoice | null,
  currentCard?: ChargeNoticeInput["currentCard"],
): ChargeHowYouPay {
  const pm = billingCopy.paymentMethods;
  const wait = isWaitKind(kind);
  if (!wait && cardRail && !cardRail.enabled) {
    return {
      description: cardRail.hasSavedCard
        ? pm.descriptionTransferSaved
        : pm.descriptionTransfer,
      hideCard: true,
      hideActions: true,
      cardNote: null,
      saveHint: null,
    };
  }
  /** W-12: sin riel conocido no hay tarjeta ni acciones. No es S5. */
  if (!wait && !cardRail?.enabled) {
    return {
      description: pm.description,
      hideCard: true,
      hideActions: true,
      cardNote: null,
      saveHint: null,
    };
  }
  const collection = invoice?.collection;
  let cardNote: string | null = null;
  if (kind === "s2" && collection?.card?.expired) {
    const month = String(collection.card.expMonth ?? "").padStart(2, "0");
    const year = String(collection.card.expYear ?? "").slice(-2);
    cardNote = pm.expiredOn(`${month}/${year}`);
  } else if (
    (kind === "s1" || kind === "s1b" || kind === "s2") &&
    collection?.attemptedAt &&
    cardsMatch(currentCard, collection.card)
  ) {
    cardNote = pm.rejectedOn(formatDayMonth(collection.attemptedAt));
  }

  let saveHint: string | null = null;
  if (kind === "s2") {
    saveHint = collection?.chargesOnCardUpdate
      ? pm.chargeOnSave
      : pm.chargeOnSavePayNow;
  }

  return {
    description: wait ? pm.descriptionConfirming : pm.description,
    hideCard: false,
    hideActions: wait || kind === "s2",
    cardNote,
    saveHint,
  };
}

export function resolveChargeNotice(
  input: ChargeNoticeInput,
): ChargeNoticeResult {
  const invoices = input.arrears.invoices;
  const cardRail = input.arrears.cardRail ?? null;
  /** S5 solo si el API manda el riel apagado. Ausente = sin botones de tarjeta. */
  const outOfCardRail = Boolean(cardRail && !cardRail.enabled);
  const cardActionsOn = Boolean(cardRail?.enabled);
  const overlay = input.overlay;
  /** Lo que está en revisión no elige el mensaje; si otro lo necesita, nombra su mes. */
  const payable = payableInvoices(invoices);
  const allUnderReview = invoices.length > 0 && payable.length === 0;
  const primary = pickPrimaryInvoice(payable, outOfCardRail, overlay);
  const primaryKind = primary
    ? invoiceKind(primary, outOfCardRail, overlay)
    : cardRail && !cardRail.enabled
      ? cardRail.hasSavedCard
        ? "s5b"
        : "s5"
      : "none";

  const multi = invoices.length > 1;
  const banner =
    primary && primaryKind !== "none" && primaryKind !== "s5" && primaryKind !== "s5b"
      ? bannerCopy(primaryKind, primary, input.canUpdate, multi)
      : null;

  const waitVisible = isWaitKind(primaryKind);
  const rows: ChargeRowView[] = invoices.map((invoice) => {
    const kind = invoiceKind(invoice, outOfCardRail, overlay);
    const action = rowAction(
      kind,
      input.canUpdate,
      Boolean(cardRail?.hasSavedCard),
      cardActionsOn,
    );
    const primaryRow = primary?.id === invoice.id;
    const notFound = isChargeNotFound(invoice);
    return {
      invoiceId: invoice.id,
      action,
      primary: Boolean(
        primaryRow &&
          !notFound &&
          action !== "none" &&
          action !== "confirming",
      ),
      showRail:
        primaryRow &&
        (isActionKind(kind) || kind === "bank") &&
        kind !== "none" &&
        kind !== "s5" &&
        kind !== "s5b",
      omitDueStatus: isWaitKind(kind) || kind === "review",
      underReview: kind === "review",
      confirmBeforePay:
        notFound && (action === "pay" || action === "confirm"),
      actionLabel: actionLabel(action),
    };
  });

  let grace: ChargeGraceMode = "full";
  if (primaryKind === "bank") grace = "none";
  /** Sin un cargo por avisar, no se pide regularizar lo que quizá ya se pagó. */
  else if (
    waitVisible ||
    allUnderReview ||
    (payable.length > 0 && payable.every(isChargeNotFound))
  ) {
    grace = "short";
  }

  const howYouPay = howYouPayFor(
    primaryKind,
    cardRail,
    primary,
    input.currentCard,
  );

  return {
    banner,
    rows,
    grace,
    /** Con un cargo no encontrado, lo que cobra la tarjeta se dice en su hoja. */
    howYouPay: payable.some(isChargeNotFound)
      ? { ...howYouPay, saveHint: null }
      : howYouPay,
    transferFooter: outOfCardRail && !waitVisible && !allUnderReview,
    primaryInvoiceId: primary?.id ?? null,
  };
}

export function isConfirmingCollection(
  collection: BillingCollection | null | undefined,
): boolean {
  return collection?.state === "confirming";
}
