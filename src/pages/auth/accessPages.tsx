/* eslint-disable react-refresh/only-export-components */
/** Páginas del acceso que se bajan antes de abrirlas: con `lazy`, React sostiene
 * «Cargando…» 300 ms aunque el archivo esté. Si falta o falló: `lazyWithRetry`. */
import { useState, type ComponentType } from "react";
import { lazyWithRetry } from "@shared/lib/lazyWithRetry";

export function accessPage(importFn: () => Promise<{ default: ComponentType }>) {
  let ready: ComponentType | undefined;
  const LazyPage = lazyWithRetry(importFn);
  function AccessPage() {
    // Se elige al montar: cambiarla después borraría lo escrito.
    const [Page] = useState<ComponentType>(() => ready ?? LazyPage);
    return <Page />;
  }
  const preload = () => importFn().then((m) => void (ready = m.default), () => {});
  return Object.assign(AccessPage, { preload });
}
export const AuthLayout = accessPage(() => import("@widgets/layout/ui/AuthLayout"));
export const LoginPage = accessPage(() => import("@/pages/auth/login"));
export const FindCompanyPage = accessPage(() => import("@/pages/auth/find-company"));
export const ForgotPasswordPage = accessPage(() => import("@/pages/auth/forgot-password"));

/** Se llaman al abrir la pantalla: en celular ningún cursor avisa antes. */
export const prepareLogin = () => [AuthLayout, LoginPage].forEach((page) => void page.preload());
export const prepareAccess = () =>
  [LoginPage, FindCompanyPage, ForgotPasswordPage].forEach((page) => void page.preload());
