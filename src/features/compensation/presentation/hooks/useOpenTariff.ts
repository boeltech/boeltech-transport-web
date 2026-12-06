import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { compensationTemplateFichaPath } from "../../application/compensationRoutes";

/** Abrir la ficha de una tarifa (addendum ADR-0085 F8, PRD D11 · CA-9). */
export function useOpenTariff(): (templateId: string) => void {
  const navigate = useNavigate();
  return useCallback((templateId: string) => navigate(compensationTemplateFichaPath(templateId)), [navigate]);
}
