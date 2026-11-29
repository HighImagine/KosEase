"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { formatHarga } from "@/lib/format";
import { Link } from "@/i18n/navigation";
import { mockSettlePembayaranAction, syncPembayaranAction } from "../actions";

type FormState = { error?: string; success?: string } | null;

export type PaymentPanelData = {
  orderId: string;
  status: "menunggu" | "dibayar" | "kedaluwarsa" | "gagal";
  metode: "bank_transfer" | "echannel" | "permata" | "qris" | null;
  bankLabel: string | null;
  vaNumber: string | null;
  billKey: string | null;
  billerCode: string | null;
  qrUrl: string | null;
  qrString: string | null;
  total: number;
  expiresAt: string;
  paidAt: string | null;
  kosNama: string;
  kamarNama: string;
  isMock: boolean;
};

const statusStyle: Record<PaymentPanelData["status"], string> = {
  menunggu: "bg-warning text-white",
  dibayar: "bg-success text-white",
  kedaluwarsa: "bg-gray-300 text-gray-700",
  gagal: "bg-error text-white",
};

function sisaWaktu(iso: string): number {
  return Math.max(0, new Date(iso).getTime() - Date.now());
}

function formatDurasi(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const t = useTranslations("Pembayaran");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-background px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">{label}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="break-all font-mono text-lg font-bold tracking-wide text-text-primary">{value}</p>
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary-light px-2.5 py-1.5 text-[10px] font-semibold text-primary hover:bg-primary hover:text-white"
        >
          {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
          {copied ? t("copied") : t("copy")}
        </button>
      </div>
    </div>
  );
}

function Countdown({ expiresAt }: { expiresAt: string }) {
  const t = useTranslations("Pembayaran");
  const router = useRouter();
  const [remaining, setRemaining] = useState(() => sisaWaktu(expiresAt));

  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = sisaWaktu(expiresAt);
      setRemaining(next);
      if (next <= 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  // Server menutup transaksi yang lewat batas waktu saat halaman dibuka.
  useEffect(() => {
    if (remaining > 0) return;
    const refresh = window.setTimeout(() => router.refresh(), 1500);
    return () => window.clearTimeout(refresh);
  }, [remaining, router]);

  return (
    <div className="rounded-xl bg-background px-4 py-3 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">{t("timeLeft")}</p>
      <p className="mt-1 font-mono text-2xl font-bold text-text-primary">{formatDurasi(remaining)}</p>
    </div>
  );
}

export default function PaymentPanel(props: PaymentPanelData) {
  const t = useTranslations("Pembayaran");
  const locale = useLocale();
  const router = useRouter();
  const [syncState, syncAction, syncPending] = useActionState(syncPembayaranAction as never, null as FormState);
  const [mockState, mockAction, mockPending] = useActionState(mockSettlePembayaranAction as never, null as FormState);

  // Webhook memperbarui DB langsung; polling ringan menjaga UI tetap segar.
  useEffect(() => {
    if (props.status !== "menunggu") return;
    const timer = window.setInterval(() => router.refresh(), 20000);
    return () => window.clearInterval(timer);
  }, [props.status, router]);

  const statusLabel =
    props.status === "menunggu"
      ? t("statusMenunggu")
      : props.status === "dibayar"
        ? t("statusDibayar")
        : props.status === "kedaluwarsa"
          ? t("statusKedaluwarsa")
          : t("statusGagal");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {props.status === "menunggu" && (
          <section className="rounded-2xl bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-sm font-bold text-text-primary">{t("instruction")}</h2>
              <span className={`rounded-full px-3 py-1 text-[10px] font-semibold ${statusStyle[props.status]}`}>{statusLabel}</span>
            </div>

            <div className="mt-4 space-y-3">
              {props.metode === "qris" ? (
                <>
                  <div className="flex justify-center rounded-xl border border-border bg-background p-4">
                    {props.qrUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={props.qrUrl} alt={t("qrisAlt")} className="h-52 w-52 object-contain" />
                    ) : props.qrString ? (
                      <div className="w-full text-center">
                        <p className="break-all rounded-lg bg-surface px-3 py-6 font-mono text-xs text-text-primary">{props.qrString}</p>
                        <p className="mt-2 text-[10px] text-text-secondary">{t("mockQris")}</p>
                      </div>
                    ) : (
                      <p className="text-xs text-text-secondary">{t("qrMissing")}</p>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-text-secondary">{t("qrisSteps")}</p>
                </>
              ) : props.bankLabel === "Mandiri" ? (
                <>
                  <CopyRow label={t("billerCode")} value={props.billerCode ?? "-"} />
                  <CopyRow label={t("billKey")} value={props.billKey ?? "-"} />
                  <p className="text-xs leading-relaxed text-text-secondary">{t("mandiriSteps", { amount: formatHarga(props.total) })}</p>
                </>
              ) : (
                <>
                  <CopyRow label={t("vaNumber", { bank: props.bankLabel ?? "" })} value={props.vaNumber ?? "-"} />
                  <p className="text-xs leading-relaxed text-text-secondary">{t("vaSteps", { amount: formatHarga(props.total) })}</p>
                </>
              )}
            </div>

            <p className="mt-4 text-[10px] text-text-secondary">{t("orderId", { id: props.orderId })}</p>
          </section>
        )}

        {props.status === "dibayar" && (
          <section className="rounded-2xl border border-success/30 bg-success/5 p-6 text-center">
            <p className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success text-white">
              <IconCheck size={28} />
            </p>
            <h2 className="mt-3 font-heading text-base font-bold text-text-primary">{t("paidTitle")}</h2>
            <p className="mt-1 text-xs text-text-secondary">{t("paidDesc")}</p>
            {props.paidAt && <p className="mt-2 text-[10px] text-text-secondary">{t("paidAt", { date: new Date(props.paidAt).toLocaleString() })}</p>}
            <Link href="/dashboard/reservasi" className="mt-4 inline-block rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-primary-dark">
              {t("seeReservation")}
            </Link>
          </section>
        )}

        {(props.status === "kedaluwarsa" || props.status === "gagal") && (
          <section className="rounded-2xl border border-error/30 bg-error/5 p-6 text-center">
            <h2 className="font-heading text-base font-bold text-text-primary">
              {props.status === "kedaluwarsa" ? t("expiredTitle") : t("failedTitle")}
            </h2>
            <p className="mt-1 text-xs text-text-secondary">{t("expiredDesc")}</p>
            <Link href="/cari-kos" className="mt-4 inline-block rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-primary-dark">
              {t("rebook")}
            </Link>
          </section>
        )}
      </div>

      <aside className="space-y-4 self-start rounded-2xl bg-surface p-6 shadow-sm">
        <h2 className="font-heading text-sm font-bold text-text-primary">{t("summary")}</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-text-secondary">{t("summaryKos")}</span>
            <span className="text-right font-semibold text-text-primary">{props.kosNama}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-text-secondary">{t("summaryKamar")}</span>
            <span className="text-right font-semibold text-text-primary">{props.kamarNama}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-text-secondary">{t("summaryMetode")}</span>
            <span className="text-right font-semibold text-text-primary">
              {props.metode === "qris" ? "QRIS" : props.bankLabel ?? "-"}
            </span>
          </div>
          <div className="flex justify-between border-t border-border pt-2">
            <span className="font-bold text-text-primary">{t("summaryTotal")}</span>
            <span className="font-bold text-accent">{formatHarga(props.total)}</span>
          </div>
        </div>

        {props.status === "menunggu" && (
          <>
            <Countdown expiresAt={props.expiresAt} />
            <form action={syncAction}>
              <input type="hidden" name="orderId" value={props.orderId} />
              <input type="hidden" name="locale" value={locale} />
              <button
                type="submit"
                disabled={syncPending}
                className="w-full rounded-lg border border-primary px-4 py-2.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white disabled:opacity-50"
              >
                {syncPending ? t("checking") : t("checkStatus")}
              </button>
            </form>
            {(syncState?.error || syncState?.success) && (
              <p className={`text-[10px] ${syncState?.error ? "text-error" : "text-success"}`}>
                {syncState?.error ?? syncState?.success}
              </p>
            )}
            {props.isMock && (
              <form action={mockAction} className="border-t border-dashed border-warning pt-3">
                <input type="hidden" name="orderId" value={props.orderId} />
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  disabled={mockPending}
                  className="w-full rounded-lg bg-warning px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {mockPending ? "..." : t("mockPay")}
                </button>
                {mockState?.error && <p className="mt-1 text-[10px] text-error">{mockState.error}</p>}
              </form>
            )}
          </>
        )}

        <p className="text-[10px] leading-relaxed text-text-secondary">{t("noRefund")}</p>
      </aside>
    </div>
  );
}
