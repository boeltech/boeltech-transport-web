import { SettingsPageShell } from "@shared/ui/page-shells";
import { BillingSchemesCompactCard } from "../components/BillingSchemesCompactCard";
import { billingSchemesCopy } from "../copy/billingSchemesCopy";
import { settingsHubCopy } from "../copy/settingsHubCopy";

const copy = billingSchemesCopy.page;
/** A1-13 · mismo grupo que Datos para facturar. */
const groupTitle = settingsHubCopy.groups.facturacion.title;

/**
 * Capa A — catálogo de frecuencias de envío (solo CRUD de cadencia).
 * El ritual Mandar vive en Correo del periodo; aquí no se embebe.
 * W19: «Ir a Correo del periodo» vive en el header de la card (el shell de
 * Configuración no tiene slot de acciones de página).
 */
export function BillingSchemesPage() {
  return (
    <SettingsPageShell
      sectionTitle={groupTitle}
      title={copy.title}
      description={copy.description}
    >
      <BillingSchemesCompactCard />
    </SettingsPageShell>
  );
}
