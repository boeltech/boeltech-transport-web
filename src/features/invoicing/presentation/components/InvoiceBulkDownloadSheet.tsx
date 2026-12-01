import { useState, type ReactNode } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download } from "lucide-react";
import { useActiveClients } from "@features/clients/application";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { AlertWithIcon } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import {
  FieldInlineError,
  FormValidationSummary,
  getRegisterFieldErrorProps,
} from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Progress } from "@shared/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import { formatDate } from "@shared/utils/dateUtils";
import {
  isInvoiceBulkDownloadActive,
  isInvoiceBulkDownloadReady,
  type InvoiceBulkDownloadCriteria,
  type InvoiceBulkDownloadJob,
  type InvoiceBulkDownloadPreview,
} from "@features/invoicing/domain";
import {
  getBulkDownloadInProgressActiveId,
  useCreateInvoiceBulkDownload,
  useDownloadInvoiceBulkDownloadPart,
  useInvoiceBulkDownload,
  useInvoiceBulkDownloadPreview,
  useMyInvoiceBulkDownloads,
} from "../../application/hooks/useInvoiceBulkDownload";
import { invoiceBulkDownloadCopy as copy } from "../copy/invoiceBulkDownloadCopy";
import {
  formatBulkPeriodLabel,
  formatPeriodMonthEs,
  getMexicoCityPeriodMonth,
  getPreviousMexicoCityPeriodMonth,
} from "../utils/invoiceBulkDownloadPeriod";
import {
  invoiceBulkDownloadFormSchema,
  type InvoiceBulkDownloadFormValues,
} from "../validation/invoiceBulkDownloadSchema";

const CLIENT_NONE = "__none__";

export interface InvoiceBulkDownloadSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Deep link / 409: abre en modo estado. */
  initialJobId?: string | null;
}

function defaultFormValues(
  now: Date = new Date(),
): InvoiceBulkDownloadFormValues {
  const previous = getPreviousMexicoCityPeriodMonth(now);
  return {
    periodPreset: "previous",
    periodFrom: previous,
    periodTo: previous,
    clientId: undefined,
    content: "xml_pdf",
    includePayments: true,
    includeCancelled: false,
  };
}

function resolveApiErrorMessage(error: unknown): string {
  if (!isApiError(error)) {
    return copy.error.generic;
  }
  switch (error.code) {
    case "BULK_DOWNLOAD_IN_PROGRESS":
      return copy.error.inProgress;
    case "BULK_DOWNLOAD_OUTSIDE_PLAN_HISTORY": {
      const earliest = error.details?.earliest_allowed_period;
      if (typeof earliest === "string" && earliest.length > 0) {
        return copy.error.outsidePlan(earliest);
      }
      return error.message || copy.error.generic;
    }
    case "BULK_DOWNLOAD_TOO_MANY":
      return copy.error.tooMany;
    case "BULK_DOWNLOAD_EMPTY":
      return copy.error.empty;
    case "BULK_DOWNLOAD_EXPIRED":
      return copy.error.expired;
    case "INVOICE_BULK_DOWNLOAD_DISABLED":
      return copy.error.disabled;
    case "BULK_DOWNLOAD_RANGE_INVALID":
      return error.message || copy.period.maxRange;
    default:
      return error.message || copy.error.generic;
  }
}

function contentLabel(
  content: InvoiceBulkDownloadJob["content"] | InvoiceBulkDownloadFormValues["content"],
): string {
  return content === "xml"
    ? copy.recent.contentXml
    : copy.recent.contentXmlPdf;
}

function recentRowLabel(
  job: InvoiceBulkDownloadJob,
  clientName: string | null,
): string {
  return copy.recent.rowLabel(
    formatBulkPeriodLabel(job.periodFrom, job.periodTo),
    clientName ?? copy.recent.allClients,
    contentLabel(job.content),
  );
}

export function InvoiceBulkDownloadSheet({
  open,
  onOpenChange,
  initialJobId = null,
}: InvoiceBulkDownloadSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="sm:max-w-md overflow-y-auto"
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle>{copy.sheet.title}</SheetTitle>
          <SheetDescription>{copy.sheet.description}</SheetDescription>
        </SheetHeader>
        {open ? (
          <InvoiceBulkDownloadSheetBody
            key={initialJobId ?? "form"}
            initialJobId={initialJobId}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function InvoiceBulkDownloadSheetBody({
  initialJobId = null,
  onClose,
}: {
  initialJobId?: string | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [sessionJobId, setSessionJobId] = useState<string | null>(null);
  const [formMode, setFormMode] = useState(!initialJobId);
  const jobId = formMode ? null : (sessionJobId ?? initialJobId ?? null);

  const form = useForm<InvoiceBulkDownloadFormValues>({
    resolver: zodResolver(
      invoiceBulkDownloadFormSchema,
    ) as Resolver<InvoiceBulkDownloadFormValues>,
    defaultValues: defaultFormValues(),
    mode: "onChange",
  });

  const { data: clients = [] } = useActiveClients({ enabled: true });

  const watched = useWatch({ control: form.control });
  const parsedForm = invoiceBulkDownloadFormSchema.safeParse(watched);
  const formValid = parsedForm.success;

  const selectedClient = clients.find((c) => c.id === watched?.clientId);
  const receiverRfc = selectedClient?.taxId
    ? selectedClient.taxId.trim().toUpperCase()
    : null;

  let criteria: InvoiceBulkDownloadCriteria | null = null;
  if (parsedForm.success) {
    const values = parsedForm.data;
    criteria = {
      periodFrom: values.periodFrom,
      periodTo: values.periodTo,
      receiverRfc,
      content: values.content,
      includePayments: values.includePayments,
      includeCancelled: values.includeCancelled,
    };
  }

  const previewQuery = useInvoiceBulkDownloadPreview(criteria, {
    enabled: !jobId && formValid,
  });

  const jobQuery = useInvoiceBulkDownload(jobId, {
    enabled: Boolean(jobId),
  });

  const recentQuery = useMyInvoiceBulkDownloads(5, {
    enabled: !jobId,
  });

  const createMutation = useCreateInvoiceBulkDownload();
  const downloadMutation = useDownloadInvoiceBulkDownloadPart({
    onSuccess: () => {
      toast({ title: copy.toasts.downloadStarted, variant: "success" });
    },
    onError: (error) => {
      toast({
        title: copy.error.downloadFailed,
        description: resolveApiErrorMessage(error),
        variant: "error",
      });
    },
  });

  const applyPreset = (preset: InvoiceBulkDownloadFormValues["periodPreset"]) => {
    const now = new Date();
    if (preset === "previous") {
      const month = getPreviousMexicoCityPeriodMonth(now);
      form.setValue("periodPreset", preset, { shouldValidate: true });
      form.setValue("periodFrom", month, { shouldValidate: true });
      form.setValue("periodTo", month, { shouldValidate: true });
      return;
    }
    if (preset === "current") {
      const month = getMexicoCityPeriodMonth(now);
      form.setValue("periodPreset", preset, { shouldValidate: true });
      form.setValue("periodFrom", month, { shouldValidate: true });
      form.setValue("periodTo", month, { shouldValidate: true });
      return;
    }
    form.setValue("periodPreset", "custom", { shouldValidate: true });
  };

  const onSubmit = form.handleSubmit(async (values) => {
    const client = clients.find((c) => c.id === values.clientId);
    const payload: InvoiceBulkDownloadCriteria = {
      periodFrom: values.periodFrom,
      periodTo: values.periodTo,
      receiverRfc: client?.taxId ? client.taxId.trim().toUpperCase() : null,
      content: values.content,
      includePayments: values.includePayments,
      includeCancelled: values.includeCancelled,
    };
    try {
      const job = await createMutation.mutateAsync(payload);
      toast({ title: copy.toasts.queued, variant: "success" });
      setFormMode(false);
      setSessionJobId(job.id);
    } catch (error) {
      const activeId = getBulkDownloadInProgressActiveId(error);
      if (activeId) {
        toast({
          title: copy.error.inProgress,
          variant: "warning",
        });
        setFormMode(false);
        setSessionJobId(activeId);
        return;
      }
      toast({
        title: resolveApiErrorMessage(error),
        variant: "error",
      });
    }
  });

  const summaryErrors = collectFieldErrorMessages(form.formState.errors);
  const preview = previewQuery.data;
  const previewEmpty =
    preview != null &&
    preview.invoiceCount === 0 &&
    preview.paymentCount === 0 &&
    preview.filesTotal === 0;
  const canPrepare =
    formValid &&
    preview != null &&
    !previewEmpty &&
    !preview.exceedsLimit &&
    !createMutation.isPending;

  const job = jobQuery.data;
  const statusMode = Boolean(jobId);
  const periodPreset = watched?.periodPreset;
  const periodFrom = watched?.periodFrom;
  const periodTo = watched?.periodTo;
  const clientId = watched?.clientId;
  const content = watched?.content;
  const includePayments = watched?.includePayments ?? true;
  const includeCancelled = watched?.includeCancelled ?? false;

  if (statusMode) {
    return (
      <JobStatusPanel
        job={job}
        isLoading={jobQuery.isLoading}
        isError={jobQuery.isError}
        error={jobQuery.error}
        onRetryForm={() => {
          setFormMode(true);
          setSessionJobId(null);
          form.reset(defaultFormValues());
        }}
        onDownload={(part, fileName) => {
          if (!jobId) return;
          downloadMutation.mutate({ id: jobId, part, fileName });
        }}
        downloading={downloadMutation.isPending}
      />
    );
  }

  const periodHint =
    periodPreset !== "custom" && periodFrom
      ? copy.period.monthHint(formatPeriodMonthEs(periodFrom))
      : null;

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      {summaryErrors.length > 0 && form.formState.isSubmitted ? (
        <FormValidationSummary messages={summaryErrors} />
      ) : null}

      <fieldset className="space-y-2">
        <Legend>{copy.period.label}</Legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["current", copy.period.current],
              ["previous", copy.period.previous],
              ["custom", copy.period.custom],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={periodPreset === value ? "default" : "outline"}
              onClick={() => applyPreset(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        {periodPreset === "custom" ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="bulk-period-from">{copy.period.from}</Label>
              <Input
                id="bulk-period-from"
                type="month"
                {...form.register("periodFrom")}
                {...getRegisterFieldErrorProps(
                  "bulk-period-from",
                  form.formState.errors.periodFrom?.message,
                )}
              />
              <FieldInlineError
                fieldId="bulk-period-from"
                message={form.formState.errors.periodFrom?.message}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulk-period-to">{copy.period.to}</Label>
              <Input
                id="bulk-period-to"
                type="month"
                {...form.register("periodTo")}
                {...getRegisterFieldErrorProps(
                  "bulk-period-to",
                  form.formState.errors.periodTo?.message,
                )}
              />
              <FieldInlineError
                fieldId="bulk-period-to"
                message={form.formState.errors.periodTo?.message}
              />
            </div>
          </div>
        ) : periodHint ? (
          <p className="text-sm text-muted-foreground">{periodHint}</p>
        ) : periodFrom && periodTo ? (
          <p className="text-sm text-muted-foreground">
            {formatBulkPeriodLabel(periodFrom, periodTo)}
          </p>
        ) : null}
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="bulk-client">{copy.client.label}</Label>
        <Select
          value={clientId ?? CLIENT_NONE}
          onValueChange={(value) => {
            form.setValue(
              "clientId",
              value === CLIENT_NONE ? undefined : value,
              { shouldValidate: true },
            );
          }}
        >
          <SelectTrigger id="bulk-client">
            <SelectValue placeholder={copy.client.placeholder} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={CLIENT_NONE}>{copy.client.none}</SelectItem>
            {clients.map((client) => (
              <SelectItem key={client.id} value={client.id}>
                {(client.tradeName || client.legalName) +
                  (client.taxId ? ` · ${client.taxId}` : "")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <fieldset className="space-y-2">
        <Legend>{copy.content.label}</Legend>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={content === "xml_pdf" ? "default" : "outline"}
            onClick={() =>
              form.setValue("content", "xml_pdf", { shouldValidate: true })
            }
          >
            {copy.content.xmlPdf}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={content === "xml" ? "default" : "outline"}
            onClick={() =>
              form.setValue("content", "xml", { shouldValidate: true })
            }
          >
            {copy.content.xmlOnly}
          </Button>
        </div>
      </fieldset>

      <div className="space-y-3">
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            checked={includePayments}
            onCheckedChange={(checked) =>
              form.setValue("includePayments", checked === true, {
                shouldValidate: true,
              })
            }
          />
          <span>
            <span className="font-medium">{copy.includePayments}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {copy.includePaymentsHint}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            checked={includeCancelled}
            onCheckedChange={(checked) =>
              form.setValue("includeCancelled", checked === true, {
                shouldValidate: true,
              })
            }
          />
          <span>{copy.includeCancelled}</span>
        </label>
      </div>

      <PreviewBlock
        loading={previewQuery.isFetching && !preview}
        preview={preview}
        empty={previewEmpty}
        content={content ?? "xml_pdf"}
        error={
          previewQuery.isError
            ? resolveApiErrorMessage(previewQuery.error)
            : null
        }
        onSwitchToXml={() =>
          form.setValue("content", "xml", { shouldValidate: true })
        }
        onAdjustPeriod={() => applyPreset("custom")}
      />

      <RecentDownloads
        jobs={recentQuery.data ?? []}
        clients={clients}
        onOpenJob={(id) => {
          setFormMode(false);
          setSessionJobId(id);
        }}
        onDownload={(id, part, fileName) => {
          downloadMutation.mutate({ id, part, fileName });
        }}
        downloading={downloadMutation.isPending}
      />

      <SheetFooter className="gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose}>
          {copy.cancel}
        </Button>
        <Button type="submit" disabled={!canPrepare}>
          <Download className="mr-2 h-4 w-4" />
          {createMutation.isPending ? "…" : copy.prepare}
        </Button>
      </SheetFooter>
    </form>
  );
}

function Legend({ children }: { children: ReactNode }) {
  return (
    <legend className="text-sm font-medium text-foreground">{children}</legend>
  );
}

function PreviewBlock({
  loading,
  preview,
  empty,
  content,
  error,
  onSwitchToXml,
  onAdjustPeriod,
}: {
  loading: boolean;
  preview: InvoiceBulkDownloadPreview | undefined;
  empty: boolean;
  content: InvoiceBulkDownloadFormValues["content"];
  error: string | null;
  onSwitchToXml: () => void;
  onAdjustPeriod: () => void;
}) {
  if (error) {
    const isDisabled = error === copy.error.disabled;
    const isOutsidePlan = error.startsWith("Tu plan permite");
    if (isDisabled) {
      return (
        <StateCard
          badge={copy.status.disabledBadge}
          tone="neutral"
          title={copy.status.disabledTitle}
          body={copy.status.disabledBody}
        />
      );
    }
    if (isOutsidePlan) {
      return (
        <StateCard
          badge={copy.preview.outsidePlanBadge}
          tone="warning"
          title={error}
          body={copy.preview.outsidePlanBody}
          action={
            <Button type="button" variant="outline" size="sm" onClick={onAdjustPeriod}>
              {copy.preview.adjustPeriod}
            </Button>
          }
        />
      );
    }
    return <AlertWithIcon variant="destructive" title={error} />;
  }
  if (loading) {
    return (
      <p className="text-sm text-muted-foreground">{copy.preview.loading}</p>
    );
  }
  if (!preview) return null;
  if (empty) {
    return (
      <StateCard
        badge={copy.preview.emptyBadge}
        tone="neutral"
        title={copy.preview.emptyTitle}
        body={copy.preview.emptyHint}
        action={
          <Button type="button" variant="outline" size="sm" onClick={onAdjustPeriod}>
            {copy.preview.emptyCta}
          </Button>
        }
      />
    );
  }
  if (preview.exceedsLimit) {
    const totalDocs = preview.invoiceCount + preview.paymentCount;
    return (
      <StateCard
        badge={copy.preview.exceedsBadge}
        tone="warning"
        title={copy.preview.exceedsTitle(totalDocs || preview.filesTotal)}
        body={copy.preview.exceedsBody}
        action={
          content === "xml_pdf" ? (
            <Button type="button" variant="outline" size="sm" onClick={onSwitchToXml}>
              {copy.preview.switchToXml}
            </Button>
          ) : null
        }
      />
    );
  }

  const totalDocs = preview.invoiceCount + preview.paymentCount;
  return (
    <div className="space-y-2 rounded-lg border bg-muted/20 p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{copy.preview.heading}</span>
        <span className="tabular-nums text-muted-foreground">
          {copy.preview.documents(totalDocs || preview.filesTotal)}
        </span>
      </div>
      <ul className="space-y-1 text-muted-foreground">
        <li>{copy.preview.invoices(preview.invoiceCount)}</li>
        <li>{copy.preview.payments(preview.paymentCount)}</li>
        <li>
          {content === "xml"
            ? copy.preview.limitXml(preview.limits.maxDocuments)
            : copy.preview.limitXmlPdf(preview.limits.maxDocuments)}
        </li>
      </ul>
      <p className="text-xs text-muted-foreground">{copy.help}</p>
    </div>
  );
}

function StateCard({
  badge,
  tone,
  title,
  body,
  action,
}: {
  badge: string;
  tone: "info" | "success" | "warning" | "destructive" | "neutral";
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const badgeVariant =
    tone === "success"
      ? "success"
      : tone === "warning"
        ? "warning"
        : tone === "destructive"
          ? "destructive"
          : tone === "info"
            ? "info"
            : "neutral";

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <Badge variant={badgeVariant} tone="soft" className="font-normal">
        {badge}
      </Badge>
      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}

function RecentDownloads({
  jobs,
  clients,
  onOpenJob,
  onDownload,
  downloading,
}: {
  jobs: InvoiceBulkDownloadJob[];
  clients: { id: string; taxId?: string | null; tradeName?: string | null; legalName?: string | null }[];
  onOpenJob: (id: string) => void;
  onDownload: (id: string, part: number, fileName?: string) => void;
  downloading: boolean;
}) {
  const clientNameForRfc = (rfc: string | null): string | null => {
    if (!rfc) return null;
    const match = clients.find(
      (c) => c.taxId?.trim().toUpperCase() === rfc.trim().toUpperCase(),
    );
    return match ? match.tradeName || match.legalName || rfc : rfc;
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{copy.recent.heading}</h3>
      {jobs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.recent.empty}</p>
      ) : (
        <ul className="space-y-2">
          {jobs.map((job) => {
            const label = recentRowLabel(
              job,
              clientNameForRfc(job.receiverRfc),
            );
            const ready = isInvoiceBulkDownloadReady(job.status);
            const expired = job.status === "expired";
            const active = isInvoiceBulkDownloadActive(job.status);

            return (
              <li
                key={job.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span className="min-w-0 truncate text-muted-foreground">
                  {label}
                  {expired ? (
                    <span className="ml-1 text-xs">· {copy.recent.expired}</span>
                  ) : null}
                </span>
                {ready && job.parts[0] ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={downloading}
                    onClick={() =>
                      onDownload(
                        job.id,
                        job.parts[0]!.part,
                        job.parts[0]!.fileName,
                      )
                    }
                  >
                    {copy.recent.downloadZip}
                  </Button>
                ) : active ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenJob(job.id)}
                  >
                    {copy.status.viewInProgress}
                  </Button>
                ) : expired ? (
                  <Badge variant="secondary" className="font-normal">
                    {copy.recent.expired}
                  </Badge>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function JobStatusPanel({
  job,
  isLoading,
  isError,
  error,
  onRetryForm,
  onDownload,
  downloading,
}: {
  job: InvoiceBulkDownloadJob | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  onRetryForm: () => void;
  onDownload: (part: number, fileName?: string) => void;
  downloading: boolean;
}) {
  if (isLoading && !job) {
    return (
      <div className="mt-6 space-y-3">
        <StateCard
          badge={copy.status.queuedBadge}
          tone="info"
          title={copy.status.queuedTitle}
          body={copy.status.queuedBody}
        />
        <Progress value={5} />
      </div>
    );
  }

  if (isError && !job) {
    const message = resolveApiErrorMessage(error);
    return (
      <div className="mt-6 space-y-4">
        <StateCard
          badge={copy.status.failedBadge}
          tone="destructive"
          title={copy.status.failedTitle}
          body={message}
          action={
            <Button type="button" onClick={onRetryForm}>
              {copy.error.retry}
            </Button>
          }
        />
      </div>
    );
  }

  if (!job) return null;

  if (job.status === "expired") {
    return (
      <div className="mt-6 space-y-4">
        <StateCard
          badge={copy.status.expiredBadge}
          tone="neutral"
          title={copy.status.expiredTitle}
          body={copy.status.expiredBody}
          action={
            <Button type="button" variant="outline" onClick={onRetryForm}>
              {copy.status.retryPrepare}
            </Button>
          }
        />
      </div>
    );
  }

  if (job.status === "failed") {
    return (
      <div className="mt-6 space-y-4">
        <StateCard
          badge={copy.status.failedBadge}
          tone="destructive"
          title={copy.status.failedTitle}
          body={job.errorMessage || copy.status.failedBody}
          action={
            <Button type="button" onClick={onRetryForm}>
              {copy.error.retry}
            </Button>
          }
        />
      </div>
    );
  }

  if (isInvoiceBulkDownloadActive(job.status)) {
    const total = Math.max(job.filesTotal, 1);
    const pct = Math.min(
      100,
      Math.round((job.filesDone / total) * 100),
    );
    const queued = job.status === "queued";
    return (
      <div className="mt-6 space-y-4">
        <StateCard
          badge={
            queued ? copy.status.queuedBadge : copy.status.preparingBadge
          }
          tone="info"
          title={
            queued
              ? copy.status.queuedTitle
              : copy.status.preparingTitle(job.filesDone, job.filesTotal)
          }
          body={
            queued ? copy.status.queuedBody : copy.status.preparingBody
          }
        />
        <Progress value={queued ? 5 : pct} />
      </div>
    );
  }

  if (isInvoiceBulkDownloadReady(job.status)) {
    const parts =
      job.parts.length > 0
        ? job.parts
        : [
            {
              part: 1,
              fileName: undefined as string | undefined,
              bytes: 0,
              fileCount: 0,
            },
          ];
    const multi = parts.length > 1;
    const okFiles = Math.max(0, job.filesTotal - job.warningsCount);
    const expiresLabel = job.expiresAt
      ? formatDate(job.expiresAt)
      : "—";
    const periodLabel = formatBulkPeriodLabel(job.periodFrom, job.periodTo);
    const withObs =
      job.status === "completed_with_errors" || job.warningsCount > 0;
    const docs = job.invoiceCount + job.paymentCount || job.filesTotal;

    return (
      <div className="mt-6 space-y-4">
        <StateCard
          badge={
            withObs
              ? copy.status.observationsBadge
              : copy.status.readyBadge
          }
          tone={withObs ? "warning" : "success"}
          title={
            multi
              ? copy.status.readyPartsTitle(parts.length)
              : copy.status.readyTitle
          }
          body={
            withObs
              ? copy.status.observationsBody(
                  okFiles,
                  job.filesTotal,
                  job.warningsCount,
                )
              : multi
                ? copy.status.readyPartsBody(expiresLabel)
                : copy.status.readyBody(periodLabel, docs, expiresLabel)
          }
        />
        <div className="flex flex-col gap-2">
          {parts.map((part) => (
            <Button
              key={part.part}
              type="button"
              variant={multi ? "outline" : "default"}
              disabled={downloading}
              onClick={() => onDownload(part.part, part.fileName)}
            >
              <Download className="mr-2 h-4 w-4" />
              {multi
                ? copy.status.readyPart(part.part, parts.length)
                : copy.downloadZip}
            </Button>
          ))}
        </div>
        <Button type="button" variant="outline" onClick={onRetryForm}>
          {copy.newDownload}
        </Button>
      </div>
    );
  }

  return null;
}
