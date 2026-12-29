import type { CsvDownload } from "../hooks/useCsvDownload";
import { CsvDownloadButton } from "./CsvDownloadButton";
import { CsvDownloadFailure } from "./CsvDownloadFailure";

interface FinanceExportRowProps {
  copy: { title: string; when: string; description: string; empty: string };
  download: CsvDownload;
}

export function FinanceExportRow({ copy, download }: FinanceExportRowProps) {
  const isEmpty = download.status === "empty";
  const hasFailed = download.status === "failed";

  return (
    <li className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2 sm:px-5">
      <div className="min-w-0 sm:flex-1">
        <p className="text-balance text-sm">
          <span className="font-medium">{copy.title}</span>{" "}
          <span className="text-muted-foreground">{copy.when}</span>
        </p>
        {isEmpty ? null : (
          <p className="hidden text-xs text-muted-foreground sm:block">
            {copy.description}
          </p>
        )}
        <div role="status">
          {isEmpty ? (
            <p className="text-xs text-muted-foreground">{copy.empty}</p>
          ) : null}
        </div>
      </div>
      {hasFailed ? (
        <div className="sm:basis-full">
          <CsvDownloadFailure />
        </div>
      ) : null}
      <CsvDownloadButton
        subject={copy.title}
        status={download.status}
        onClick={() => void download.start()}
      />
    </li>
  );
}
