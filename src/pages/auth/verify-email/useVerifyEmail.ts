import { authApi } from "@features/auth/infrastructure";
import { useLinkCheck } from "../useLinkCheck";

export const verifyEmailQueryKey = (token: string) =>
  ["auth", "verify-email", token] as const;

/**
 * Verifica al abrir: repetir el enlace vuelve a dar éxito. No toca al usuario
 * guardado en el dispositivo, porque el enlace puede ser de otra persona; el
 * panel consulta el perfil al abrir.
 */
export function useVerifyEmail(token: string) {
  return useLinkCheck({
    queryKey: verifyEmailQueryKey(token),
    queryFn: () => authApi.verifyEmail(token),
    enabled: true,
    gcTime: Infinity,
  });
}
