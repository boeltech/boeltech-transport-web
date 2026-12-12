import { describe, expect, it } from "vitest";

import { tripDetailCopy } from "../../copy";
import {
  requiresCargoOperateConfirm,
  resolveCargoOperateConfirmCopy,
} from "./cargoOperateConfirm";

const copy = tripDetailCopy.cargo.action;

describe("requiresCargoOperateConfirm", () => {
  it("opción B: confirma deliver, return y cancel; no pickup", () => {
    expect(requiresCargoOperateConfirm("pickup")).toBe(false);
    expect(requiresCargoOperateConfirm("deliver")).toBe(true);
    expect(requiresCargoOperateConfirm("return")).toBe(true);
    expect(requiresCargoOperateConfirm("cancel")).toBe(true);
  });
});

describe("resolveCargoOperateConfirmCopy", () => {
  it("Entregar cita descripción y no es destructive", () => {
    const resolved = resolveCargoOperateConfirmCopy("deliver", "Harina 50 kg");
    expect(resolved.title).toBe(copy.confirmDeliverTitle);
    expect(resolved.description).toContain("«Harina 50 kg»");
    expect(resolved.description).toContain("entregada");
    expect(resolved.confirmLabel).toBe(copy.confirmDeliver);
    expect(resolved.discardLabel).toBe(copy.keepOperateState);
    expect(resolved.destructive).toBe(false);
  });

  it("Devolver cita descripción y anuncia planear retorno", () => {
    const resolved = resolveCargoOperateConfirmCopy("return", "Zapatos");
    expect(resolved.title).toBe(copy.confirmReturnTitle);
    expect(resolved.description).toContain("«Zapatos»");
    expect(resolved.description).toContain("planear el retorno");
    expect(resolved.confirmLabel).toBe(copy.confirmReturn);
    expect(resolved.destructive).toBe(false);
  });

  it("Cancelar es destructive y cita descripción", () => {
    const resolved = resolveCargoOperateConfirmCopy("cancel", "Acero");
    expect(resolved.title).toBe(copy.confirmCancelTitle);
    expect(resolved.description).toContain("«Acero»");
    expect(resolved.description).toContain("cancelada");
    expect(resolved.confirmLabel).toBe(copy.confirmCancel);
    expect(resolved.destructive).toBe(true);
  });

  it("sin descripción usa cuerpo genérico (P2 fallback)", () => {
    const deliver = resolveCargoOperateConfirmCopy("deliver", "  ");
    expect(deliver.description).not.toContain("«");
    expect(deliver.description).toMatch(/Se marcará como entregada/);

    const cancel = resolveCargoOperateConfirmCopy("cancel", null);
    expect(cancel.description).not.toContain("«");
    expect(cancel.description).toMatch(/La carga quedará cancelada/);
  });
});
