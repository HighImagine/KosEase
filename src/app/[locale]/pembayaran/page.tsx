import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import NavbarWrapper from "@/components/NavbarWrapper";
import Footer from "@/components/Footer";
import { createClient } from "@/lib/supabase/server";
import { withLocale } from "@/lib/locale";
import { isMockPayment } from "@/lib/payment";
import { findActivePayment } from "@/lib/payment/service";
import { Link } from "@/i18n/navigation";
import { IconArrowLeft } from "@tabler/icons-react";
import KonfirmasiPembayaran from "./KonfirmasiPembayaran";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ pemesanan?: string }>;
};

export default async function PilihPembayaranPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const { pemesanan } = await searchParams;
  const t = await getTranslations("Pembayaran");

  if (!pemesanan) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(withLocale(`/login?next=/pembayaran?pemesanan=${pemesanan}`, locale));

  const { data: rows } = await supabase
    .from("pemesanan")
    .select("id, user_id, status, total_harga, kos_id, kamar_id")
    .eq("id", pemesanan)
    .limit(1);
  const booking = rows?.[0] as
    | { id: string; user_id: string; status: string; total_harga: number; kos_id: string; kamar_id: string }
    | undefined;
  if (!booking || booking.user_id !== user.id) notFound();

  // Sudah ada transaksi aktif / sudah dibayar: lanjutkan ke halaman instruksi.
  const active = await findActivePayment(booking.id);
  if (active) redirect(withLocale(`/pembayaran/${active.order_id}`, locale));
  const { data: latestRows } = await supabase
    .from("pembayaran")
    .select("order_id")
    .eq("pemesanan_id", booking.id)
    .order("created_at", { ascending: false })
    .limit(1);
  const latest = latestRows?.[0] as { order_id: string } | undefined;
  if (latest) redirect(withLocale(`/pembayaran/${latest.order_id}`, locale));

  const [{ data: kosRows }, { data: kamarRows }] = await Promise.all([
    supabase.from("kos").select("nama").eq("id_kos", booking.kos_id).limit(1),
    supabase.from("kamar").select("nama").eq("id", booking.kamar_id).limit(1),
  ]);
  const kosNama = (kosRows?.[0] as { nama?: string } | undefined)?.nama ?? "Kos";
  const kamarNama = (kamarRows?.[0] as { nama?: string } | undefined)?.nama ?? "Kamar";

  if (booking.status === "dibayar" || booking.status === "dikonfirmasi") {
    return (
      <main className="min-h-screen bg-background">
        <NavbarWrapper />
        <div className="mx-auto max-w-xl px-6 py-16 text-center">
          <p className="text-sm text-text-secondary">{t("notPayable")}</p>
          <Link href="/dashboard/reservasi" className="mt-4 inline-block rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-white">
            {t("backToReservasi")}
          </Link>
        </div>
        <Footer />
      </main>
    );
  }

  // Booking dibatalkan (karena kadaluwarsa): tampilkan form pembayaran baru
  // agar bisa bayar ulang tanpa memesan dari nol.
  if (booking.status === "dibatalkan") {
    return (
      <main className="min-h-screen bg-background">
        <NavbarWrapper />
        <div className="mx-auto max-w-xl px-6 py-16 text-center">
          <KonfirmasiPembayaran
            pemesananId={booking.id}
            kosNama={kosNama}
            kamarNama={kamarNama}
            total={booking.total_harga}
            mock={isMockPayment()}
            retry
          />
        </div>
        <Footer />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background">
      <NavbarWrapper />
      <div className="mx-auto max-w-5xl px-6 py-8">
        <Link href="/dashboard/reservasi" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
          <IconArrowLeft size={14} />
          {t("backToReservasi")}
        </Link>
        <h1 className="mt-3 font-heading text-xl font-bold text-text-primary">{t("title")}</h1>
        <p className="mt-1 text-xs text-text-secondary">{t("subtitle")}</p>
        <div className="mt-6">
          <KonfirmasiPembayaran
            pemesananId={booking.id}
            kosNama={kosNama}
            kamarNama={kamarNama}
            total={booking.total_harga}
            mock={isMockPayment()}
          />
        </div>
      </div>
    </main>
  );
}
