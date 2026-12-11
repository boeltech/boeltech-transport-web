import { describe, expect, it } from "vitest";
import type { DispatchLastDispatch } from "@features/invoicing";
import {
  dispatchSendResultTone,
  formatDispatchHowItLeft,
  formatDispatchRecipientsLabel,
  formatDispatchSendResult,
} from "./formatDispatchLastDispatch";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.workbench.sent;

function buildLast(
  overrides: Partial<DispatchLastDispatch> = {},
): DispatchLastDispatch {
  return {
    recipients: ["cxp@tnorte.mx"],
    failedRecipients: [],
    origin: "period_run",
    actorName: null,
    result: "sent",
    errorMessage: null,
    ...overrides,
  };
}

describe("formatDispatchLastDispatch", () => {
  it("formats recipients with +N", () => {
    expect(formatDispatchRecipientsLabel(null)).toBe(copy.recipientsEmpty);
    expect(
      formatDispatchRecipientsLabel(
        buildLast({ recipients: ["a@x.com", "b@x.com"] }),
      ),
    ).toBe(copy.recipientsMore("a@x.com", 1));
  });

  it("formats how it left by origin", () => {
    expect(formatDispatchHowItLeft(buildLast())).toBe(copy.howPeriodAuto);
    expect(
      formatDispatchHowItLeft(buildLast({ actorName: "Rosa" })),
    ).toBe(copy.howPeriodConfirm);
    expect(
      formatDispatchHowItLeft(
        buildLast({ origin: "invoice", actorName: "Rosa" }),
      ),
    ).toBe(copy.howFromInvoice("Rosa"));
    expect(
      formatDispatchHowItLeft(
        buildLast({ origin: "pending_tab", actorName: "Rosa" }),
      ),
    ).toBe(copy.howFromPending("Rosa"));
  });

  it("formats result including partial bounce", () => {
    expect(formatDispatchSendResult(buildLast())).toBe(copy.resultSent);
    expect(
      formatDispatchSendResult(
        buildLast({
          result: "partial",
          failedRecipients: ["tesoreria@x.com"],
        }),
      ),
    ).toBe(copy.resultPartial("tesoreria@x.com"));
    expect(
      formatDispatchSendResult(buildLast({ result: "failed" })),
    ).toBe(copy.resultFailed);
    expect(
      dispatchSendResultTone(buildLast({ result: "partial" })),
    ).toBe("warning");
  });
});
