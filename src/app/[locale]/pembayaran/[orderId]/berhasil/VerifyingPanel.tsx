"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

// Saat onSuccess baru muncul, webhook Midtrans sering telat — syncPayment di
// server sudah menarik status terbaru, tapi bila belum "dibayar" kita coba lagi.
export default function VerifyingPanel({ orderId }: { orderId: string }) {
  const t = useTranslations("Pembayaran");
  const router = useRouter();

  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [router]);

  return (
    <section className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-center">
      <p className="mx-auto h-14 w-14 animate-pulse rounded-full bg-warning" />
      <h2 className="mt-3 font-heading text-base font-bold text-text-primary">{t("verifyingTitle")}</h2>
      <p className="mt-1 text-xs text-text-secondary">{t("verifyingDesc")}</p>
      <Link
        href={`/pembayaran/${orderId}`}
        className="mt-4 inline-block rounded-lg border border-border px-5 py-2.5 text-xs font-semibold text-text-primary hover:bg-background"
      >
        {t("backToDetail")}
      </Link>
    </section>
  );
}