"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { IconCheck } from "@tabler/icons-react";
import { formatHarga } from "@/lib/format";
import type { MetodePembayaran } from "@/lib/db/types";
import { Link } from "@/i18n/navigation";
import { mockSettlePembayaranAction, ulangPembayaranAction } from "../actions";

type FormState = { error?: string; success?: string } | null;

export type PaymentPanelData = {
  orderId: string;
  status: "menunggu" | "dibayar" | "kedaluwarsa" | "gagal";
  metode: MetodePembayaran | null;
  redirectUrl: string | null;
  snapToken: string | null;
  clientKey: string;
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

function Countdown({ expiresAt }: { expiresAt: string }) {
  const t = useTranslations("Pembayaran");
  const router = useRouter();
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setRemaining(sisaWaktu(expiresAt));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  // Server menutup transaksi yang lewat batas waktu saat halaman dibuka.
  useEffect(() => {
    if (remaining === null) return;
    if (remaining > 0) return;
    const refresh = window.setTimeout(() => router.refresh(), 1500);
    return () => window.clearTimeout(refresh);
  }, [remaining, router]);

  return (
    <div className="rounded-xl bg-background px-4 py-3 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">{t("timeLeft")}</p>
      <p className="mt-1 font-mono text-2xl font-bold text-text-primary">{remaining === null ? "00:00:00" : formatDurasi(remaining)}</p>
    </div>
  );
}

export default function PaymentPanel(props: PaymentPanelData) {
  const t = useTranslations("Pembayaran");
  const locale = useLocale();
  const router = useRouter();
  const [mockState, mockAction, mockPending] = useActionState(mockSettlePembayaranAction as never, null as FormState);
  const [ulangState, ulangAction, ulangPending] = useActionState(ulangPembayaranAction as never, null as FormState);
  const clientKey = props.clientKey || process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "";


  // Webhook memperbarui DB langsung; polling ringan menjaga UI tetap segar.
  useEffect(() => {
    if (props.status !== "menunggu") return;
    const timer = window.setInterval(() => router.refresh(), 20000);
    return () => window.clearInterval(timer);
  }, [props.status, router]);

  const snapOpenedRef = useRef(false);
  useEffect(() => {
    if (props.status !== "menunggu" || props.isMock) return;
    const token = props.snapToken ?? "";
    // Gunakan `clientKey` (bukan `props.clientKey`)
    if (!token || !clientKey || snapOpenedRef.current) return;

    const w = window as unknown as {
      snap?: { pay?: (token: string, args?: Record<string, unknown>) => void };
    };

     const openSnap = () => {
      if (snapOpenedRef.current) return;
      snapOpenedRef.current = true;
      w.snap?.pay?.(token, {
        onSuccess: () => router.push(`/pembayaran/${props.orderId}/berhasil`),
        onPending: () => router.push(`/pembayaran/${props.orderId}/berhasil`),
        onError: (e: unknown) => console.error("Midtrans Snap gagal", e),
        onClose: () => {},
      });
    };

    if (typeof w.snap?.pay === "function") {
      openSnap();
      return;
    }

    // Gunakan `clientKey` di sini juga
    const scriptUrl = clientKey.startsWith("SB-")
      ? "https://app.sandbox.midtrans.com/snap/snap.js"
      : "https://app.midtrans.com/snap/snap.js";

    const existing = document.querySelector(`script[src="${scriptUrl}"]`);
    if (existing) {
      existing.addEventListener("load", openSnap);
      return () => existing.removeEventListener("load", openSnap);
    }

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.setAttribute("data-client-key", clientKey); // Gunakan `clientKey`
    script.addEventListener("load", openSnap);
    document.head.appendChild(script);

    return () => script.removeEventListener("load", openSnap);
  }, [props.status, props.snapToken, props.isMock, props.orderId, clientKey, router]);

  const statusLabel =
    props.status === "menunggu"
      ? t("statusMenunggu")
      : props.status === "dibayar"
        ? t("statusDibayar")
        : props.status === "kedaluwarsa"
          ? t("statusKedaluwarsa")
          : t("statusGagal");

     const handleOpenSnap = () => {
    const token = props.snapToken ?? "";
    if (!token) return;

    const w = window as unknown as {
      snap?: { pay?: (token: string, args?: Record<string, unknown>) => void };
    };

    if (typeof w.snap?.pay === "function") {
      w.snap.pay(token, {
        onSuccess: () => router.push(`/pembayaran/${props.orderId}/berhasil`),
        onPending: () => router.push(`/pembayaran/${props.orderId}/berhasil`),
        onError: (e: unknown) => console.error("Midtrans Snap gagal", e),
        onClose: () => {},
      });
    } else if (props.redirectUrl) {
      // Fallback hanya jika skrip snap.js benar-benar terblokir browser
      window.location.href = props.redirectUrl;
    }
  };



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
              {props.metode === "snap" ? (
                <>
                  <p className="text-xs leading-relaxed text-text-secondary">{t("snapSteps")}</p>
                  {props.snapToken || props.redirectUrl ? (
                    <>
                      <button
                        type="button"
                        onClick={handleOpenSnap}
                        className="block w-full rounded-lg bg-accent py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-orange-600"
                      >
                        {t("redirectToSnap")}
                      </button>
                      <button
                        type="submit"
                        form="ulang-pembayaran-form"
                        disabled={ulangPending}
                        className="block w-full mt-2 rounded-lg border border-border bg-surface py-3 text-center text-sm font-semibold text-text-primary hover:bg-muted disabled:opacity-50"
                      >
                        {ulangPending ? "..." : t("bayarUlang")}
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-text-secondary">{t("snapMissing")}</p>
                      <button
                        type="submit"
                        form="ulang-pembayaran-form"
                        disabled={ulangPending}
                        className="mt-2 block w-full rounded-lg border border-border bg-surface py-3 text-center text-sm font-semibold text-text-primary hover:bg-muted disabled:opacity-50"
                      >
                        {ulangPending ? "..." : t("bayarUlang")}
                      </button>
                    </>
                  )}
                </>
              ) : null}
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
            {props.paidAt && <p suppressHydrationWarning className="mt-2 text-[10px] text-text-secondary">{t("paidAt", { date: new Date(props.paidAt).toLocaleString() })}</p>}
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
            <Link href="/cari-kos" className="mt-2 inline-block rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-primary-dark">
              {t("rebook")}
            </Link>
            <button
              type="submit"
              form="ulang-pembayaran-form"
              disabled={ulangPending}
              className="mt-2 inline-block rounded-lg border border-border bg-surface px-5 py-2.5 text-xs font-semibold text-text-primary hover:bg-muted disabled:opacity-50"
            >
              {ulangPending ? "..." : t("bayarUlang")}
            </button>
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
              {props.metode === "snap" ? t("snapTitle") : "-"}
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
            <form id="ulang-pembayaran-form" action={ulangAction} style={{ display: "none" }}>
              <input type="hidden" name="orderId" value={props.orderId} />
              <input type="hidden" name="locale" value={locale} />
            </form>
    </div>

  );
}
