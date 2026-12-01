"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Upload,
} from "lucide-react";
import { submitBankTransferProofAction } from "@/actions/checkout";
import { useShopSession } from "@/components/providers/shop-session-provider";
import {
  buildSafeBrenkiWhatsAppUrl,
  formatClothingSizeLabel,
} from "@/components/store/cart-whatsapp";
import {
  isLightColorSwatch,
  normalizeHexColor,
} from "@/components/store/color-swatch-utils";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import { formatUsdFromCents } from "@/lib/utils/currency";
import type { OrderConfirmationData } from "@/types/checkout";

export interface OrderConfirmationViewProps {
  /** Datos completos del pedido recién confirmado y configuración bancaria. */
  data: OrderConfirmationData;
}

const MAX_PROOF_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_PROOF_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const ALLOWED_PROOF_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "pdf"]);

/**
 * Extrae y valida la extensión segura del archivo de comprobante.
 */
function resolveProofExtension(file: File): string | null {
  const nameParts = file.name.split(".");
  const rawExt =
    nameParts.length > 1 ? nameParts[nameParts.length - 1].toLowerCase() : "";

  if (ALLOWED_PROOF_EXTENSIONS.has(rawExt)) {
    return rawExt === "jpeg" ? "jpg" : rawExt;
  }

  if (file.type === "image/jpeg") return "jpg";
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  if (file.type === "application/pdf") return "pdf";

  return null;
}

/**
 * Vista interactiva de confirmación de pedido (`/checkout/confirmacion/[orderId]`).
 * Muestra el sello oficial de Brenki con número de orden, datos bancarios para
 * transferencia en Ecuador, subida segura de comprobante al bucket `payment-proofs`
 * y enlaces de seguimiento.
 */
export function OrderConfirmationView({ data }: OrderConfirmationViewProps) {
  const { order, bankTransferInfo, whatsapp, whatsappEnabled } = data;
  const { user } = useShopSession();

  const normalizedWhatsappPhone = whatsapp.trim();
  const showWhatsApp = Boolean(whatsappEnabled && normalizedWhatsappPhone);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [copiedAccount, setCopiedAccount] = useState<boolean>(false);
  const [hasProofUploaded, setHasProofUploaded] = useState<boolean>(
    data.hasProofUploaded,
  );
  const [isUploadingProof, setIsUploadingProof] = useState<boolean>(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  /**
   * Copia el número de cuenta bancaria oficial al portapapeles.
   */
  async function handleCopyAccountNumber() {
    if (!bankTransferInfo.accountNumber) return;

    try {
      await navigator.clipboard.writeText(bankTransferInfo.accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2500);
    } catch {
      setCopiedAccount(false);
    }
  }

  /**
   * Valida y sube el comprobante de transferencia al bucket privado `payment-proofs`,
   * luego registra la ruta en el pedido mediante `submitBankTransferProofAction`.
   */
  async function handleProofFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadFeedback(null);

    if (file.size > MAX_PROOF_SIZE_BYTES) {
      setUploadFeedback({
        tone: "error",
        text: "El archivo supera el límite máximo de 5 MB. Comprímelo o elige una captura más ligera.",
      });
      event.target.value = "";
      return;
    }

    const ext = resolveProofExtension(file);
    if (
      !ext ||
      (file.type && !ALLOWED_PROOF_MIME_TYPES.has(file.type.toLowerCase()))
    ) {
      setUploadFeedback({
        tone: "error",
        text: "Formato no permitido. Sube tu comprobante en JPG, PNG, WEBP o PDF.",
      });
      event.target.value = "";
      return;
    }

    setIsUploadingProof(true);

    try {
      const supabase = createClient();
      let userId = user?.id ?? null;

      if (!userId) {
        const { data: authData } = await supabase.auth.getUser();
        userId = authData.user?.id ?? null;
      }

      if (!userId) {
        setUploadFeedback({
          tone: "error",
          text: "Tu sesión expiró. Inicia sesión nuevamente para subir el comprobante.",
        });
        setIsUploadingProof(false);
        return;
      }

      const proofPath = `${userId}/${order.id}-${Date.now()}.${ext}`;
      const { error: storageError } = await supabase.storage
        .from("payment-proofs")
        .upload(proofPath, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type || undefined,
        });

      if (storageError) {
        setUploadFeedback({
          tone: "error",
          text: "No pudimos subir el archivo en este momento. Intenta nuevamente.",
        });
        setIsUploadingProof(false);
        return;
      }

      const submitResult = await submitBankTransferProofAction({
        orderId: order.id,
        proofPath,
      });

      if (!submitResult.ok) {
        setUploadFeedback({
          tone: "error",
          text:
            submitResult.error.message ||
            "El archivo se subió, pero no pudimos vincularlo al pedido. Contáctanos por WhatsApp.",
        });
        setIsUploadingProof(false);
        return;
      }

      setHasProofUploaded(true);
      setUploadFeedback({
        tone: "success",
        text: "¡Comprobante recibido correctamente! Nuestro equipo verificará tu transferencia a la brevedad.",
      });
    } catch {
      setUploadFeedback({
        tone: "error",
        text: "Ocurrió un error inesperado al subir tu comprobante. Verifica tu conexión.",
      });
    } finally {
      setIsUploadingProof(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  const whatsappMessage = [
    `Hola Brenki, acabo de confirmar mi pedido ${order.orderNumber}.`,
    `Total: ${formatUsdFromCents(order.totalCents)} USD.`,
    `Método de pago: ${
      order.paymentMethod === "bank_transfer"
        ? "Transferencia Bancaria Ecuador"
        : "PayPhone"
    }.`,
    `Destino: ${order.shippingAddress.city}, ${order.shippingAddress.province}.`,
  ].join("\n");

  const whatsappHref = showWhatsApp
    ? buildSafeBrenkiWhatsAppUrl(normalizedWhatsappPhone, whatsappMessage)
    : null;

  return (
    <div className="space-y-8">
      {/* Sello oficial de éxito con número de orden */}
      <section
        aria-labelledby="order-success-heading"
        className="border border-bg-dark bg-bg-surface p-6 sm:p-8"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 border border-brand-ocean/40 bg-bg-primary px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-ocean">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PEDIDO CONFIRMADO · MADE IN ECUADOR</span>
            </div>

            <h1
              id="order-success-heading"
              className="font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl"
            >
              ¡Gracias por tu compra!
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
              Hemos registrado tu pedido y reservado tus prendas en nuestro
              inventario de Manta, Ecuador.
            </p>
          </div>

          <div className="shrink-0 border border-bg-dark bg-bg-editorial/45 px-5 py-3.5 text-left sm:text-right">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-text-secondary">
              Número de pedido oficial
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-text-primary">
              {order.orderNumber}
            </p>
          </div>
        </div>
      </section>

      {/* Bloque de transferencia bancaria y subida de comprobante */}
      {order.paymentMethod === "bank_transfer" ? (
        <section
          aria-labelledby="bank-transfer-heading"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          {/* Datos bancarios oficiales de Brenki */}
          <div className="border border-bg-dark bg-bg-surface lg:col-span-7">
            <div className="flex items-center justify-between gap-3 border-b border-bg-dark bg-bg-primary px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Building2
                  className="h-4 w-4 text-brand-ocean"
                  aria-hidden="true"
                />
                <h2
                  id="bank-transfer-heading"
                  className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
                >
                  Datos para Transferencia Bancaria Ecuador
                </h2>
              </div>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              {bankTransferInfo.instructions ? (
                <p className="text-sm leading-relaxed text-text-secondary">
                  {bankTransferInfo.instructions}
                </p>
              ) : null}

              <dl className="divide-y divide-bg-dark/15 border border-bg-dark/20 bg-bg-primary/50 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="font-mono text-xs uppercase text-text-secondary">
                    Banco
                  </dt>
                  <dd className="font-semibold text-text-primary">
                    {bankTransferInfo.bankName}
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="font-mono text-xs uppercase text-text-secondary">
                    Tipo de cuenta
                  </dt>
                  <dd className="font-semibold text-text-primary">
                    {bankTransferInfo.accountType}
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="font-mono text-xs uppercase text-text-secondary">
                    Número de cuenta
                  </dt>
                  <dd className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-text-primary">
                      {bankTransferInfo.accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyAccountNumber()}
                      aria-label="Copiar número de cuenta bancaria"
                      className="inline-flex min-h-11 items-center gap-1.5 border border-bg-dark/30 bg-bg-surface px-3 py-1.5 font-mono text-xs font-semibold text-text-primary transition-colors hover:border-brand-ocean hover:text-brand-ocean"
                    >
                      {copiedAccount ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="font-mono text-xs uppercase text-text-secondary">
                    Titular
                  </dt>
                  <dd className="font-semibold text-text-primary">
                    {bankTransferInfo.holderName}
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="font-mono text-xs uppercase text-text-secondary">
                    Cédula / RUC
                  </dt>
                  <dd className="font-mono font-semibold text-text-primary">
                    {bankTransferInfo.holderId}
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-editorial/45 px-4 py-3">
                  <dt className="font-mono text-xs font-semibold uppercase text-text-primary">
                    Monto exacto a transferir
                  </dt>
                  <dd className="font-mono text-lg font-bold text-text-primary">
                    {formatUsdFromCents(order.totalCents)} USD
                  </dd>
                </div>
              </dl>

              <p className="sr-only" role="status" aria-live="polite">
                {copiedAccount
                  ? "Número de cuenta bancaria copiado al portapapeles."
                  : ""}
              </p>
            </div>
          </div>

          {/* Subida segura de comprobante al bucket privado payment-proofs */}
          <div className="border border-bg-dark bg-bg-surface lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-bg-dark bg-bg-primary px-5 py-3.5">
              <FileUp
                className="h-4 w-4 text-brand-ocean"
                aria-hidden="true"
              />
              <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary">
                Subir comprobante de pago
              </h2>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              {hasProofUploaded ? (
                <div className="space-y-2 border border-brand-ocean/45 bg-bg-primary p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-brand-ocean">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Comprobante enviado</span>
                  </div>
                  <p className="text-xs leading-relaxed text-text-secondary">
                    Ya recibimos tu comprobante de transferencia para el pedido{" "}
                    <strong className="text-text-primary">
                      {order.orderNumber}
                    </strong>
                    . Si necesitas reemplazarlo, puedes subir un nuevo archivo
                    abajo.
                  </p>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-text-secondary">
                  Sube la captura o PDF de tu transferencia bancaria para
                  agilizar la validación y despacho de tu pedido.
                </p>
              )}

              <div className="space-y-2">
                <label
                  htmlFor="payment-proof-upload"
                  className={cn(
                    "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-bg-dark/35 bg-bg-primary/50 px-4 py-5 text-center transition-colors hover:border-brand-ocean hover:bg-bg-primary",
                    isUploadingProof && "pointer-events-none opacity-60",
                  )}
                >
                  {isUploadingProof ? (
                    <>
                      <Loader2
                        className="h-6 w-6 animate-spin text-brand-ocean"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-text-primary">
                        Subiendo comprobante de forma segura...
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload
                        className="h-6 w-6 text-brand-ocean"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-text-primary">
                        {hasProofUploaded
                          ? "Subir otro comprobante"
                          : "Seleccionar comprobante (JPG, PNG, WEBP o PDF)"}
                      </span>
                      <span className="font-mono text-[11px] text-text-secondary">
                        Tamaño máximo: 5 MB · Almacenamiento privado seguro
                      </span>
                    </>
                  )}
                </label>

                <input
                  ref={fileInputRef}
                  id="payment-proof-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={isUploadingProof}
                  onChange={(e) => void handleProofFileChange(e)}
                  className="sr-only"
                />
              </div>

              {/* Región aria-live para feedback de subida */}
              <div role="status" aria-live="polite" aria-atomic="true">
                {uploadFeedback ? (
                  <div
                    className={cn(
                      "flex items-start gap-2 border p-3 text-xs font-medium",
                      uploadFeedback.tone === "success"
                        ? "border-brand-ocean/45 bg-bg-primary text-brand-ocean"
                        : "border-brand-flame-text/45 bg-bg-primary text-brand-flame-text",
                    )}
                  >
                    {uploadFeedback.tone === "success" ? (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span>{uploadFeedback.text}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Resumen de prendas, dirección y totales */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Lista de prendas del pedido */}
        <section
          aria-labelledby="confirmed-items-heading"
          className="border border-bg-dark bg-bg-surface lg:col-span-7"
        >
          <div className="flex items-center gap-2 border-b border-bg-dark bg-bg-primary px-5 py-3.5">
            <Package className="h-4 w-4 text-brand-ocean" aria-hidden="true" />
            <h2
              id="confirmed-items-heading"
              className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
            >
              Prendas del pedido ({order.items.length})
            </h2>
          </div>

          <ul className="divide-y divide-bg-dark/15 p-5">
            {order.items.map((item) => {
              const safeHex = normalizeHexColor(item.colorHex);
              const isLightSwatch = isLightColorSwatch(safeHex);

              return (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-display text-sm font-bold text-text-primary">
                      {item.productName}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-text-secondary">
                      <span className="inline-flex items-center gap-1.5 text-text-primary">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "inline-block h-3 w-3 border",
                            isLightSwatch
                              ? "border-bg-dark/55"
                              : "border-bg-dark/25",
                          )}
                          style={{ backgroundColor: safeHex }}
                        />
                        <span>{item.colorName}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Talla {formatClothingSizeLabel(item.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Cant. {item.quantity}</span>
                      <span aria-hidden="true">·</span>
                      <span>SKU {item.sku}</span>
                    </div>
                  </div>

                  <span className="shrink-0 font-mono text-sm font-bold text-text-primary">
                    {formatUsdFromCents(item.lineTotalCents)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Dirección de entrega y totales USD */}
        <aside className="space-y-6 lg:col-span-5">
          <section
            aria-labelledby="confirmed-address-heading"
            className="border border-bg-dark bg-bg-surface"
          >
            <div className="flex items-center gap-2 border-b border-bg-dark bg-bg-primary px-5 py-3.5">
              <MapPin
                className="h-4 w-4 text-brand-ocean"
                aria-hidden="true"
              />
              <h2
                id="confirmed-address-heading"
                className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
              >
                Dirección de entrega
              </h2>
            </div>

            <div className="space-y-1 p-5 text-sm text-text-secondary">
              <p className="font-semibold text-text-primary">
                {order.shippingAddress.recipientName}
              </p>
              <p>{order.shippingAddress.phone}</p>
              <p>{order.shippingAddress.streetAddress}</p>
              <p>
                {order.shippingAddress.city}, {order.shippingAddress.province}
              </p>
              <p className="text-xs">
                Referencia: {order.shippingAddress.reference}
              </p>
            </div>
          </section>

          <section
            aria-labelledby="confirmed-totals-heading"
            className="border border-bg-dark bg-bg-surface p-5"
          >
            <h2
              id="confirmed-totals-heading"
              className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-text-primary"
            >
              Resumen financiero (USD)
            </h2>

            <dl className="space-y-2 font-mono text-sm">
              <div className="flex items-center justify-between text-text-secondary">
                <dt>Subtotal</dt>
                <dd className="font-semibold text-text-primary">
                  {formatUsdFromCents(order.subtotalCents)}
                </dd>
              </div>

              {order.discountCents > 0 ? (
                <div className="flex items-center justify-between text-brand-ocean">
                  <dt>Descuento</dt>
                  <dd className="font-semibold">
                    -{formatUsdFromCents(order.discountCents)}
                  </dd>
                </div>
              ) : null}

              <div className="flex items-center justify-between text-text-secondary">
                <dt>Envío</dt>
                <dd className="font-semibold text-text-primary">
                  {order.shippingCents === 0
                    ? "GRATIS"
                    : formatUsdFromCents(order.shippingCents)}
                </dd>
              </div>

              {order.taxCents > 0 ? (
                <div className="flex items-center justify-between text-text-secondary">
                  <dt>IVA</dt>
                  <dd className="font-semibold text-text-primary">
                    {formatUsdFromCents(order.taxCents)}
                  </dd>
                </div>
              ) : null}

              <div className="flex items-baseline justify-between border-t border-bg-dark/15 pt-3 text-base font-bold text-text-primary">
                <dt className="font-sans">Total</dt>
                <dd className="text-xl">
                  {formatUsdFromCents(order.totalCents)}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      {/* Botones finales de navegación y contacto */}
      <div className="flex flex-col gap-3 border-t border-bg-dark pt-6 sm:flex-row sm:flex-wrap">
        <Link
          href="/cuenta/pedidos"
          className="inline-flex min-h-12 items-center justify-center gap-2 bg-bg-dark px-6 py-3 text-sm font-semibold text-text-inverse transition-colors hover:bg-bg-dark-elevated"
        >
          <span>Ver mis pedidos</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>

        {showWhatsApp && whatsappHref ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 border border-bg-dark bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-editorial/45"
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Enviar confirmación por WhatsApp</span>
          </a>
        ) : null}

        <Link
          href="/tienda"
          className="inline-flex min-h-12 items-center justify-center border border-bg-dark/30 bg-bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition-colors hover:border-bg-dark hover:bg-bg-primary"
        >
          Seguir comprando
        </Link>
      </div>
    </div>
  );
}
