import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { BillingDispatchRunItem } from "../../domain/billingDispatchRun.types";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { DispatchRunReadyTable } from "./DispatchRunReadyTable";

function buildItem(
  partial: Partial<BillingDispatchRunItem> &
    Pick<BillingDispatchRunItem, "id" | "documentKind" | "clientId">,
): BillingDispatchRunItem {
  return {
    itemKind: "ready_to_send",
    tripId: null,
    invoiceId: null,
    paymentId: null,
    billingScope: null,
    status: "listed",
    folio: null,
    emailMessageId: null,
    errorMessage: null,
    sentAt: null,
    createdAt: "2026-08-08T12:00:00.000Z",
    updatedAt: "2026-08-08T12:00:00.000Z",
    ...partial,
  };
}

describe("DispatchRunReadyTable", () => {
  it("renderiza columnas Folio · Cliente · Estado sin Id ni monto", () => {
    render(
      <DispatchRunReadyTable
        items={[
          buildItem({
            id: "1",
            documentKind: "invoice",
            clientId: "c1",
            clientName: "Acme",
            folio: "A-10",
            invoiceId: "abcd1234-efgh-ijkl-mnop-qrstuvwx9999",
          }),
        ]}
      />,
    );

    expect(
      screen.getByRole("columnheader", {
        name: dispatchRunsCopy.detail.table.folio,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: dispatchRunsCopy.detail.table.client,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: dispatchRunsCopy.detail.table.status,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", {
        name: dispatchRunsCopy.detail.table.id,
      }),
    ).toBeNull();
    expect(screen.queryByRole("columnheader", { name: /Monto/i })).toBeNull();
    expect(screen.getByText("A-10")).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.queryByText("abcd…9999")).toBeNull();
    expect(
      screen.getByText(dispatchRunsCopy.detail.table.readyStatus),
    ).toBeInTheDocument();
  });

  it("trunca folio UUID opaco (REP) a 8 caracteres", () => {
    render(
      <DispatchRunReadyTable
        items={[
          buildItem({
            id: "2",
            documentKind: "rep",
            clientId: "c2",
            clientName: "Beta",
            folio: "9802301f-f80c-4378-a7f0-8d2ef1688ce8",
            paymentId: "d1e6aaaa-bbbb-cccc-dddd-eeeeeeee9d94",
          }),
        ]}
      />,
    );

    expect(screen.getByText("9802301f")).toBeInTheDocument();
    expect(
      screen.queryByText("9802301f-f80c-4378-a7f0-8d2ef1688ce8"),
    ).not.toBeInTheDocument();
  });
});

describe("DispatchRunReadyTable · aviso por fila del receptor (P9)", () => {
  const cva = {
    clientId: "c-cva",
    clientName: "INMOBILIARIA CVA",
    clientRfc: "ICV010101AB1",
  } as const;

  it("criterio 11: celda Cliente = ficha + aviso ámbar del receptor fuera del padrón", () => {
    render(
      <DispatchRunReadyTable
        items={[
          buildItem({
            id: "lo",
            documentKind: "invoice",
            ...cva,
            folio: "A-120",
            receiverRfc: "L&O950913MSA",
            receiverName: "LUCES & OBRAS SA DE CV",
          }),
        ]}
      />,
    );
    expect(
      screen.getByText("INMOBILIARIA CVA · ICV010101AB1"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("dispatch-run-item-receiver-notice"),
    ).toHaveTextContent(
      "Emitida a LUCES & OBRAS SA DE CV · L&O950913MSA, que no está en tus clientes. El correo irá a los contactos de INMOBILIARIA CVA.",
    );
  });

  it("criterio 11: ya enviada → pasado", () => {
    render(
      <DispatchRunReadyTable
        items={[
          buildItem({
            id: "lo",
            documentKind: "invoice",
            ...cva,
            status: "sent",
            receiverRfc: "L&O950913MSA",
            receiverName: "LUCES & OBRAS SA DE CV",
          }),
        ]}
      />,
    );
    expect(
      screen.getByTestId("dispatch-run-item-receiver-notice"),
    ).toHaveTextContent(
      "Emitida a LUCES & OBRAS SA DE CV · L&O950913MSA, que no estaba en tus clientes. El correo se mandó a los contactos de INMOBILIARIA CVA.",
    );
  });

  it("criterio 12: propio y XAXX sin aviso; REP de la factura L&O sí lo tiene", () => {
    render(
      <DispatchRunReadyTable
        items={[
          buildItem({
            id: "own",
            documentKind: "invoice",
            ...cva,
            folio: "A-1",
            receiverRfc: "ICV010101AB1",
          }),
          buildItem({
            id: "xaxx",
            documentKind: "invoice",
            ...cva,
            folio: "A-2",
            receiverRfc: "XAXX010101000",
          }),
          buildItem({
            id: "rep",
            documentKind: "rep",
            ...cva,
            folio: "REP-1",
            receiverRfc: "L&O950913MSA",
            receiverName: "LUCES & OBRAS SA DE CV",
          }),
        ]}
      />,
    );
    const notices = screen.getAllByTestId("dispatch-run-item-receiver-notice");
    expect(notices).toHaveLength(1);
    expect(notices[0]!.closest("tr")).toHaveTextContent("REP-1");
  });

  it("criterio 13: ítem de pierna con otro RFC → variante split", () => {
    render(
      <DispatchRunReadyTable
        items={[
          buildItem({
            id: "leg",
            documentKind: "invoice",
            clientId: "c-leg",
            clientName: "PIERNA SA",
            clientRfc: "LEG010101AA1",
            billingScope: "split_share",
            receiverRfc: "ABC010101AB2",
            receiverName: null,
          }),
        ]}
      />,
    );
    expect(
      screen.getByTestId("dispatch-run-item-receiver-notice"),
    ).toHaveTextContent(
      dispatchRunsCopy.detail.receiverNotice.splitPending(
        "ABC010101AB2",
        "PIERNA SA",
      ),
    );
  });

  it("API previa sin receiver_rfc: sin aviso (degrada a hoy)", () => {
    render(
      <DispatchRunReadyTable
        items={[
          buildItem({ id: "old", documentKind: "invoice", ...cva }),
        ]}
      />,
    );
    expect(
      screen.queryByTestId("dispatch-run-item-receiver-notice"),
    ).not.toBeInTheDocument();
  });
});
