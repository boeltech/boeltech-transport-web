import { describe, expect, it } from "vitest";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { dispatchRunItemReceiverNotice } from "./dispatchRunItemReceiverNotice";

const copy = dispatchRunsCopy.detail.receiverNotice;

type NoticeInput = Parameters<typeof dispatchRunItemReceiverNotice>[0];

function item(overrides: Partial<NoticeInput> = {}): NoticeInput {
  return {
    itemKind: "ready_to_send",
    billingScope: "primary_transport",
    status: "listed",
    clientId: "c0ffee00-1111-2222-3333-444444444444",
    clientName: "INMOBILIARIA CVA",
    clientRfc: "ICV010101AB1",
    receiverRfc: "L&O950913MSA",
    receiverName: "LUCES & OBRAS SA DE CV",
    ...overrides,
  } as NoticeInput;
}

const LO = "LUCES & OBRAS SA DE CV · L&O950913MSA";

describe("dispatchRunItemReceiverNotice (P9)", () => {
  it("respaldo pendiente (criterio 11): «…que no está en tus clientes…»", () => {
    const notice = dispatchRunItemReceiverNotice(item());
    expect(notice).toEqual({
      variant: "fallback",
      tense: "pending",
      text: copy.fallbackPending(LO, "INMOBILIARIA CVA"),
    });
    expect(notice!.text).toBe(
      "Emitida a LUCES & OBRAS SA DE CV · L&O950913MSA, que no está en tus clientes. El correo irá a los contactos de INMOBILIARIA CVA.",
    );
  });

  it("respaldo enviado (criterio 11): pasado", () => {
    const notice = dispatchRunItemReceiverNotice(item({ status: "sent" }));
    expect(notice!.tense).toBe("sent");
    expect(notice!.text).toBe(
      "Emitida a LUCES & OBRAS SA DE CV · L&O950913MSA, que no estaba en tus clientes. El correo se mandó a los contactos de INMOBILIARIA CVA.",
    );
  });

  it.each(["queued", "failed", "listed"])(
    "estado %s → futuro",
    (status) => {
      expect(dispatchRunItemReceiverNotice(item({ status }))!.tense).toBe(
        "pending",
      );
    },
  );

  it("pierna (criterio 13): split_share → variante split en ambos tiempos", () => {
    const base = {
      billingScope: "split_share",
      clientName: "PIERNA SA",
      clientRfc: "LEG010101AA1",
      receiverRfc: "ABC010101AB2",
      receiverName: null,
    };
    const pending = dispatchRunItemReceiverNotice(item(base));
    expect(pending).toEqual({
      variant: "split",
      tense: "pending",
      text: copy.splitPending("ABC010101AB2", "PIERNA SA"),
    });
    const sent = dispatchRunItemReceiverNotice(item({ ...base, status: "sent" }));
    expect(sent!.text).toBe(copy.splitSent("ABC010101AB2", "PIERNA SA"));
  });

  it("propio (criterio 12): receptor = RFC de la ficha (mayúsculas/espacios) → null", () => {
    expect(
      dispatchRunItemReceiverNotice(item({ receiverRfc: " icv010101ab1 " })),
    ).toBeNull();
  });

  it.each(["XAXX010101000", "XEXX010101000"])(
    "genérico %s (criterio 12) → null",
    (rfc) => {
      expect(
        dispatchRunItemReceiverNotice(item({ receiverRfc: rfc })),
      ).toBeNull();
      expect(
        dispatchRunItemReceiverNotice(
          item({ receiverRfc: rfc, billingScope: "split_share" }),
        ),
      ).toBeNull();
    },
  );

  it("pending_stamp (Faltan por generar) → null", () => {
    expect(
      dispatchRunItemReceiverNotice(item({ itemKind: "pending_stamp" })),
    ).toBeNull();
  });

  it("sin datos: API previa (undefined), receptor null o sin RFC de ficha → null", () => {
    expect(
      dispatchRunItemReceiverNotice(item({ receiverRfc: undefined })),
    ).toBeNull();
    expect(dispatchRunItemReceiverNotice(item({ receiverRfc: null }))).toBeNull();
    expect(dispatchRunItemReceiverNotice(item({ clientRfc: null }))).toBeNull();
    expect(dispatchRunItemReceiverNotice(item({ clientRfc: "" }))).toBeNull();
  });

  it("cliente sin nombre → su RFC; sin ninguno no aplica (no hay RFC con qué comparar)", () => {
    const notice = dispatchRunItemReceiverNotice(item({ clientName: null }));
    expect(notice!.text).toBe(copy.fallbackPending(LO, "ICV010101AB1"));
  });
});
