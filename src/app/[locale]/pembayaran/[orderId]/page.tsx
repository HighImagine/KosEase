import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import NavbarWrapper from "@/components/NavbarWrapper";
import { createClient } from "@/lib/supabase/server";
import { isMockPayment } from "@/lib/payment";
import { expireOverduePayment } from "@/lib/payment/service";
import type { Pembayaran } from "@/lib/db/types";
import { Link } from "@/i18n/navigation";
import { IconArrowLeft } from "@tabler/icons-react";
import PaymentPanel from "./PaymentPanel";

type PageProps = {
  params: Promise<{ locale: string; orderId: string }>;
};

export default async function PembayaranDetailPage({ params }: PageProps) {
  const { orderId, locale } = await params;
  const t = await getTranslations("Pembayaran");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/${locale}/login?next=/pembayaran/${orderId}`);
  }

  const { data: payRows } = await supabase.from("pembayaran").select("*").eq("order_id", orderId).limit(1);
  let payment = payRows?.[0] as Pembayaran | undefined;
  if (!payment) notFound();

  // Tutup transaksi yang lewat batas waktu tanpa menunggu webhook.
  payment = await expireOverduePayment(payment);

  const { data: bookRows } = await supabase
    .from("pemesanan")
    .select("id, kos_id, kamar_id")
    .eq("id", payment.pemesanan_id)
    .limit(1);
  const booking = bookRows?.[0] as { id: string; kos_id: string; kamar_id: string } | undefined;

  const [{ data: kosRows }, { data: kamarRows }] = booking
    ? await Promise.all([
        supabase.from("kos").select("nama").eq("id_kos", booking.kos_id).limit(1),
        supabase.from("kamar").select("nama").eq("id", booking.kamar_id).limit(1),
      ])
    : [{ data: null }, { data: null }];

  const kosNama = (kosRows?.[0] as { nama?: string } | undefined)?.nama ?? "Kos";
  const kamarNama = (kamarRows?.[0] as { nama?: string } | undefined)?.nama ?? "Kamar";

  return (
    <main className="min-h-screen bg-background">
      <NavbarWrapper />
      <div className="mx-auto max-w-5xl px-6 py-8">
        <Link href="/dashboard/reservasi" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
          <IconArrowLeft size={14} />
          {t("backToReservasi")}
        </Link>
        <h1 className="mt-3 font-heading text-xl font-bold text-text-primary">
          {payment.status === "menunggu" ? t("payTitle") : t("detailTitle")}
        </h1>
        <p className="mt-1 text-xs text-text-secondary">{t("subtitle")}</p>
        <div className="mt-6">
          <PaymentPanel
            orderId={payment.order_id}
            status={payment.status}
            metode={payment.metode}
            redirectUrl={
              typeof payment.gateway_payload?.redirect_url === "string"
                ? payment.gateway_payload.redirect_url
                : null
            }
            snapToken={
              typeof payment.gateway_payload?.snap_token === "string" ? payment.gateway_payload.snap_token : null
            }
            clientKey={process.env.MIDTRANS_CLIENT_KEY ?? ""}
            total={payment.gross_amount}
            expiresAt={payment.expires_at}
            paidAt={payment.paid_at}
            kosNama={kosNama}
            kamarNama={kamarNama}
            isMock={isMockPayment()}
          />
        </div>
      </div>
    </main>
  );
}
