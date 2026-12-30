import { AlertWithIcon } from "@shared/ui/alert";
import { financeCopy } from "@features/finance/presentation/copy/financeCopy";

const { failedTitle, failedDescription } = financeCopy.exports.toasts;

export function CsvDownloadFailure() {
  return (
    <AlertWithIcon variant="destructive" title={failedTitle}>
      {failedDescription}
    </AlertWithIcon>
  );
}
