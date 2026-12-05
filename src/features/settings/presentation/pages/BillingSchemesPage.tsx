import { SettingsPageShell } from "@shared/ui/page-shells";
import { BillingSchemesCompactCard } from "../components/BillingSchemesCompactCard";
import { billingSchemesCopy } from "../copy/billingSchemesCopy";

const copy = billingSchemesCopy.page;

/**
 * Capa A — catálogo de frecuencias de envío (solo CRUD de cadencia).
 * El ritual Mandar vive en Correo del periodo; aquí no se embebe.
 * W19: «Ir a Correo del periodo» vive en el header de la card (el shell de
 * Configuración no tiene slot de acciones de página).
 */
export function BillingSchemesPage() {
  return (
    <SettingsPageShell
      sectionTitle={copy.title}
      title={copy.title}
      description={copy.description}
    >
      <BillingSchemesCompactCard />
    </SettingsPageShell>
  );
}
