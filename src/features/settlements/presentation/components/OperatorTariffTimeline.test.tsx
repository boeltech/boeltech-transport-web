import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "@/test/renderWithTheme";
import { OperatorTariffTimeline } from "./OperatorTariffTimeline";

vi.mock("@features/compensation/application/hooks", () => ({
  useTemplateAssignments: () => ({
    data: {
      data: [
        {
          id: "asg-current",
          templateName: "Local estándar",
          templateVersion: 3,
          effectiveFrom: "2026-08-16",
          effectiveTo: null,
          isActive: true,
        },
        {
          id: "asg-next",
          templateName: "Foráneo estándar",
          templateVersion: 2,
          effectiveFrom: "2026-12-16",
          effectiveTo: null,
          isActive: true,
        },
      ],
      pagination: { total: 2 },
    },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("@shared/utils/dateUtils", () => ({
  getTodayString: () => "2026-12-10",
}));

describe("OperatorTariffTimeline", () => {
  it("R2F3-7: fin «sin fin» y etiqueta del tramo programado", () => {
    renderWithTheme(<OperatorTariffTimeline employeeId="emp-1" />);

    const timeline = screen.getByTestId("tariff-timeline");
    expect(timeline).toBeInTheDocument();
    expect(screen.getByTestId("tariff-timeline-marks")).toHaveTextContent(/sin fin/i);
    // El programado no debe quedar sin label (barra o leyenda).
    expect(timeline).toHaveTextContent(/Foráneo/i);
  });
});
