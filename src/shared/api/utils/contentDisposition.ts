/**
 * Parsea `Content-Disposition` (filename* UTF-8 o filename="…").
 * SoT del basename de descarga cuando el API lo emite (pedido nomenclatura única).
 */
export function parseContentDispositionFileName(
  header: string | undefined | null,
): string | null {
  if (!header) return null;
  const utf8 = /filename\*=(?:UTF-8''|utf-8'')([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    const encoded = utf8[1].trim().replace(/^"|"$/g, "");
    try {
      return decodeURIComponent(encoded);
    } catch {
      return encoded;
    }
  }
  const quoted = /filename="([^"]+)"/i.exec(header);
  if (quoted?.[1]) return quoted[1];
  const plain = /filename=([^;]+)/i.exec(header);
  return plain?.[1]?.trim().replace(/^"|"$/g, "") ?? null;
}

/** Preferir CD del response; `fallback` solo si falta el header. */
export function resolveDownloadFileName(
  headers: Record<string, unknown> | undefined,
  fallback: string,
): string {
  const raw =
    headers?.["content-disposition"] ?? headers?.["Content-Disposition"];
  const fromHeader = parseContentDispositionFileName(
    typeof raw === "string" ? raw : undefined,
  );
  return fromHeader ?? fallback;
}
