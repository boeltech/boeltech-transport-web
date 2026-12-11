import { describe, expect, it } from "vitest";
import {
  compensationAgreementFormSchema,
  compensationAgreementRuleSchema,
  driverAdvanceFormSchema,
  driverAdvanceEditSchema,
  previewSettlementQuerySchema,
  createSettlementFormSchema,
  disburseSettlementFormSchema,
} from "./settlementSchemas";

describe("Settlement Validation Schemas (Fase 0)", () => {
  describe("compensationAgreementFormSchema", () => {
    it("valida un acuerdo compuesto con sueldo base semanal y reglas por ruta (ADR-0086)", () => {
      const compositeData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        hasFixedSalary: true,
        fixedSalaryAmount: 3500,
        fixedSalaryPeriod: "weekly" as const,
        isSalaryGuaranteed: true,
        currency: "MXN" as const,
        effectiveFrom: "2026-09-01",
        rules: [
          {
            routeType: "long_haul" as const,
            commissionType: "rate_per_km" as const,
            rateValue: 2.5,
            minimumGuaranteedAmount: 500,
            notes: "Comisi?n for?nea est?ndar",
          },
          {
            routeType: "local" as const,
            commissionType: "none" as const,
            rateValue: 0,
            minimumGuaranteedAmount: 0,
            notes: "Local sin comisi?n",
          },
        ],
        notes: "Esquema compuesto piloto",
      };

      const result = compensationAgreementFormSchema.safeParse(compositeData);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.hasFixedSalary).toBe(true);
        expect(result.data.fixedSalaryAmount).toBe(3500);
        expect(result.data.rules).toHaveLength(2);
      }
    });

    it("valida un acuerdo v?lido con tarifa por km (legacy ADR-0085)", () => {
      const validData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        calculationType: "rate_per_km" as const,
        baseRate: 0,
        ratePerKm: 2.5,
        percentageRate: 0,
        helperDailyRate: 0,
        currency: "MXN" as const,
        effectiveFrom: "2026-08-01",
        effectiveTo: "2026-12-31",
        notes: "Acuerdo semestral",
      };

      const result = compensationAgreementFormSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it("rechaza si effectiveFrom es posterior a effectiveTo", () => {
      const invalidData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        calculationType: "fixed_per_trip" as const,
        baseRate: 500,
        effectiveFrom: "2026-09-01",
        effectiveTo: "2026-08-01",
      };

      const result = compensationAgreementFormSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toContain("effectiveTo");
      }
    });

    it("rechaza si hay reglas con routeType duplicado (H2)", () => {
      const duplicateRulesData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        hasFixedSalary: true,
        fixedSalaryAmount: 3000,
        effectiveFrom: "2026-09-01",
        rules: [
          {
            routeType: "long_haul" as const,
            commissionType: "rate_per_km" as const,
            rateValue: 3.0,
          },
          {
            routeType: "long_haul" as const,
            commissionType: "fixed_per_trip" as const,
            rateValue: 500,
          },
        ],
      };

      const result = compensationAgreementFormSchema.safeParse(duplicateRulesData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((issue) => issue.path.includes("rules"))).toBe(true);
      }
    });

    it("rechaza si no tiene ni sueldo fijo ni reglas ni tarifas legacy (H2)", () => {
      const emptyData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        hasFixedSalary: false,
        fixedSalaryAmount: 0,
        rules: [],
        baseRate: 0,
        ratePerKm: 0,
        percentageRate: 0,
        helperDailyRate: 0,
        effectiveFrom: "2026-09-01",
      };

      const result = compensationAgreementFormSchema.safeParse(emptyData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((issue) => issue.path.includes("rules"))).toBe(true);
      }
    });
  });

  describe("compensationAgreementRuleSchema", () => {
    it("valida una regla v?lida por tipo de ruta", () => {
      const rule = {
        routeType: "long_haul" as const,
        commissionType: "rate_per_km" as const,
        rateValue: 3.2,
        minimumGuaranteedAmount: 400,
        notes: "Tarifa carretera federal",
      };
      const result = compensationAgreementRuleSchema.safeParse(rule);
      expect(result.success).toBe(true);
    });

    it("rechaza una regla con tarifa negativa", () => {
      const rule = {
        routeType: "local" as const,
        commissionType: "fixed_per_trip" as const,
        rateValue: -50,
      };
      const result = compensationAgreementRuleSchema.safeParse(rule);
      expect(result.success).toBe(false);
    });
  });

  describe("driverAdvanceFormSchema", () => {
    it("valida un anticipo de viaje positivo con submitForApproval por defecto true", () => {
      const validData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        amount: 1500,
        category: "travel_advance" as const,
        paymentMethod: "bank_transfer" as const,
        bankReference: "SPEI-00123",
      };

      const result = driverAdvanceFormSchema.safeParse(validData);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.submitForApproval).toBe(true);
      }
    });

    it("acepta tripId uuid opcional o vacío", () => {
      const withTrip = driverAdvanceFormSchema.safeParse({
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        tripId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        amount: 1500,
        category: "travel_advance" as const,
        paymentMethod: "bank_transfer" as const,
      });
      expect(withTrip.success).toBe(true);

      const emptyTrip = driverAdvanceFormSchema.safeParse({
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        tripId: "",
        amount: 1500,
        category: "travel_advance" as const,
        paymentMethod: "bank_transfer" as const,
      });
      expect(emptyTrip.success).toBe(true);
    });

    it("driverAdvanceEditSchema incluye tripId opcional", () => {
      const result = driverAdvanceEditSchema.safeParse({
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        tripId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        amount: 1500,
        category: "travel_advance" as const,
        paymentMethod: "bank_transfer" as const,
        bankReference: "",
        notes: "",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.tripId).toBe("a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11");
      }
    });

    it("acepta categoría loan", () => {
      const result = driverAdvanceFormSchema.safeParse({
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        amount: 800,
        category: "loan" as const,
        paymentMethod: "bank_transfer" as const,
      });
      expect(result.success).toBe(true);
    });

    it("rechaza un monto no positivo o indefinido", () => {
      const invalidData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        amount: 0,
        category: "fuel" as const,
      };

      const result = driverAdvanceFormSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("El monto debe ser mayor a 0");
      }

      const undefinedAmount = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        category: "fuel" as const,
      };
      const resultUndef = driverAdvanceFormSchema.safeParse(undefinedAmount);
      expect(resultUndef.success).toBe(false);
      if (!resultUndef.success) {
        expect(resultUndef.error.issues[0]?.message).toBe("El monto debe ser mayor a 0");
      }
    });
  });

  describe("previewSettlementQuerySchema", () => {
    it("valida query de preview con periodo congruente", () => {
      const validData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
      };

      const result = previewSettlementQuerySchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it("rechaza fechas con formato err?neo", () => {
      const invalidData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "01/08/2026",
        periodEnd: "15/08/2026",
      };

      const result = previewSettlementQuerySchema.safeParse(invalidData);
      expect(result.success).toBe(false);
    });
  });

  describe("createSettlementFormSchema", () => {
    it("valida creaci?n de liquidaci?n con anticipos y sin customItems", () => {
      const validData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
        tripIds: ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"],
        advancesToApply: [
          {
            advanceId: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
            amountToDeduct: 1000,
          },
        ],
        customItems: [],
        submitForApproval: true,
      };

      const result = createSettlementFormSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it("TB4-P3-3: acepta motive fuera de ciclo", () => {
      const result = createSettlementFormSchema.safeParse({
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
        motive: "finiquito",
        notes: "Nota libre",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.motive).toBe("finiquito");
        expect(result.data.notes).toBe("Nota libre");
      }
      expect(
        createSettlementFormSchema.safeParse({
          employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
          periodStart: "2026-08-01",
          periodEnd: "2026-08-15",
          motive: "otro",
        }).success,
      ).toBe(false);
    });

    it("rechaza anticipos con amountToDeduct menor o igual a 0", () => {
      const invalidData = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
        advancesToApply: [
          {
            advanceId: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
            amountToDeduct: 0,
          },
        ],
      };

      const result = createSettlementFormSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("El monto a deducir debe ser mayor a 0");
      }
    });

    it("rechaza partidas de tipo calculado en customItems", () => {
      // CEO-2 (ADR-0099 F6c, D24): el alta ya admite partidas manuales; solo tipos manuales.
      const calculatedType = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
        customItems: [
          {
            itemType: "trip_commission",
            description: "Comisión capturada a mano",
            amount: 500,
          },
        ],
      };

      expect(createSettlementFormSchema.safeParse(calculatedType).success).toBe(false);
    });

    it("D24: acepta un bono manual en el alta", () => {
      const result = createSettlementFormSchema.safeParse({
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
        customItems: [{ itemType: "bonus", description: "Bono de puntualidad", amount: 500 }],
      });
      expect(result.success).toBe(true);
    });

    it("E10.6: el ajuste exige sentido; descripción y monto obligatorios", () => {
      const base = {
        employeeId: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
        periodStart: "2026-08-01",
        periodEnd: "2026-08-15",
      };
      const noDirection = createSettlementFormSchema.safeParse({
        ...base,
        customItems: [{ itemType: "adjustment", description: "Ajuste", amount: 50 }],
      });
      expect(noDirection.success).toBe(false);
      if (!noDirection.success) {
        expect(noDirection.error.issues[0]?.path).toEqual(["customItems", 0, "isDeduction"]);
      }

      const empty = createSettlementFormSchema.safeParse({
        ...base,
        customItems: [{ itemType: "penalty_deduction", description: "", amount: 0 }],
      });
      expect(empty.success).toBe(false);

      const withDirection = createSettlementFormSchema.safeParse({
        ...base,
        customItems: [{ itemType: "adjustment", description: "Ajuste", amount: 50, isDeduction: true }],
      });
      expect(withDirection.success).toBe(true);
    });
  });

  describe("disburseSettlementFormSchema", () => {
    it("valida dispersi?n con folio y m?todo", () => {
      const validData = {
        disbursementMethod: "bank_transfer" as const,
        disbursementReference: "SPEI-BBVA-9944",
        disbursedAt: "2026-08-16T12:00:00Z",
        notes: "Dispersi?n quincenal",
      };

      const result = disburseSettlementFormSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it("rechaza referencia bancaria con solo espacios en blanco tras trim", () => {
      const invalidData = {
        disbursementMethod: "bank_transfer" as const,
        disbursementReference: "   ",
        disbursedAt: "2026-08-16T12:00:00Z",
        notes: "",
      };

      const result = disburseSettlementFormSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("La referencia o folio de pago es obligatoria");
      }
    });

    it("aplica trim a disbursementReference y notes", () => {
      const dataWithSpaces = {
        disbursementMethod: "bank_transfer" as const,
        disbursementReference: "  SPEI-998811  ",
        disbursedAt: "  2026-08-16T12:00:00Z  ",
        notes: "  Pago efectuado  ",
      };

      const result = disburseSettlementFormSchema.safeParse(dataWithSpaces);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.disbursementReference).toBe("SPEI-998811");
        expect(result.data.disbursedAt).toBe("2026-08-16T12:00:00Z");
        expect(result.data.notes).toBe("Pago efectuado");
      }
    });

    it("H7: rechaza una fecha de pago futura antes de llamar al API", () => {
      const inOneHour = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const result = disburseSettlementFormSchema.safeParse({
        disbursementMethod: "cash" as const,
        disbursementReference: "REF-1",
        disbursedAt: inOneHour,
        notes: "",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe("La fecha de pago no puede ser futura");
      }
    });

    it("H7: tolera el desfase de reloj entre navegador y servidor", () => {
      const inTwoMinutes = new Date(Date.now() + 2 * 60 * 1000).toISOString();
      const result = disburseSettlementFormSchema.safeParse({
        disbursementMethod: "cash" as const,
        disbursementReference: "REF-1",
        disbursedAt: inTwoMinutes,
        notes: "",
      });

      expect(result.success).toBe(true);
    });
  });
});
