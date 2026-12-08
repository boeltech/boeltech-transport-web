/**
 * Emisor fiscal de plataforma (F13–F15 · artboard EmisorFiscal).
 */
import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { useToast } from "@shared/hooks";
import { mapBackendError } from "@shared/utils/errorMapper";
import { isPlatformOwner } from "../../domain/entities";
import {
  usePlatformEmitter,
  useUpdatePlatformEmitter,
  useUploadPlatformEmitterCsd,
} from "../../application/hooks/usePlatformSaasCfdi";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import { formatCollectionsDate } from "./opsCollectionsCopy";
import { useOpsTopbarTrail } from "./OpsTopbarTrail";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import {
  OpsAlert,
  OpsButton,
  OpsFieldError,
  OpsInput,
  OpsLabel,
  OpsPanel,
  OpsPanelBody,
  OpsPanelHeader,
  OpsPanelTitle,
} from "./ui";

type ProfileForm = {
  rfc: string;
  legalName: string;
  taxRegime: string;
  expeditionPostalCode: string;
};

export function PlatformEmitterPage() {
  const { toast } = useToast();
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);
  const uid = useId();
  const query = usePlatformEmitter(true);
  const emitter = query.data;

  useOpsTopbarTrail([{ label: "Cobranza", href: "/platform/billing/ar" }, { label: "Emisor fiscal" }]);

  const form = useForm<ProfileForm>({
    defaultValues: { rfc: "", legalName: "", taxRegime: "", expeditionPostalCode: "" },
  });

  useEffect(() => {
    if (!emitter) return;
    form.reset({
      rfc: emitter.rfc ?? "",
      legalName: emitter.legalName ?? "",
      taxRegime: emitter.taxRegime ?? "",
      expeditionPostalCode: emitter.expeditionPostalCode ?? "",
    });
  }, [emitter, form]);

  const update = useUpdatePlatformEmitter({
    onSuccess: () =>
      toast({
        title: "Emisor actualizado",
        description: "Las facturas en cola se firmarán de nuevo con estos datos.",
        variant: "success",
      }),
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({ title: "No se pudo guardar", description: mapped.message, variant: "error" });
    },
  });

  const [cer, setCer] = useState<File | null>(null);
  const [key, setKey] = useState<File | null>(null);
  const [password, setPassword] = useState("");

  const upload = useUploadPlatformEmitterCsd({
    onSuccess: (csd) => {
      toast({
        title: "CSD cargado",
        description: csd.number
          ? `Certificado ${csd.number}. Las facturas en cola se firmarán de nuevo.`
          : "Las facturas en cola se firmarán de nuevo con este CSD.",
        variant: "success",
      });
      setCer(null);
      setKey(null);
      setPassword("");
    },
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({ title: "No se pudo cargar el CSD", description: mapped.message, variant: "error" });
    },
  });

  const daysLeft = emitter?.csd.daysLeft;
  const csdWarn = daysLeft != null && daysLeft <= 30;

  if (query.isError) {
    return (
      <OpsEmptyState
        variant="error"
        title="No se pudo cargar el emisor"
        action={
          <OpsButton variant="ghost" size="sm" onClick={() => void query.refetch()}>
            Reintentar
          </OpsButton>
        }
      />
    );
  }

  if (query.isLoading || !emitter) {
    return <OpsEmptyState variant="loading" title="Cargando emisor…" panel />;
  }

  return (
    <div className="space-y-4 max-w-[720px]" data-testid="platform-emitter-page">
      <header className="space-y-1">
        <h1 className="ops-type-h2 ops-text m-0">Emisor fiscal</h1>
        <p className="ops-type-body ops-text-muted m-0">
          Perfil y CSD con los que Boeltech timbra las facturas de cobro SaaS.{" "}
          <Link to="/platform/billing/ar" className="ops-text-accent">
            Volver a Cobranza
          </Link>
        </p>
      </header>

      {!emitter.enabled || emitter.attention.length > 0 ? (
        <OpsAlert
          tone={emitter.attention.includes("csd_expired") ? "danger" : "warn"}
          title={
            emitter.attention.includes("csd_missing")
              ? "Falta el CSD"
              : emitter.attention.includes("csd_expired")
                ? "CSD vencido"
                : emitter.attention.includes("csd_expiring")
                  ? "CSD por vencer"
                  : "Emisor incompleto"
          }
        >
          Sin emisor listo no se timbran facturas nuevas.
        </OpsAlert>
      ) : null}

      <OpsAlert tone="notice" title="Alta en Finkok (fuera de la consola)">
        El RFC del emisor debe estar en Clientes de la cuenta Finkok (portal o SOAP reseller). Esta
        pantalla no registra el RFC ante el PAC. Tras remediar un error 702/config, abre la factura
        en Cobranza y usa «Reencolar timbrado».
      </OpsAlert>

      <OpsPanel>
        <OpsPanelHeader>
          <OpsPanelTitle>Perfil del emisor</OpsPanelTitle>
        </OpsPanelHeader>
        <OpsPanelBody>
          <form
            className="space-y-3"
            onSubmit={form.handleSubmit((values) => {
              if (!canMutate) return;
              update.mutate({
                rfc: values.rfc.trim().toUpperCase(),
                legalName: values.legalName.trim(),
                taxRegime: values.taxRegime.trim(),
                expeditionPostalCode: values.expeditionPostalCode.trim(),
              });
            })}
          >
            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-rfc`}>RFC</OpsLabel>
              <OpsInput
                id={`${uid}-rfc`}
                className="ops-font-mono"
                disabled={!canMutate}
                {...form.register("rfc", { required: "Obligatorio", minLength: 12 })}
              />
              <OpsFieldError fieldId={`${uid}-rfc`} message={form.formState.errors.rfc?.message} />
            </div>
            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-name`}>Razón social</OpsLabel>
              <OpsInput
                id={`${uid}-name`}
                disabled={!canMutate}
                {...form.register("legalName", { required: "Obligatoria" })}
              />
            </div>
            <div className="ops-pay-grid">
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-regime`}>Régimen fiscal</OpsLabel>
                <OpsInput
                  id={`${uid}-regime`}
                  className="ops-font-mono"
                  disabled={!canMutate}
                  {...form.register("taxRegime", { required: "Obligatorio" })}
                />
              </div>
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-cp`}>CP de expedición</OpsLabel>
                <OpsInput
                  id={`${uid}-cp`}
                  className="ops-font-mono"
                  disabled={!canMutate}
                  {...form.register("expeditionPostalCode", {
                    required: "Obligatorio",
                    pattern: { value: /^\d{5}$/, message: "5 dígitos" },
                  })}
                />
              </div>
            </div>
            {canMutate ? (
              <OpsButton type="submit" disabled={update.isPending}>
                {update.isPending ? "Guardando…" : "Guardar perfil"}
              </OpsButton>
            ) : (
              <p className="m-0 ops-type-caption ops-text-muted">Solo lectura (support).</p>
            )}
          </form>
        </OpsPanelBody>
      </OpsPanel>

      <OpsPanel>
        <OpsPanelHeader>
          <OpsPanelTitle>CSD</OpsPanelTitle>
        </OpsPanelHeader>
        <OpsPanelBody className="space-y-3">
          <dl className="m-0 grid grid-cols-[140px_1fr] gap-x-3 text-[13px]">
            <dt className="ops-text-muted">Número</dt>
            <dd className="m-0 ops-font-mono">{emitter.csd.number ?? "—"}</dd>
            <dt className="ops-text-muted">Vigencia</dt>
            <dd className="m-0">
              {emitter.csd.validTo ? formatCollectionsDate(emitter.csd.validTo) : "—"}
              {daysLeft != null ? (
                <span className={csdWarn ? " text-[var(--ops-warn)]" : " ops-text-muted"}>
                  {" "}
                  · {daysLeft} días
                </span>
              ) : null}
            </dd>
            <dt className="ops-text-muted">PAC</dt>
            <dd className="m-0">
              {emitter.pac.provider}
              {emitter.pac.lastStampAt
                ? ` · último timbre ${formatCollectionsDate(emitter.pac.lastStampAt)}`
                : ""}
            </dd>
          </dl>

          {csdWarn ? (
            <OpsAlert tone="warn" title="Vigencia ≤ 30 días">
              Carga un CSD nuevo antes de que venza para no detener el timbrado.
            </OpsAlert>
          ) : null}

          {canMutate ? (
            <div className="space-y-2">
              <p className="m-0 ops-type-caption ops-text-muted">
                Sube .cer y .key. La contraseña no se muestra después de guardar.
              </p>
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-cer`}>Certificado (.cer)</OpsLabel>
                <OpsInput
                  id={`${uid}-cer`}
                  type="file"
                  accept=".cer"
                  onChange={(e) => setCer(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-key`}>Llave (.key)</OpsLabel>
                <OpsInput
                  id={`${uid}-key`}
                  type="file"
                  accept=".key"
                  onChange={(e) => setKey(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-pwd`}>Contraseña de la llave</OpsLabel>
                <OpsInput
                  id={`${uid}-pwd`}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <OpsButton
                disabled={!cer || !key || !password || upload.isPending}
                onClick={() => {
                  if (!cer || !key) return;
                  upload.mutate({ certificate: cer, privateKey: key, password });
                }}
              >
                {upload.isPending ? "Subiendo…" : "Cargar CSD"}
              </OpsButton>
            </div>
          ) : null}
        </OpsPanelBody>
      </OpsPanel>

      {emitter.series.length > 0 ? (
        <OpsPanel>
          <OpsPanelHeader>
            <OpsPanelTitle>Series por producto</OpsPanelTitle>
          </OpsPanelHeader>
          <OpsPanelBody>
            <ul className="m-0 list-none space-y-1 p-0 ops-type-caption">
              {emitter.series.map((s) => (
                <li key={`${s.productCode}-${s.kind}`} className="ops-font-mono">
                  {s.productCode} · {s.kind} · {s.series}
                </li>
              ))}
            </ul>
          </OpsPanelBody>
        </OpsPanel>
      ) : null}
    </div>
  );
}
