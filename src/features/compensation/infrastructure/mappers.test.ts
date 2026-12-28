import { describe, expect, it } from "vitest";
import {
  mapAssignment,
  mapAssignmentSettlementUsage,
  mapAssignmentSettlementUsageFromApi,
  mapDeactivationImpactFromApi,
  mapAssignmentFromApi,
  mapBatchConflict,
  mapBatchConflictFromApi,
  mapBatchPreviewFromApi,
  mapBatchResultFromApi,
  mapCorridor,
  mapCorridorFromApi,
  mapFrequentCityPair,
  mapFrequentCityPairFromApi,
  mapTemplate,
  mapTemplateFromApi,
} from "./mappers";

describe("compensation mappers", () => {
  it("mapTemplate convierte snake_case a camelCase", () => {
    const mapped = mapTemplate({
      id: "tpl-1",
      name: "Operador foráneo",
      description: null,
      is_active: true,
      rules: [
        {
          id: "rule-1",
          route_type: "long_haul",
          commission_type: "rate_per_km",
          rate_value: 3,
          minimum_guaranteed_amount: 0,
          notes: null,
          sort_order: 0,
        },
      ],
      fixed_allowances: [
        {
          id: "allow-1",
          allowance_type: "meals",
          label: "Comidas",
          amount: 500,
          period: "weekly",
          is_mandatory: true,
        },
        {
          id: "allow-2",
          allowance_type: "employer_contribution",
          label: "Aportación patronal",
          amount: 150,
          period: "monthly",
          is_mandatory: false,
        },
      ],
      deductions: [
        {
          id: "ded-1",
          deduction_type: "savings_fund",
          label: "Fondo de ahorro",
          amount: 200,
          period: "weekly",
          is_mandatory: true,
        },
      ],
      corridor_ids: ["corridor-1"],
      corridors: [
        {
          id: "corridor-1",
          name: "CDMX → MTY",
          origin_ref_type: "city_label",
          origin_ref_value: "CDMX",
          destination_ref_type: "city_label",
          destination_ref_value: "Monterrey",
          fixed_amount: 1500,
          notes: null,
          is_active: true,
        },
      ],
      active_assignments_count: 3,
      created_at: "2026-09-01T00:00:00.000Z",
      updated_at: "2026-09-01T00:00:00.000Z",
    });

    expect(mapped.name).toBe("Operador foráneo");
    expect(mapped.midTripPayoutPolicy).toBe("pay_full_to_each");
    expect(mapped.status).toBe("active");
    expect(mapped.version).toBe(1);
    expect(mapped.familyId).toBe("tpl-1");
    expect(mapped.lockedForEdit).toBe(false);
    expect(mapped.rules[0]?.routeType).toBe("long_haul");
    expect(mapped.fixedAllowances[0]?.amount).toBe(500);
    expect(mapped.fixedAllowances[1]?.allowanceType).toBe("employer_contribution");
    expect(mapped.deductions).toHaveLength(1);
    expect(mapped.deductions[0]?.deductionType).toBe("savings_fund");
    expect(mapped.corridorIds).toEqual(["corridor-1"]);
    expect(mapped.activeAssignmentsCount).toBe(3);
  });

  it("mapTemplate normaliza mid_trip_payout_policy vacío o inválido al default", () => {
    expect(
      mapTemplate({
        id: "tpl-empty-policy",
        name: "Sin policy",
        description: null,
        is_active: true,
        mid_trip_payout_policy: "",
        rules: [],
        fixed_allowances: [],
        corridor_ids: [],
        corridors: [],
      }).midTripPayoutPolicy,
    ).toBe("pay_full_to_each");

    expect(
      mapTemplateFromApi({
        id: "tpl-bad-policy",
        name: "Policy rara",
        description: null,
        isActive: true,
        midTripPayoutPolicy: "not_real" as never,
        rules: [],
        fixedAllowances: [],
        corridorIds: [],
        corridors: [],
      }).midTripPayoutPolicy,
    ).toBe("pay_full_to_each");
  });

  it("mapTemplate usa 0 cuando falta active_assignments_count y deductions vacías", () => {
    const mapped = mapTemplate({
      id: "tpl-empty",
      name: "Vacío",
      description: null,
      is_active: true,
      rules: [],
      fixed_allowances: [],
      corridor_ids: [],
      corridors: [],
    });

    expect(mapped.activeAssignmentsCount).toBe(0);
    expect(mapped.deductions).toEqual([]);
  });

  it("mapTemplateFromApi convierte camelCase post-mapSingleResponse", () => {
    const mapped = mapTemplateFromApi({
      id: "tpl-1",
      name: "Operador foráneo",
      description: null,
      isActive: true,
      status: "active",
      version: 2,
      familyId: "fam-1",
      supersedesTemplateId: "tpl-0",
      lockedForEdit: true,
      rules: [
        {
          id: "rule-1",
          routeType: "long_haul",
          commissionType: "rate_per_km",
          rateValue: 3,
          minimumGuaranteedAmount: 0,
          notes: null,
          sortOrder: 0,
        },
      ],
      fixedAllowances: [
        {
          id: "allow-1",
          allowanceType: "meals",
          label: "Comidas",
          amount: 500,
          period: "weekly",
          isMandatory: true,
        },
      ],
      deductions: [
        {
          id: "ded-1",
          deductionType: "union_dues",
          label: "Cuota sindical",
          amount: 50,
          period: "biweekly",
          isMandatory: true,
        },
      ],
      corridorIds: ["corridor-1"],
      corridors: [
        {
          id: "corridor-1",
          name: "CDMX → MTY",
          originRefType: "city_label",
          originRefValue: "CDMX",
          destinationRefType: "city_label",
          destinationRefValue: "Monterrey",
          fixedAmount: 1500,
          notes: null,
          isActive: true,
        },
      ],
      activeAssignmentsCount: 3,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
    });

    expect(mapped.isActive).toBe(true);
    expect(mapped.status).toBe("active");
    expect(mapped.version).toBe(2);
    expect(mapped.familyId).toBe("fam-1");
    expect(mapped.supersedesTemplateId).toBe("tpl-0");
    expect(mapped.lockedForEdit).toBe(true);
    expect(mapped.rules[0]?.routeType).toBe("long_haul");
    expect(mapped.fixedAllowances[0]?.isMandatory).toBe(true);
    expect(mapped.deductions[0]?.deductionType).toBe("union_dues");
    expect(mapped.corridorIds).toEqual(["corridor-1"]);
    expect(mapped.activeAssignmentsCount).toBe(3);
  });

  it("mapTemplateFromApi usa 0 cuando falta activeAssignmentsCount", () => {
    const mapped = mapTemplateFromApi({
      id: "tpl-empty",
      name: "Vacío",
      description: null,
      isActive: true,
      rules: [],
      fixedAllowances: [],
      corridorIds: [],
      corridors: [],
    });

    expect(mapped.activeAssignmentsCount).toBe(0);
    expect(mapped.deductions).toEqual([]);
  });

  describe("api#59 F1/F4 — motivo de inactivación y de bloqueo", () => {
    const baseRaw = {
      id: "tpl-2",
      name: "Operador foráneo",
      description: null,
      is_active: false,
      status: "inactive",
      version: 2,
      rules: [],
      fixed_allowances: [],
      corridor_ids: [],
      corridors: [],
    };

    it("mapTemplate convierte los cuatro campos snake_case", () => {
      const mapped = mapTemplate({
        ...baseRaw,
        locked_for_edit: true,
        locked_reason: "superseded",
        inactive_reason: "superseded",
        superseded_by_template_id: "tpl-1",
        inactivated_at: "2026-10-01T15:00:00.000Z",
      });

      expect(mapped.lockedReason).toBe("superseded");
      expect(mapped.inactiveReason).toBe("superseded");
      expect(mapped.supersededByTemplateId).toBe("tpl-1");
      expect(mapped.inactivatedAt).toBe("2026-10-01T15:00:00.000Z");
    });

    it("sin los campos (API anterior) no agrega las claves", () => {
      const mapped = mapTemplate(baseRaw);

      expect(mapped).not.toHaveProperty("lockedReason");
      expect(mapped).not.toHaveProperty("inactiveReason");
      expect(mapped).not.toHaveProperty("supersededByTemplateId");
      expect(mapped).not.toHaveProperty("inactivatedAt");
    });

    it("conserva null distinto de ausente", () => {
      const mapped = mapTemplateFromApi({
        id: "tpl-2",
        name: "Operador foráneo",
        description: null,
        isActive: false,
        status: "inactive",
        lockedReason: null,
        inactiveReason: null,
        supersededByTemplateId: null,
        inactivatedAt: null,
        rules: [],
        fixedAllowances: [],
        corridorIds: [],
        corridors: [],
      });

      expect(mapped.lockedReason).toBeNull();
      expect(mapped.inactiveReason).toBeNull();
      expect(mapped.supersededByTemplateId).toBeNull();
      expect(mapped.inactivatedAt).toBeNull();
    });

    it("mapTemplateFromApi acepta manual y used_in_settlements", () => {
      const mapped = mapTemplateFromApi({
        id: "tpl-2",
        name: "Operador foráneo",
        description: null,
        isActive: false,
        status: "inactive",
        lockedForEdit: true,
        lockedReason: "used_in_settlements",
        inactiveReason: "manual",
        rules: [],
        fixedAllowances: [],
        corridorIds: [],
        corridors: [],
      });

      expect(mapped.lockedReason).toBe("used_in_settlements");
      expect(mapped.inactiveReason).toBe("manual");
    });

    it("un motivo desconocido se trata como ausente", () => {
      const mapped = mapTemplate({
        ...baseRaw,
        locked_reason: "otro",
        inactive_reason: "archivada",
      });

      expect(mapped).not.toHaveProperty("lockedReason");
      expect(mapped).not.toHaveProperty("inactiveReason");
    });
  });

  describe("F2b — bloque `family` del listado agrupado", () => {
    const templateBase = {
      id: "tpl-v2",
      name: "Operador Foráneo Estándar",
      description: null,
      is_active: true,
      rules: [],
      fixed_allowances: [],
      corridor_ids: [],
      corridors: [],
    };

    it("mapTemplate convierte el bloque snake_case", () => {
      expect(
        mapTemplate({
          ...templateBase,
          family: {
            versions_count: 3,
            active_version: { id: "tpl-v2", version: 2 },
            draft_version: null,
            superseded_active_assignments_count: 2,
            superseded_scheduled_assignments_count: 0,
          },
        }).family,
      ).toEqual({
        versionsCount: 3,
        activeVersion: { id: "tpl-v2", version: 2 },
        draftVersion: null,
        supersededActiveAssignmentsCount: 2,
        supersededScheduledAssignmentsCount: 0,
      });
    });

    it("mapTemplateFromApi: conteos ausentes → 0", () => {
      expect(
        mapTemplateFromApi({
          id: "tpl-v2",
          name: "Operador Foráneo Estándar",
          description: null,
          isActive: true,
          rules: [],
          fixedAllowances: [],
          corridorIds: [],
          corridors: [],
          family: {
            versionsCount: 2,
            activeVersion: null,
            draftVersion: { id: "tpl-v3", version: 3 },
          },
        }).family,
      ).toEqual({
        versionsCount: 2,
        activeVersion: null,
        draftVersion: { id: "tpl-v3", version: 3 },
        supersededActiveAssignmentsCount: 0,
        supersededScheduledAssignmentsCount: 0,
      });
    });

    it("sin `family` (listado sin agrupar) no agrega la clave", () => {
      expect("family" in mapTemplate(templateBase)).toBe(false);
    });
  });

  describe("api#63 — conflictos del lote, vista previa y programadas", () => {
    const templateBase = {
      id: "tpl-v2",
      name: "Operador Foráneo Estándar",
      description: null,
      is_active: true,
      rules: [],
      fixed_allowances: [],
      corridor_ids: [],
      corridors: [],
      active_assignments_count: 2,
    };

    it("mapTemplate y mapTemplateFromApi leen scheduled_assignments_count", () => {
      expect(
        mapTemplate({ ...templateBase, scheduled_assignments_count: 1 }).scheduledAssignmentsCount,
      ).toBe(1);
      expect(
        mapTemplateFromApi({
          id: "tpl-v2",
          name: "Operador Foráneo Estándar",
          description: null,
          isActive: true,
          rules: [],
          fixedAllowances: [],
          corridorIds: [],
          corridors: [],
          activeAssignmentsCount: 2,
          scheduledAssignmentsCount: 0,
        }).scheduledAssignmentsCount,
      ).toBe(0);
    });

    it("plantilla sin scheduled (API anterior) → undefined, no 0", () => {
      expect(mapTemplate(templateBase).scheduledAssignmentsCount).toBeUndefined();
      expect(
        mapTemplateFromApi({
          id: "tpl-v2",
          name: "Operador Foráneo Estándar",
          description: null,
          isActive: true,
          rules: [],
          fixedAllowances: [],
          corridorIds: [],
          corridors: [],
        }).scheduledAssignmentsCount,
      ).toBeUndefined();
    });

    const fullConflictSnake = {
      employee_id: "emp-fernando",
      code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
      message: "No se puede cerrar la asignación anterior: …",
      reason: "previous_starts_on_or_after",
      employee_full_name: "Fernando Castillo",
      existing_assignment_id: "asg-v1",
      existing_template_id: "tpl-v1",
      existing_template_name: "Operador Foráneo Estándar",
      existing_template_version: 1,
      existing_effective_from: "2026-09-01",
      existing_effective_to: "2026-10-06",
      close_previous_on: null,
      suggested_effective_from: "2026-10-07",
    };

    const fullConflictMapped = {
      employeeId: "emp-fernando",
      code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
      message: "No se puede cerrar la asignación anterior: …",
      reason: "previous_starts_on_or_after",
      employeeFullName: "Fernando Castillo",
      existingAssignmentId: "asg-v1",
      existingTemplateId: "tpl-v1",
      existingTemplateName: "Operador Foráneo Estándar",
      existingTemplateVersion: 1,
      existingEffectiveFrom: "2026-09-01",
      existingEffectiveTo: "2026-10-06",
      closePreviousOn: null,
      suggestedEffectiveFrom: "2026-10-07",
    };

    it("conflicto completo: snake y camel dan lo mismo", () => {
      expect(mapBatchConflict(fullConflictSnake)).toEqual(fullConflictMapped);
      expect(
        mapBatchConflictFromApi({
          employeeId: "emp-fernando",
          code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
          message: "No se puede cerrar la asignación anterior: …",
          reason: "previous_starts_on_or_after",
          employeeFullName: "Fernando Castillo",
          existingAssignmentId: "asg-v1",
          existingTemplateId: "tpl-v1",
          existingTemplateName: "Operador Foráneo Estándar",
          existingTemplateVersion: 1,
          existingEffectiveFrom: "2026-09-01",
          existingEffectiveTo: "2026-10-06",
          closePreviousOn: null,
          suggestedEffectiveFrom: "2026-10-07",
        }),
      ).toEqual(fullConflictMapped);
    });

    it("conflicto de días liquidados con liquidaciones que bloquean", () => {
      const mapped = mapBatchConflict({
        employee_id: "emp-1",
        code: "ASSIGNMENT_PERIOD_SETTLED",
        message: "La liquidación LIQ-0012 …",
        reason: "period_settled",
        existing_assignment_id: null,
        existing_template_id: null,
        blocking_settlements: [
          {
            settlement_id: "set-1",
            settlement_number: "LIQ-0012",
            status: "approved",
            period_start: "2026-09-01",
            period_end: "2026-09-15",
          },
        ],
        blocking_settlements_total: 1,
        min_effective_to: "2026-09-15",
        suggested_effective_from: "2026-09-16",
      });

      expect(mapped.reason).toBe("period_settled");
      expect(mapped.existingAssignmentId).toBeNull();
      expect(mapped.existingTemplateId).toBeNull();
      expect(mapped.blockingSettlements).toEqual([
        {
          settlementId: "set-1",
          settlementNumber: "LIQ-0012",
          status: "approved",
          periodStart: "2026-09-01",
          periodEnd: "2026-09-15",
        },
      ]);
      expect(mapped.blockingSettlementsTotal).toBe(1);
      expect(mapped.minEffectiveTo).toBe("2026-09-15");
      expect(mapped.suggestedEffectiveFrom).toBe("2026-09-16");
    });

    it("conflicto vacío (API anterior): campos nuevos → undefined", () => {
      const mapped = mapBatchConflict({ employee_id: "emp-1", code: "OVERLAPPING_ACTIVE_ASSIGNMENT" });

      expect(mapped).toEqual({ employeeId: "emp-1", code: "OVERLAPPING_ACTIVE_ASSIGNMENT" });
      for (const key of [
        "message",
        "reason",
        "employeeFullName",
        "existingAssignmentId",
        "existingTemplateId",
        "existingTemplateName",
        "existingTemplateVersion",
        "existingEffectiveFrom",
        "existingEffectiveTo",
        "closePreviousOn",
        "suggestedEffectiveFrom",
        "blockingSettlements",
        "blockingSettlementsTotal",
        "minEffectiveTo",
        "employeeSalaryType",
        "mismatches",
      ] as const) {
        expect(mapped[key]).toBeUndefined();
      }
    });

    it("un reason desconocido se trata como ausente", () => {
      expect(
        mapBatchConflict({ ...fullConflictSnake, reason: "ASSIGNMENT_PERIOD_SETTLED" }).reason,
      ).toBeUndefined();
    });

    it("api#60: period_mismatch mapea salary_type y mismatches", () => {
      const mapped = mapBatchConflict({
        employee_id: "emp-1",
        code: "COMPENSATION_PERIOD_MISMATCH",
        message: "No se puede usar esta tarifa…",
        reason: "period_mismatch",
        employee_full_name: "Ana López",
        employee_salary_type: "weekly",
        mismatches: [
          {
            kind: "fixed_allowance",
            id: "all-1",
            label: "Comida",
            period: "monthly",
          },
          {
            kind: "deduction",
            id: "ded-1",
            label: "Ahorro",
            period: "biweekly",
          },
        ],
      });

      expect(mapped).toEqual({
        employeeId: "emp-1",
        code: "COMPENSATION_PERIOD_MISMATCH",
        message: "No se puede usar esta tarifa…",
        reason: "period_mismatch",
        employeeFullName: "Ana López",
        employeeSalaryType: "weekly",
        mismatches: [
          {
            kind: "fixed_allowance",
            id: "all-1",
            label: "Comida",
            period: "monthly",
          },
          {
            kind: "deduction",
            id: "ded-1",
            label: "Ahorro",
            period: "biweekly",
          },
        ],
      });
    });

    it("api#60: employee_salary_type null y mismatch inválido se filtra", () => {
      const mapped = mapBatchConflict({
        employee_id: "emp-1",
        code: "COMPENSATION_PERIOD_MISMATCH",
        reason: "period_mismatch",
        employee_salary_type: null,
        mismatches: [
          { kind: "fixed_allowance", id: "ok", label: "Viáticos", period: "monthly" },
          { kind: "bonus", id: "bad", label: "X", period: "weekly" },
        ],
      });
      expect(mapped.employeeSalaryType).toBeNull();
      expect(mapped.mismatches).toEqual([
        { kind: "fixed_allowance", id: "ok", label: "Viáticos", period: "monthly" },
      ]);
    });

    it("mapBatchResultFromApi conserva los campos nuevos de cada conflicto", () => {
      const result = mapBatchResultFromApi({
        createdCount: 0,
        skippedCount: 1,
        conflicts: [
          {
            employeeId: "emp-fernando",
            code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
            reason: "overlap_close_disabled",
            closePreviousOn: "2026-09-14",
          },
        ],
        created: [],
      });

      expect(result.conflicts[0]).toMatchObject({
        reason: "overlap_close_disabled",
        closePreviousOn: "2026-09-14",
      });
    });

    it("mapBatchPreviewFromApi convierte operadores, conflictos y cierres", () => {
      const preview = mapBatchPreviewFromApi({
        wouldCreateCount: 1,
        wouldSkipCount: 1,
        employees: [
          { employeeId: "emp-1", employeeFullName: "Ana López", outcome: "create" },
          { employeeId: "emp-fernando", employeeFullName: null, outcome: "skip" },
        ],
        conflicts: [
          {
            employeeId: "emp-fernando",
            code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
            reason: "previous_starts_on_or_after",
            existingTemplateVersion: 1,
          },
        ],
        closures: [
          {
            employeeId: "emp-1",
            employeeFullName: "Ana López",
            assignmentId: "asg-ana-v1",
            templateId: "tpl-v1",
            templateName: "Operador Foráneo Estándar",
            templateVersion: 1,
            effectiveFrom: "2026-08-01",
            effectiveTo: null,
            closeTo: "2026-08-31",
          },
        ],
      });

      expect(preview).toEqual({
        wouldCreateCount: 1,
        wouldSkipCount: 1,
        employees: [
          {
            employeeId: "emp-1",
            employeeFullName: "Ana López",
            outcome: "create",
            suggestedEffectiveFrom: null,
            minEffectiveFrom: null,
            payRhythm: null,
            currentPeriod: null,
            nextPeriodStart: null,
            firstUnpaidTripDay: null,
            scheduled: null,
            timeline: [],
          },
          {
            employeeId: "emp-fernando",
            employeeFullName: null,
            outcome: "skip",
            suggestedEffectiveFrom: null,
            minEffectiveFrom: null,
            payRhythm: null,
            currentPeriod: null,
            nextPeriodStart: null,
            firstUnpaidTripDay: null,
            scheduled: null,
            timeline: [],
          },
        ],
        conflicts: [
          {
            employeeId: "emp-fernando",
            code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
            reason: "previous_starts_on_or_after",
            existingTemplateVersion: 1,
          },
        ],
        closures: [
          {
            employeeId: "emp-1",
            employeeFullName: "Ana López",
            assignmentId: "asg-ana-v1",
            templateId: "tpl-v1",
            templateName: "Operador Foráneo Estándar",
            templateVersion: 1,
            effectiveFrom: "2026-08-01",
            effectiveTo: null,
            closeTo: "2026-08-31",
          },
        ],
      });
    });

    it("mapBatchPreviewFromApi mapea campos C1 (min, periodo, scheduled)", () => {
      const preview = mapBatchPreviewFromApi({
        wouldCreateCount: 1,
        wouldSkipCount: 0,
        employees: [
          {
            employeeId: "emp-juan",
            employeeFullName: "Juan Pérez",
            outcome: "create",
            suggestedEffectiveFrom: "2026-12-07",
            minEffectiveFrom: "2026-12-07",
            payRhythm: "weekly",
            currentPeriod: { start: "2026-12-07", end: "2026-12-13" },
            nextPeriodStart: "2026-12-14",
            firstUnpaidTripDay: null,
            scheduled: {
              assignmentId: "asg-fut",
              templateName: "Foráneo estándar",
              templateVersion: 2,
              effectiveFrom: "2026-12-16",
            },
            timeline: [],
          },
        ],
      });

      expect(preview.employees[0]).toMatchObject({
        suggestedEffectiveFrom: "2026-12-07",
        minEffectiveFrom: "2026-12-07",
        payRhythm: "weekly",
        currentPeriod: { start: "2026-12-07", end: "2026-12-13" },
        nextPeriodStart: "2026-12-14",
        firstUnpaidTripDay: null,
        scheduled: {
          assignmentId: "asg-fut",
          templateName: "Foráneo estándar",
          templateVersion: 2,
          effectiveFrom: "2026-12-16",
        },
      });
    });

    it("mapBatchPreviewFromApi distingue sin pagos de un API sin el dato (ST-20)", () => {
      const settledOf = (extra: { lastSettledDay?: string | null }) =>
        mapBatchPreviewFromApi({
          wouldCreateCount: 1,
          wouldSkipCount: 0,
          employees: [{ employeeId: "emp-juan", outcome: "create", ...extra }],
        }).employees[0]?.lastSettledDay;

      expect(settledOf({ lastSettledDay: "2026-12-06" })).toBe("2026-12-06");
      expect(settledOf({ lastSettledDay: null })).toBeNull();
      expect(settledOf({})).toBeUndefined();
    });

    it("vista previa sin listas → arreglos vacíos", () => {
      expect(mapBatchPreviewFromApi({ wouldCreateCount: 0, wouldSkipCount: 0 })).toEqual({
        wouldCreateCount: 0,
        wouldSkipCount: 0,
        employees: [],
        conflicts: [],
        closures: [],
      });
    });
  });

  describe("asignación usada en una liquidación (is_used_in_settlement)", () => {
    const rawSnake = {
      id: "asg-1",
      employee_id: "emp-1",
      template_id: "tpl-1",
      effective_from: "2026-08-01",
      effective_to: null,
      is_active: false,
    };
    const rawCamel = {
      id: "asg-1",
      employeeId: "emp-1",
      templateId: "tpl-1",
      effectiveFrom: "2026-08-01",
      effectiveTo: null,
      isActive: false,
    };

    it.each([true, false])("conserva el valor %s", (value) => {
      expect(mapAssignment({ ...rawSnake, is_used_in_settlement: value }).isUsedInSettlement).toBe(
        value,
      );
      expect(
        mapAssignmentFromApi({ ...rawCamel, isUsedInSettlement: value }).isUsedInSettlement,
      ).toBe(value);
    });

    it("sin el campo (API anterior) queda undefined, no false", () => {
      expect(mapAssignment(rawSnake).isUsedInSettlement).toBeUndefined();
      expect(mapAssignmentFromApi(rawCamel).isUsedInSettlement).toBeUndefined();
    });

    it("CA-U4: mapea settlements_count / settlementsCount", () => {
      expect(
        mapAssignment({ ...rawSnake, settlements_count: 3, is_used_in_settlement: true })
          .settlementsCount,
      ).toBe(3);
      expect(
        mapAssignmentFromApi({
          ...rawCamel,
          settlementsCount: 3,
          isUsedInSettlement: true,
        }).settlementsCount,
      ).toBe(3);
      expect(mapAssignment(rawSnake).settlementsCount).toBeUndefined();
    });

    it("mapea assigned_by_name / assignedByName (display; UUID queda en assignedBy)", () => {
      expect(
        mapAssignment({
          ...rawSnake,
          assigned_by: "66d10682-f191-4a6d-91a4-268de3fa0558",
          assigned_by_name: "Marco Aurelio",
        }),
      ).toMatchObject({
        assignedBy: "66d10682-f191-4a6d-91a4-268de3fa0558",
        assignedByName: "Marco Aurelio",
      });
      expect(
        mapAssignmentFromApi({
          ...rawCamel,
          assignedBy: "66d10682-f191-4a6d-91a4-268de3fa0558",
          assignedByName: "Sofia Ruiz",
        }),
      ).toMatchObject({
        assignedBy: "66d10682-f191-4a6d-91a4-268de3fa0558",
        assignedByName: "Sofia Ruiz",
      });
      expect(mapAssignment(rawSnake).assignedByName).toBeNull();
      expect(mapAssignmentFromApi(rawCamel).assignedByName).toBeNull();
    });

    it("TEC-B F5: mapea next_change y next_pay_date (null / objeto / ausente)", () => {
      expect(mapAssignment(rawSnake).nextChange).toBeUndefined();
      expect(mapAssignment(rawSnake).nextPayDate).toBeUndefined();

      expect(
        mapAssignment({
          ...rawSnake,
          next_change: null,
          next_pay_date: null,
        }),
      ).toMatchObject({ nextChange: null, nextPayDate: null });

      expect(
        mapAssignment({
          ...rawSnake,
          next_change: {
            assignment_id: "asg-next",
            template_name: "Local estándar",
            template_version: "3",
            effective_from: "2027-01-04T00:00:00.000Z",
          },
          next_pay_date: "2026-12-14",
        }),
      ).toMatchObject({
        nextChange: {
          assignmentId: "asg-next",
          templateName: "Local estándar",
          templateVersion: 3,
          effectiveFrom: "2027-01-04",
        },
        nextPayDate: "2026-12-14",
      });

      expect(
        mapAssignmentFromApi({
          ...rawCamel,
          nextChange: {
            assignmentId: "asg-next",
            templateName: "Local estándar",
            templateVersion: 3,
            effectiveFrom: "2027-01-04",
          },
          nextPayDate: "2026-12-14",
        }),
      ).toMatchObject({
        nextChange: {
          assignmentId: "asg-next",
          templateName: "Local estándar",
          templateVersion: 3,
          effectiveFrom: "2027-01-04",
        },
        nextPayDate: "2026-12-14",
      });
    });

    it("CA-U4: mapea fila de pago de una asignación", () => {
      expect(
        mapAssignmentSettlementUsage({
          id: "stl-1",
          settlement_number: "LIQ-1",
          period_start: "2026-11-16",
          period_end: "2026-11-30",
          status: "disbursed",
          settlement_kind: "regular",
          net_amount: "1250.5",
          currency: "MXN",
          disbursed_at: "2026-12-01T18:00:00.000Z",
        }),
      ).toMatchObject({
        id: "stl-1",
        settlementNumber: "LIQ-1",
        netAmount: 1250.5,
        currency: "MXN",
      });
      expect(
        mapAssignmentSettlementUsageFromApi({
          id: "stl-1",
          settlementNumber: "LIQ-1",
          periodStart: "2026-11-16",
          periodEnd: "2026-11-30",
          status: "disbursed",
          settlementKind: "regular",
          netAmount: 1250.5,
          currency: "MXN",
          disbursedAt: null,
        }).settlementNumber,
      ).toBe("LIQ-1");
    });

    it("las asignaciones creadas en lote también lo llevan", () => {
      const result = mapBatchResultFromApi({
        createdCount: 1,
        skippedCount: 0,
        conflicts: [],
        created: [{ ...rawCamel, isUsedInSettlement: false }],
      });
      expect(result.created[0].isUsedInSettlement).toBe(false);
    });
  });

  it("mapCorridor convierte refs y monto", () => {
    const mapped = mapCorridor({
      id: "corridor-1",
      name: "CDMX → MTY",
      origin_ref_type: "city_label",
      origin_ref_value: "CDMX",
      destination_ref_type: "city_label",
      destination_ref_value: "Monterrey",
      fixed_amount: 1500,
      notes: null,
      is_active: true,
    });

    expect(mapped.originRefType).toBe("city_label");
    expect(mapped.fixedAmount).toBe(1500);
  });

  it("mapCorridorFromApi convierte camelCase post-mapSingleResponse", () => {
    const mapped = mapCorridorFromApi({
      id: "corridor-1",
      name: "CDMX → MTY",
      originRefType: "city_label",
      originRefValue: "CDMX",
      destinationRefType: "city_label",
      destinationRefValue: "Monterrey",
      fixedAmount: 1500,
      notes: null,
      isActive: true,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
    });

    expect(mapped.originRefType).toBe("city_label");
    expect(mapped.originRefValue).toBe("CDMX");
    expect(mapped.destinationRefValue).toBe("Monterrey");
    expect(mapped.fixedAmount).toBe(1500);
    expect(mapped.isActive).toBe(true);
  });

  it("mapFrequentCityPair convierte snake_case a camelCase", () => {
    const mapped = mapFrequentCityPair({
      origin_city: "Guadalajara",
      destination_city: "Tijuana",
      origin_state: "Jalisco",
      destination_state: "Baja California",
      trip_count: 12,
      last_used_at: "2026-09-15T18:00:00.000Z",
    });

    expect(mapped.originCity).toBe("Guadalajara");
    expect(mapped.destinationCity).toBe("Tijuana");
    expect(mapped.originState).toBe("Jalisco");
    expect(mapped.destinationState).toBe("Baja California");
    expect(mapped.tripCount).toBe(12);
    expect(mapped.lastUsedAt).toBe("2026-09-15T18:00:00.000Z");
  });

  it("mapFrequentCityPairFromApi conserva camelCase post-mapSingleResponse", () => {
    const mapped = mapFrequentCityPairFromApi({
      originCity: "CDMX",
      destinationCity: "Monterrey",
      originState: null,
      destinationState: "Nuevo León",
      tripCount: 3,
      lastUsedAt: "2026-09-20T12:00:00.000Z",
    });

    expect(mapped.originCity).toBe("CDMX");
    expect(mapped.destinationCity).toBe("Monterrey");
    expect(mapped.originState).toBeNull();
    expect(mapped.destinationState).toBe("Nuevo León");
    expect(mapped.tripCount).toBe(3);
    expect(mapped.lastUsedAt).toBe("2026-09-20T12:00:00.000Z");
  });
});

describe("compensation mappers — uso y borrado de la tarifa (ADR-0085 F8)", () => {
  const base = { id: "tpl-u", name: "Usada", description: null, rules: [], corridors: [] };

  it("mapTemplate lee conteos, deletable y el motivo", () => {
    const mapped = mapTemplate({
      ...base,
      is_active: true,
      fixed_allowances: [],
      corridor_ids: [],
      settlements_count: 14,
      assignments_count: 3,
      deletable: false,
      delete_blocked_reason: "used_in_settlements",
    });
    expect(mapped).toMatchObject({
      settlementsCount: 14,
      assignmentsCount: 3,
      deletable: false,
      deleteBlockedReason: "used_in_settlements",
    });
  });

  it("mapTemplateFromApi lee los mismos campos en camelCase", () => {
    const mapped = mapTemplateFromApi({
      ...base,
      isActive: true,
      fixedAllowances: [],
      corridorIds: [],
      settlementsCount: 0,
      assignmentsCount: 2,
      deletable: false,
      deleteBlockedReason: "has_assignments",
    });
    expect(mapped).toMatchObject({ settlementsCount: 0, assignmentsCount: 2, deleteBlockedReason: "has_assignments" });
  });

  it("sin los campos (API anterior) no inventa deletable", () => {
    const mapped = mapTemplateFromApi({ ...base, isActive: true, fixedAllowances: [], corridorIds: [] });
    expect(mapped.deletable).toBeUndefined();
    expect(mapped.settlementsCount).toBeUndefined();
  });

  it("mapDeactivationImpactFromApi separa vigentes y programadas", () => {
    const impact = mapDeactivationImpactFromApi({
      templateId: "tpl-u",
      on: "2026-12-06",
      active: [{ assignmentId: "a1", employeeId: "e1", employeeFullName: "Ana", effectiveFrom: "2026-10-01", effectiveTo: null }],
      scheduled: [{ assignmentId: "a2", employeeId: "e2", effectiveFrom: "2026-12-20" }],
    });
    expect(impact.active[0]).toEqual({ assignmentId: "a1", employeeId: "e1", employeeFullName: "Ana", effectiveFrom: "2026-10-01", effectiveTo: null });
    expect(impact.scheduled[0]).toMatchObject({ employeeFullName: null, effectiveTo: null });
  });
});
