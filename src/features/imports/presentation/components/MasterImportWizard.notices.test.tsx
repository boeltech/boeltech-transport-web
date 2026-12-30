/** ST-5: la revisión avisa cuántos empleados quedarán como Mensual. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { ImportNotice, ImportPreviewResult } from "../../domain";
import { importsCopy } from "../copy/importsCopy";
import { MasterImportWizard } from "./MasterImportWizard";

const state = vi.hoisted(() => ({ preview: undefined as unknown }));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));
vi.mock("../../application", () => {
  const mutation = () => ({ mutate: vi.fn(), isPending: false });
  return {
    useCommitImport: mutation,
    useDownloadImportJobErrors: mutation,
    useDownloadImportTemplate: mutation,
    useValidateImport: (options: { onSuccess: (result: unknown) => void }) => ({
      mutate: () => options.onSuccess(state.preview),
      isPending: false,
    }),
  };
});

async function review(notices: ImportNotice[], over: Partial<ImportPreviewResult> = {}) {
  state.preview = {
    id: "job-1",
    status: "validated",
    rowCount: 3,
    validCount: 3,
    errorCount: 0,
    previewRows: [],
    errors: [],
    notices,
    optionsDefaults: { updateExisting: true, skipErrors: true },
    ...over,
  };
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <MasterImportWizard open onOpenChange={vi.fn()} entityType="employees" lockEntityType />
    </MemoryRouter>,
  );
  await user.upload(
    screen.getByLabelText(importsCopy.wizard.upload.chooseFile),
    new File(["first_name\nJuan\n"], "empleados.csv", { type: "text/csv" }),
  );
  await user.click(screen.getByRole("button", { name: importsCopy.wizard.upload.next }));
}

const next = () => screen.getByRole("button", { name: importsCopy.wizard.validate.next });

describe("MasterImportWizard · frecuencia de pago", () => {
  beforeEach(() => {
    state.preview = undefined;
  });

  it.each([
    [
      3,
      "3 empleados no traen frecuencia de pago y quedarán como Mensual. Si cobran por semana o quincena, llena esa columna antes de importar.",
    ],
    [
      1,
      "1 empleado no trae frecuencia de pago y quedará como Mensual. Si cobra por semana o quincena, llena esa columna antes de importar.",
    ],
  ])("avisa con el número (%i) y deja continuar", async (count, text) => {
    await review([{ code: "salary_type_defaulted", count }]);
    expect(within(screen.getByRole("alert")).getByText(text)).toBeInTheDocument();
    expect(next()).toBeEnabled();
  });

  it.each<[string, ImportNotice[]]>([
    ["sin avisos", []],
    ["en cero", [{ code: "salary_type_defaulted", count: 0 }]],
    ["código desconocido", [{ code: "otro", count: 2 }]],
  ])("%s: no muestra nada", async (_name, notices) => {
    await review(notices);
    expect(next()).toBeEnabled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("un valor no válido sale como problema de su fila", async () => {
    const message = "Frecuencia de pago: escribe weekly, biweekly o monthly.";
    await review([], {
      validCount: 2,
      errorCount: 1,
      errors: [{ rowNumber: 4, codes: ["ROW_VALIDATION"], messages: [message], fields: ["salary_type"] }],
    });
    expect(screen.getByText(`Fila 4: ${message}`)).toBeInTheDocument();
  });
});
