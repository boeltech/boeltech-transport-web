import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/** Un tramo de la miga de la topbar (F-V5-1). Sin `href` = página actual. */
export interface OpsTopbarCrumb {
  label: string;
  href?: string;
}

interface OpsTopbarTrailValue {
  trail: OpsTopbarCrumb[] | null;
  setTrail: (trail: OpsTopbarCrumb[] | null) => void;
}

const OpsTopbarTrailContext = createContext<OpsTopbarTrailValue | null>(null);

/**
 * Título o miga de la topbar (polish ops-ds 0.2, F-7 y F-V5-1). Las fichas
 * publican su miga («Cuentas / {cuenta} / {producto}»); el resto de pantallas
 * muestra el nombre de su sección del nav.
 */
export function OpsTopbarTrailProvider({ children }: { children: ReactNode }) {
  const [trail, setTrail] = useState<OpsTopbarCrumb[] | null>(null);
  const value = useMemo(() => ({ trail, setTrail }), [trail]);
  return (
    <OpsTopbarTrailContext.Provider value={value}>
      {children}
    </OpsTopbarTrailContext.Provider>
  );
}

export function useOpsTopbarTrailValue(): OpsTopbarCrumb[] | null {
  return useContext(OpsTopbarTrailContext)?.trail ?? null;
}

/** Publica la miga mientras la página está montada. `null` = sin miga aún. */
export function useOpsTopbarTrail(trail: OpsTopbarCrumb[] | null): void {
  const setTrail = useContext(OpsTopbarTrailContext)?.setTrail;
  const key = trail ? JSON.stringify(trail) : "";
  useEffect(() => {
    if (!setTrail) return;
    setTrail(key ? (JSON.parse(key) as OpsTopbarCrumb[]) : null);
    return () => setTrail(null);
  }, [key, setTrail]);
}
