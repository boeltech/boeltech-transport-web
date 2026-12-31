import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@shared/ui/button";
import { copyToClipboard } from "@shared/utils/copyToClipboard";
import { billingCopy } from "../copy/billingCopy";
import { formatBillingPriceCents } from "../utils/billingFormatters";
import {
  clabeToCopy,
  formatClabeDisplay,
  receiptMailto,
  transferAmountToCopy,
} from "../utils/bankTransfer";

const COPIED_MS = 2_000;

export interface BankTransferDetailsProps {
  bankName: string;
  beneficiary: string;
  clabe: string;
  /** Ausente cuando la cuenta va al corriente. */
  amountCents?: number | null;
  concept?: string | null;
  chargeCount?: number;
  receiptFolio?: string | null;
  /** «¿Ya transferiste?» con el correo. Falso si se puede avisar desde aquí. */
  showReceiptLine?: boolean;
  /** El monto incluye un cargo que se avisó y no se encontró. */
  notFoundNote?: string | null;
}

function CopyRow({
  label,
  display,
  copyValue,
  copyLabel,
  mono = false,
}: {
  label: string;
  display: string;
  copyValue: string;
  copyLabel: string;
  mono?: boolean;
}) {
  const copy = billingCopy.paymentMethods;
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const onCopy = async () => {
    const ok = await copyToClipboard(copyValue);
    if (!ok) {
      setCopied(false);
      setFailed(true);
      return;
    }
    setFailed(false);
    setCopied(true);
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, COPIED_MS);
  };

  return (
    <li className="flex min-h-[3.25rem] items-center gap-2 border-t border-border px-3 py-1.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <span
          className={
            mono
              ? "block select-text break-all font-mono text-sm font-medium sm:break-normal sm:whitespace-nowrap"
              : "block select-text break-words text-sm font-medium"
          }
        >
          {display}
        </span>
        {failed ? (
          <p className="text-xs text-muted-foreground">{copy.copyFailed}</p>
        ) : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={
          copied
            ? "h-11 w-11 shrink-0 bg-success-soft text-success-soft-foreground sm:h-8 sm:w-8"
            : "h-11 w-11 shrink-0 sm:h-8 sm:w-8"
        }
        aria-label={copied ? copy.copied : copyLabel}
        onClick={() => void onCopy()}
      >
        {copied ? (
          <Check className="h-4 w-4" aria-hidden />
        ) : (
          <Copy className="h-4 w-4" aria-hidden />
        )}
      </Button>
      <span className="sr-only" aria-live="polite">
        {failed
          ? copy.copyFailed
          : copied
            ? `${copyLabel}: ${copy.copied}`
            : ""}
      </span>
    </li>
  );
}

export function BankTransferDetails({
  bankName,
  beneficiary,
  clabe,
  amountCents = null,
  concept = null,
  chargeCount = 0,
  receiptFolio = null,
  showReceiptLine = true,
  notFoundNote = null,
}: BankTransferDetailsProps) {
  const copy = billingCopy.paymentMethods;
  const showCharge = amountCents != null && amountCents > 0 && Boolean(concept);

  return (
    <div className="space-y-3">
      <ul
        className="rounded-lg border border-border"
        aria-label={copy.transferListLabel}
      >
        <li className="flex min-h-[3.25rem] items-center px-3 py-1.5">
          <div className="min-w-0 flex-1">
            <span className="block text-xs text-muted-foreground">
              {copy.bankLabel}
            </span>
            <span className="block select-text break-words text-sm font-medium">
              {bankName}
            </span>
          </div>
        </li>
        <CopyRow
          label={copy.beneficiaryLabel}
          display={beneficiary}
          copyValue={beneficiary}
          copyLabel={copy.copyBeneficiary}
        />
        <CopyRow
          label={copy.clabeLabel}
          display={formatClabeDisplay(clabe)}
          copyValue={clabeToCopy(clabe)}
          copyLabel={copy.copyClabe}
          mono
        />
        {showCharge ? (
          <>
            <CopyRow
              label={copy.exactAmountLabel}
              display={formatBillingPriceCents(amountCents)}
              copyValue={transferAmountToCopy(amountCents)}
              copyLabel={copy.copyAmount}
              mono
            />
            <CopyRow
              label={copy.conceptLabel}
              display={concept ?? ""}
              copyValue={concept ?? ""}
              copyLabel={copy.copyConcept}
              mono
            />
          </>
        ) : null}
      </ul>
      {showCharge ? null : (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {copy.whenCharge}
        </p>
      )}
      {showCharge && chargeCount > 1 && !notFoundNote ? (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {copy.oneTransfer(chargeCount)}
        </p>
      ) : null}
      {showCharge && notFoundNote ? (
        <p className="text-[13px] leading-5 text-foreground">{notFoundNote}</p>
      ) : null}
      <p className="text-[13px] leading-5 text-muted-foreground">
        {copy.beneficiaryIssuer}
      </p>
      {showCharge && showReceiptLine ? (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {copy.alreadyTransferred}{" "}
          <a
            className="font-medium text-foreground underline underline-offset-4"
            href={receiptMailto(billingCopy.contact.email, receiptFolio)}
          >
            {copy.sendReceipt}
          </a>
        </p>
      ) : null}
    </div>
  );
}
