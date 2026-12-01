import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import NavbarWrapper from "@/components/NavbarWrapper";
import Footer from "@/components/Footer";
import { createClient } from "@/lib/supabase/server";
import { syncPayment } from "@/lib/payment/service";
import { formatHarga } from "@/lib/format";
import type { Pembayaran } from "@/lib/db/types";
import { Link } from "@/i18n/navigation";
import { IconCheck } from "@tabler/icons-react";
import VerifyingPanel from "./VerifyingPanel";

type PageProps = {
  params: Promise<{ locale: string; orderId: string }>;
};

export default async function PembayaranBerhasilPage({ params }: PageProps) {
  const { orderId, locale } = await params;
  const t = await getTranslations("Pembayaran");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/login?next=/pembayaran/${orderId}/berhasil`);

  const { data: payRows } = await supabase.from("pembayaran").select("*").eq("order_id", orderId).limit(1);
  const row = payRows?.[0] as Pembayaran | undefined;
  if (!row || row.user_id !== user.id) notFound();

  // Rekonsiliasi dari gateway: webhook bisa telat saat popup Snap baru ditutup.
  const payment = (await syncPayment(orderId)) ?? row;

  const { data: bookRows } = await supabase
    .from("pemesanan")
    .select("kos_id, kamar_id")
    .eq("id", payment.pemesanan_id)
    .limit(1);
  const booking = bookRows?.[0] as { kos_id: string; kamar_id: string } | undefined;

  const [{ data: kosRows }, { data: kamarRows }] = booking
    ? await Promise.all([
        supabase.from("kos").select("nama").eq("id_kos", booking.kos_id).limit(1),
        supabase.from("kamar").select("nama").eq("id", booking.kamar_id).limit(1),
      ])
    : [{ data: null }, { data: null }];

  const kosNama = (kosRows?.[0] as { nama?: string } | undefined)?.nama ?? "Kos";
  const kamarNama = (kamarRows?.[0] as { nama?: string } | undefined)?.nama ?? "Kamar";
  const paid = payment.status === "dibayar";

  return (
    <main className="flex min-h-screen flex-col bg-background">
      <NavbarWrapper />
      <div className="mx-auto w-full max-w-xl flex-1 px-6 py-12">
        {paid ? (
          <>
            <section className="rounded-2xl border border-success/30 bg-success/5 p-6 text-center">
              <p className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-success text-white">
                <IconCheck size={32} />
              </p>
              <h1 className="mt-3 font-heading text-lg font-bold text-text-primary">{t("successTitle")}</h1>
              <p className="mt-1 text-xs text-text-secondary">{t("successDesc")}</p>
              {payment.paid_at && (
                <p suppressHydrationWarning className="mt-2 text-[10px] text-text-secondary">
                  {t("paidAt", { date: new Date(payment.paid_at).toLocaleString() })}
                </p>
              )}
            </section>

            <aside className="mt-4 space-y-2 rounded-2xl bg-surface p-6 shadow-sm">
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-text-secondary">{t("summaryKos")}</span>
                <span className="text-right font-semibold text-text-primary">{kosNama}</span>
              </div>
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-text-secondary">{t("summaryKamar")}</span>
                <span className="text-right font-semibold text-text-primary">{kamarNama}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="font-bold text-text-primary">{t("summaryTotal")}</span>
                <span className="font-bold text-accent">{formatHarga(payment.gross_amount)}</span>
              </div>
              <p className="pt-1 text-[10px] text-text-secondary">{t("orderId", { id: payment.order_id })}</p>
            </aside>

            <Link
              href="/dashboard/reservasi"
              className="mt-5 block rounded-lg bg-primary py-3 text-center text-sm font-semibold text-white hover:bg-primary-dark"
            >
              {t("seeReservation")}
            </Link>
          </>
        ) : (
          <VerifyingPanel orderId={payment.order_id} />
        )}
      </div>
      <Footer />
    </main>
  );
}