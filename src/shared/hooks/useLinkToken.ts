/**
 * Token de un enlace de correo: `#token=`, que no viaja al servidor, o el
 * `?token=` de los enlaces ya enviados.
 *
 * Se guarda al entrar porque «Saltar al formulario» cambia el `#`. Solo se
 * reemplaza si la URL trae otro.
 */
import { useState } from "react";
import { useLocation } from "react-router-dom";

const readToken = (params: string) =>
  new URLSearchParams(params).get("token")?.trim();

export function useLinkToken(): string | null {
  const { hash, search } = useLocation();
  const fromUrl = readToken(hash.slice(1)) || readToken(search) || null;
  const [token, setToken] = useState(fromUrl);

  if (fromUrl && fromUrl !== token) setToken(fromUrl);

  return token;
}
