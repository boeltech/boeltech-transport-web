/**
 * Copy del alcance por producto y la nav en dos niveles (pedido
 * 2026-11-25-consola-cuentas-y-fichas · F1 · X8/X9). Archivo propio para no
 * tocar `opsCopy.ts` mientras el polish ops-ds 0.2 sigue sin commit.
 */
export const opsProductCopy = {
  scope: {
    label: "Alcance",
    all: "Todos los productos",
    triggerAria: "Alcance por producto",
    notice: (product: string) => `Mostrando solo ${product}`,
    noticeWithCounts: (product: string, shown: number, total: number) =>
      `Mostrando solo ${product}: ${shown} de ${total} ${total === 1 ? "cuenta" : "cuentas"}.`,
    showAll: "Ver todos los productos",
    saveError: "No se pudo guardar el alcance. Se mantiene el anterior.",
  },
  nav: {
    transversalAria: "Secciones",
    productSectionAria: (product: string) => `Secciones de ${product}`,
    plansAndAddons: "Planes y addons",
    satCatalogs: "Catálogos SAT",
  },
} as const;
