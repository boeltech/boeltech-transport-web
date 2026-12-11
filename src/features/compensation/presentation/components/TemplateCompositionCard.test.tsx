import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TemplateCompositionCard } from "./TemplateCompositionCard";
import type { CompensationTemplate } from "../../domain/entities";

vi.mock("../../application/hooks", () => ({
  useDeleteCompensationTemplate: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useActivateCompensationTemplate: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useDeactivateCompensationTemplate: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useCreateCompensationTemplateVersion: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useTemplateAssignments: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => false,
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const baseTemplate: CompensationTemplate = {
  id: "tpl-1",
  name: "Operador foráneo",
  description: "Esquema estándar para rutas largas",
  isActive: true,
  status: "active",
  version: 1,
  familyId: "tpl-1",
  supersedesTemplateId: null,
  lockedForEdit: false,
  rules: [
    {
      routeType: "long_haul",
      commissionType: "rate_per_km",
      rateValue: 4.5,
      minimumGuaranteedAmount: 0,
    },
  ],
  fixedAllowances: [],
  deductions: [],
  corridorIds: [],
  corridors: [],
  activeAssignmentsCount: 0,
};

function renderCard(
  template: CompensationTemplate = baseTemplate,
  options?: { isExpanded?: boolean },
) {
  const onToggleExpand = vi.fn();
  render(
    <MemoryRouter>
      <TemplateCompositionCard
        template={template}
        isExpanded={options?.isExpanded ?? false}
        onToggleExpand={onToggleExpand}
      />
    </MemoryRouter>,
  );
  return { onToggleExpand };
}

describe("TemplateCompositionCard", () => {
  it("renders collapsed summary with metrics", () => {
    renderCard();

    expect(screen.getByText("Operador foráneo")).toBeInTheDocument();
    expect(screen.getByText("Esquema estándar para rutas largas")).toBeInTheDocument();
    expect(screen.getByText("reglas")).toBeInTheDocument();
    expect(screen.getByText(/Cuando viaje foráneo/i)).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("shows incomplete badge when template has no rules or corridors", () => {
    renderCard({
      ...baseTemplate,
      name: "Borrador",
      rules: [],
    });

    expect(screen.getByText("Falta reglas o rutas")).toBeInTheDocument();
  });

  it("expands panel with aria attributes when toggled", async () => {
    const user = userEvent.setup();
    const { onToggleExpand } = renderCard(baseTemplate, { isExpanded: false });

    const toggle = screen.getByRole("button", {
      name: /Expandir tarifa Operador foráneo/i,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    expect(onToggleExpand).toHaveBeenCalledTimes(1);
  });

  it("renders expanded composition panel", () => {
    renderCard(baseTemplate, { isExpanded: true });

    const toggle = screen.getByRole("button", {
      name: /Contraer tarifa Operador foráneo/i,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("region", {
        name: /Composición de la tarifa Operador foráneo/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Composición")).toBeInTheDocument();
    expect(screen.getByText("Rutas vinculadas")).toBeInTheDocument();
    expect(screen.getByLabelText("Reglas por ruta")).toBeInTheDocument();
  });
});
