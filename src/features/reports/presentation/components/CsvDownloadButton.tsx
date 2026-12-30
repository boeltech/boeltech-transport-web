import { useEffect, useRef } from "react";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { reportsCopy } from "../copy/reportsCopy";
import type { CsvDownloadStatus } from "../hooks/useCsvDownload";

interface CsvDownloadButtonProps {
  /** Qué se descarga; completa el nombre accesible. */
  subject: string;
  status: CsvDownloadStatus;
  onClick: () => void;
  className?: string;
}

const copy = reportsCopy.exports.button;

export function CsvDownloadButton({
  subject,
  status,
  onClick,
  className,
}: CsvDownloadButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const wasPreparing = useRef(false);
  const isPreparing = status === "preparing";

  // El botón se deshabilita al preparar y pierde el foco: se devuelve si nadie más lo tomó.
  useEffect(() => {
    if (wasPreparing.current && !isPreparing && document.activeElement === document.body) {
      ref.current?.focus();
    }
    wasPreparing.current = isPreparing;
  }, [isPreparing]);

  const label = isPreparing
    ? copy.preparing
    : status === "failed"
      ? copy.retry
      : copy.download;

  return (
    <Button
      ref={ref}
      variant="outline"
      size="sm"
      className={cn("h-11 w-full text-sm sm:h-8 sm:w-auto sm:text-xs", className)}
      isLoading={isPreparing}
      disabled={status === "empty"}
      aria-label={`${label}: ${subject}`}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}
