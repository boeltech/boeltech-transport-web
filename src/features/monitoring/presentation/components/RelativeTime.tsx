import { useEffect, useState } from "react";
import { formatRelativeTime } from "../utils/formatRelativeTime";

const TICK_MS = 30_000;

export interface RelativeTimeProps {
  readonly iso: string | null | undefined;
  readonly className?: string;
  /** Dentro de una frase: «último reporte hace 2 h». */
  readonly inline?: boolean;
}

/**
 * "Hace X min" con tick local ~30 s (sin llamada API).
 */
export function RelativeTime({
  iso,
  className,
  inline = false,
}: RelativeTimeProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const text = formatRelativeTime(iso, nowMs);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <time
      className={className}
      dateTime={iso ?? undefined}
      title={iso ?? undefined}
    >
      {inline ? text.toLowerCase() : text}
    </time>
  );
}
