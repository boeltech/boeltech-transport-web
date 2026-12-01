/**
 * Tab "Datos" del detalle — identificación, contacto principal (teaser),
 * envío de facturas y notas. Layout asimétrico: izq apilada, der comercial.
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@shared/ui/card";
import { InfoRow } from "@shared/ui/data-display";
import { Button } from "@shared/ui/button";
import { Badge } from "@shared/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { AlertCircle, ArrowUpRight, FileText, Mail, User, Star, Phone } from "lucide-react";
import { cn } from "@shared/lib/utils/cn";

import type { Client } from "../../domain";
import { clientDetailCopy } from "../copy/clientDetailCopy";
import { cfdiReceptorProfileCopy } from "../copy/cfdiReceptorProfileCopy";

interface ClientDetailDataTabProps {
  client: Client;
  taxRegimeLabel: string | null;
  billingSchemeLabel?: string | null;
  /** Cadencia del esquema (p. ej. «Semanal · Días Jue, Vie»). */
  billingSchemeCadence?: string | null;
  /** Próximo corte (etiqueta patio). */
  nextCutLabel?: string | null;
  /** Navega al tab Contactos (CTA cuando no hay principal o para ver ficha completa). */
  onGoToContacts?: () => void;
  /** Abre edición de la ficha (sección envío). */
  onEditDispatch?: () => void;
  /** Columna derecha (términos + crédito). Si se omite, solo columna izquierda. */
  commercialSection?: ReactNode;
}

const idCopy = clientDetailCopy.identification;
const dispatchCopy = clientDetailCopy.invoiceDispatch;
const contactCopy = clientDetailCopy.primaryContact;
const notesCopy = clientDetailCopy.notes;

function HowItSendsValue({ auto }: { auto: boolean }) {
  if (auto) {
    return (
      <Badge variant="info" tone="soft" className="text-xs font-medium">
        {idCopy.invoiceAutoDispatchOn}
      </Badge>
    );
  }
  return (
    <span className="text-sm text-muted-foreground">
      {idCopy.invoiceAutoDispatchOff}
    </span>
  );
}

export function ClientDetailDataTab({
  client,
  taxRegimeLabel,
  billingSchemeLabel,
  billingSchemeCadence,
  nextCutLabel,
  onGoToContacts,
  onEditDispatch,
  commercialSection,
}: ClientDetailDataTabProps) {
  const primary = client.primaryContact;
  const hasCommercial = Boolean(commercialSection);
  const phone = primary?.phone?.trim() || primary?.secondaryPhone?.trim() || "";
  const email = primary?.email?.trim() || "";
  const showInvoiceDispatch = client.cfdiReceptorProfile !== "comercial_only";
  const hasBillingScheme = Boolean(billingSchemeLabel?.trim());
  const autoOnWithoutScheme =
    (Boolean(client.invoiceAutoDispatchEnabled) ||
      Boolean(client.repAutoDispatchEnabled)) &&
    !client.billingSchemeId;
  const recipients =
    client.billingEmail?.trim() || primary?.email?.trim() || "";

  return (
    <div
      className={cn(
        "grid grid-cols-1 items-start gap-6",
        hasCommercial && "lg:grid-cols-[2fr_1fr]",
      )}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2">
          <Card className="flex h-full flex-col">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                {idCopy.title}
              </CardTitle>
              <CardDescription>{idCopy.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 pt-0">
              <InfoRow variant="inline" label={idCopy.legalName} value={client.legalName} />
              {client.tradeName ? (
                <InfoRow variant="inline" label={idCopy.tradeName} value={client.tradeName} />
              ) : null}
              <InfoRow
                variant="inline"
                label={idCopy.billingProfile}
                value={
                  client.cfdiReceptorProfile === "comercial_only" ? (
                    <Badge variant="secondary" tone="soft" className="text-xs">
                      {cfdiReceptorProfileCopy.badge.comercialOnly}
                    </Badge>
                  ) : (
                    cfdiReceptorProfileCopy.badge.receptorCfdi
                  )
                }
              />
              {client.cfdiReceptorProfile === "receptor_cfdi" &&
              client.sinCfdiExceptionCount ? (
                <InfoRow
                  variant="inline"
                  label={idCopy.sinFacturaExceptions}
                  value={idCopy.formatSinFacturaExceptions(
                    client.sinCfdiExceptionCount,
                  )}
                />
              ) : null}
              <InfoRow
                variant="inline"
                label={idCopy.taxId}
                value={client.taxId?.trim() || "—"}
                mono
                copyable={Boolean(client.taxId?.trim())}
              />
              {taxRegimeLabel ? (
                <InfoRow variant="inline" label={idCopy.taxRegime} value={taxRegimeLabel} />
              ) : null}
              {client.cfdiReceptorProfile !== "comercial_only" && client.billingEmail ? (
                <InfoRow
                  variant="inline"
                  label={idCopy.billingEmail}
                  value={
                    <a
                      href={`mailto:${client.billingEmail}`}
                      className="text-primary hover:underline"
                    >
                      {client.billingEmail}
                    </a>
                  }
                />
              ) : null}
            </CardContent>
          </Card>

          <Card className="flex h-full flex-col">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-4 w-4 shrink-0 text-primary" />
                {contactCopy.title}
              </CardTitle>
              <CardDescription>{contactCopy.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 space-y-3 pt-0">
              {primary ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="gap-1">
                      <Star className="h-3 w-3 fill-warning text-warning" />
                      Principal
                    </Badge>
                  </div>
                  <p className="text-sm font-medium">{primary.fullName}</p>
                  {phone ? (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <a
                        href={`tel:${phone}`}
                        className="text-primary hover:underline"
                        aria-label={contactCopy.phone}
                      >
                        {phone}
                      </a>
                    </p>
                  ) : null}
                  {email ? (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <a
                        href={`mailto:${email}`}
                        className="truncate text-primary hover:underline"
                        aria-label={contactCopy.email}
                      >
                        {email}
                      </a>
                    </p>
                  ) : null}
                  {onGoToContacts ? (
                    <Button type="button" variant="outline" size="sm" onClick={onGoToContacts}>
                      {contactCopy.viewInContacts}
                    </Button>
                  ) : null}
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">{contactCopy.empty}</p>
                  {onGoToContacts ? (
                    <Button type="button" variant="outline" size="sm" onClick={onGoToContacts}>
                      {contactCopy.cta}
                    </Button>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {showInvoiceDispatch ? (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Mail className="h-4 w-4 shrink-0 text-primary" />
                    {dispatchCopy.title}
                  </CardTitle>
                  <CardDescription>{dispatchCopy.description}</CardDescription>
                </div>
                {onEditDispatch ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onEditDispatch}
                  >
                    {dispatchCopy.edit}
                  </Button>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 pt-0">
              <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                <div className="space-y-1">
                  <InfoRow
                    variant="inline"
                    label={idCopy.billingScheme}
                    value={
                      hasBillingScheme
                        ? billingSchemeCadence?.trim() || billingSchemeLabel
                        : idCopy.billingSchemeNone
                    }
                  />
                  <InfoRow
                    variant="inline"
                    label={idCopy.nextCut}
                    value={
                      hasBillingScheme
                        ? (nextCutLabel ?? idCopy.nextCutEmpty)
                        : idCopy.nextCutEmpty
                    }
                  />
                  <InfoRow
                    variant="inline"
                    label={idCopy.recipients}
                    value={recipients || idCopy.recipientsEmpty}
                  />
                </div>
                <div className="space-y-1">
                  <InfoRow
                    variant="inline"
                    label={idCopy.invoiceAutoDispatch}
                    value={
                      <HowItSendsValue
                        auto={Boolean(client.invoiceAutoDispatchEnabled)}
                      />
                    }
                  />
                  <InfoRow
                    variant="inline"
                    label={idCopy.repAutoDispatch}
                    value={
                      <HowItSendsValue
                        auto={Boolean(client.repAutoDispatchEnabled)}
                      />
                    }
                  />
                  <InfoRow
                    variant="inline"
                    label={dispatchCopy.frequenciesLink}
                    value={
                      <Link
                        to={idCopy.billingSchemeCatalogHref}
                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                      >
                        {idCopy.billingSchemeCatalogLink}
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    }
                  />
                </div>
              </div>
              {!hasBillingScheme ? (
                <p className="w-full break-words text-xs text-muted-foreground">
                  {idCopy.billingSchemeEmptyNote}
                </p>
              ) : null}
              {autoOnWithoutScheme ? (
                <Alert variant="warning">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>{idCopy.invoiceAutoDispatchNoSchemeTitle}</AlertTitle>
                  <AlertDescription>
                    {client.repAutoDispatchEnabled &&
                    !client.invoiceAutoDispatchEnabled
                      ? idCopy.repAutoDispatchNoSchemeText
                      : idCopy.invoiceAutoDispatchNoSchemeText}
                  </AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              {notesCopy.title}
            </CardTitle>
            <CardDescription>{notesCopy.description}</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            {client.notes ? (
              <p className="whitespace-pre-wrap text-sm">{client.notes}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{notesCopy.empty}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {hasCommercial ? (
        <div className="flex min-w-0 flex-col">{commercialSection}</div>
      ) : null}
    </div>
  );
}
