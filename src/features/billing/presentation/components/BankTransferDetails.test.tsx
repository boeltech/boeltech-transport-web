import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { billingCopy } from "../copy/billingCopy";
import { BankTransferDetails } from "./BankTransferDetails";

const FIXTURE_CLABE = "000123000456789014";

const copyToClipboard = vi.fn();

vi.mock("@shared/utils/copyToClipboard", () => ({
  copyToClipboard: (...args: unknown[]) => copyToClipboard(...args),
}));

afterEach(() => {
  copyToClipboard.mockReset();
  vi.useRealTimers();
});

describe("BankTransferDetails", () => {
  it("muestra los cinco renglones y copia CLABE, monto y concepto", async () => {
    copyToClipboard.mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <BankTransferDetails
        bankName="Banco de prueba"
        beneficiary="Beneficiario de prueba"
        clabe={FIXTURE_CLABE}
        amountCents={259028}
        concept="TLXC26110012"
        chargeCount={1}
        receiptFolio="TLXC-2611-0012"
      />,
    );

    expect(screen.getByText("000 123 00045678901 4")).toBeInTheDocument();
    expect(screen.getByText("$2,590.28")).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.paymentMethods.beneficiaryIssuer),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: billingCopy.paymentMethods.copyClabe }),
    );
    expect(copyToClipboard).toHaveBeenCalledWith(FIXTURE_CLABE);

    await user.click(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.copyAmount,
      }),
    );
    expect(copyToClipboard).toHaveBeenCalledWith("2590.28");

    await user.click(
      screen.getByRole("button", {
        name: billingCopy.paymentMethods.copyConcept,
      }),
    );
    expect(copyToClipboard).toHaveBeenCalledWith("TLXC26110012");

    const receipt = screen.getByRole("link", {
      name: billingCopy.paymentMethods.sendReceipt,
    });
    expect(receipt).toHaveAttribute(
      "href",
      `mailto:${billingCopy.contact.email}?subject=TLXC-2611-0012`,
    );
    expect(receipt.getAttribute("href")).not.toContain(FIXTURE_CLABE);
    expect(receipt.getAttribute("href")).not.toContain("Beneficiario");
  });

  it("al corriente no muestra monto ni concepto", () => {
    render(
      <BankTransferDetails
        bankName="Banco de prueba"
        beneficiary="Beneficiario de prueba"
        clabe={FIXTURE_CLABE}
      />,
    );
    expect(
      screen.getByText(billingCopy.paymentMethods.whenCharge),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.paymentMethods.exactAmountLabel),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: billingCopy.paymentMethods.sendReceipt,
      }),
    ).not.toBeInTheDocument();
  });

  it("al copiar muestra la palomita 2 segundos y la anuncia", async () => {
    copyToClipboard.mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <BankTransferDetails
        bankName="Banco de prueba"
        beneficiary="Beneficiario de prueba"
        clabe={FIXTURE_CLABE}
        amountCents={259028}
        concept="TLXC26110012"
        chargeCount={1}
        receiptFolio="TLXC-2611-0012"
      />,
    );

    await user.click(
      screen.getByRole("button", { name: billingCopy.paymentMethods.copyClabe }),
    );
    expect(
      screen.getByRole("button", { name: billingCopy.paymentMethods.copied }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `${billingCopy.paymentMethods.copyClabe}: ${billingCopy.paymentMethods.copied}`,
      ),
    ).toBeInTheDocument();

    await waitFor(
      () => {
        expect(
          screen.getByRole("button", {
            name: billingCopy.paymentMethods.copyClabe,
          }),
        ).toBeInTheDocument();
      },
      { timeout: 2_500 },
    );
  });

  it("si copiar falla, avisa y deja el texto", async () => {
    copyToClipboard.mockResolvedValue(false);
    const user = userEvent.setup();
    render(
      <BankTransferDetails
        bankName="Banco de prueba"
        beneficiary="Beneficiario de prueba"
        clabe={FIXTURE_CLABE}
        amountCents={259028}
        concept="TLXC26110012"
        chargeCount={2}
        receiptFolio="TLXC-2611-0012"
      />,
    );

    expect(
      screen.getByText(billingCopy.paymentMethods.oneTransfer(2)),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: billingCopy.paymentMethods.copyClabe }),
    );
    expect(
      screen.getAllByText(billingCopy.paymentMethods.copyFailed).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("000 123 00045678901 4")).toBeInTheDocument();
  });
});
