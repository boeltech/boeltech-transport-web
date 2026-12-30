/**
 * Token de un enlace de correo: `#token=`, que no viaja al servidor, o el
 * `?token=` de los enlaces ya enviados.
 *
 * Se guarda al entrar porque «Saltar al formulario» cambia el `#`. Solo se
 * reemplaza si la URL trae otro.
 *
 * Con `hide`, sale de la dirección y queda en el estado del historial: recargar
 * y volver atrás funcionan, y copiar la dirección no lo comparte.
 */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const readToken = (params: string) =>
  new URLSearchParams(params).get("token")?.trim();

export function useLinkToken({ hide = false } = {}): string | null {
  const navigate = useNavigate();
  const { pathname, hash, search, state } = useLocation();
  const inUrl = readToken(hash.slice(1)) || readToken(search);
  const saved = hide
    ? (state as { linkToken?: string } | null)?.linkToken
    : undefined;
  const current = inUrl || saved || null;
  const [token, setToken] = useState(current);

  if (current && current !== token) setToken(current);

  // También tras «Saltar al formulario», que abre otra entrada del historial.
  const mustSave = hide && !!token && (!!inUrl || saved !== token);
  useEffect(() => {
    if (!mustSave) return;
    const params = new URLSearchParams(search);
    params.delete("token");
    navigate(
      {
        pathname,
        search: params.toString(),
        hash: readToken(hash.slice(1)) ? "" : hash,
      },
      { replace: true, state: { ...(state as object), linkToken: token } },
    );
  }, [mustSave, token, pathname, search, hash, state, navigate]);

  return token;
}
