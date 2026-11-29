"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { formLocale, withLocale } from "@/lib/locale";
import { VA_BANKS } from "@/lib/payment/gateway";
import { isMockPayment } from "@/lib/payment";
import { applyPaymentStatus, createPayment, findActivePayment, syncPayment } from "@/lib/payment/service";
import type { BankPembayaran } from "@/lib/db/types";

type ActionResult = { error?: string; success?: string };

const createSchema = z.object({
  pemesananId: z.string().uuid("Pesanan tidak valid"),
  metode: z.enum(["va", "qris"]),
  bank: z.string().optional(),
});

export async function createPembayaranAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const locale = formLocale(formData);
  const { pemesananId, metode } = parsed.data;

  const bank = metode === "va" ? (parsed.data.bank as BankPembayaran | undefined) : undefined;
  if (metode === "va" && (!bank || !VA_BANKS.includes(bank))) return { error: "Pilih bank terlebih dahulu" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Harus login terlebih dahulu" };

  const { data } = await supabase
    .from("pemesanan")
    .select("id, user_id, status, total_harga, nama_pemesan, no_wa")
    .eq("id", pemesananId)
    .limit(1);
  const booking = data?.[0] as
    | { id: string; user_id: string; status: string; total_harga: number; nama_pemesan: string; no_wa: string }
    | undefined;
  if (!booking) return { error: "Pesanan tidak ditemukan" };
  if (booking.user_id !== user.id) return { error: "Bukan pesanan Anda" };
  if (booking.status !== "menunggu") return { error: "Pesanan sudah diproses" };
  if ((booking.total_harga ?? 0) <= 0) return { error: "Total pembayaran tidak valid" };

  // Jangan buat transaksi baru bila masih ada yang aktif (klik ganda/reload).
  const active = await findActivePayment(booking.id);
  if (active) redirect(withLocale(`/pembayaran/${active.order_id}`, locale));

  let orderId: string;
  try {
    const payment = await createPayment({
      pemesananId: booking.id,
      userId: user.id,
      grossAmount: booking.total_harga,
      method: metode,
      bank,
      customer: { nama: booking.nama_pemesan, email: user.email ?? null, wa: booking.no_wa },
    });
    orderId = payment.order_id;
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal membuat pembayaran" };
  }

  revalidatePath(`/${locale}/dashboard/reservasi`);
  redirect(withLocale(`/pembayaran/${orderId}`, locale));
}

export async function syncPembayaranAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const orderId = String(formData.get("orderId") ?? "").trim();
  if (!orderId) return { error: "Transaksi tidak valid" };
  const locale = formLocale(formData);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Harus login terlebih dahulu" };

  const { data } = await supabase
    .from("pembayaran")
    .select("order_id, user_id, status")
    .eq("order_id", orderId)
    .limit(1);
  const pay = data?.[0] as { order_id: string; user_id: string; status: string } | undefined;
  if (!pay) return { error: "Transaksi tidak ditemukan" };
  if (pay.user_id !== user.id) return { error: "Bukan transaksi Anda" };
  if (pay.status !== "menunggu") {
    revalidatePath(`/${locale}/pembayaran/${orderId}`);
    return { success: "Status pembayaran sudah diperbarui" };
  }

  try {
    const updated = await syncPayment(orderId);
    revalidatePath(`/${locale}/pembayaran/${orderId}`);
    revalidatePath(`/${locale}/dashboard/reservasi`);
    if (updated?.status === "dibayar") return { success: "Pembayaran diterima" };
    return { success: "Pembayaran belum diterima. Coba lagi beberapa saat." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal memeriksa pembayaran" };
  }
}

// Hanya untuk mode mock (tanpa MIDTRANS_SERVER_KEY, non-production).
// Tombol ini mensimulasikan notifikasi settlement Midtrans.
export async function mockSettlePembayaranAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  if (!isMockPayment() || process.env.NODE_ENV === "production") {
    return { error: "Aksi hanya tersedia di mode pengembangan" };
  }
  const orderId = String(formData.get("orderId") ?? "").trim();
  if (!orderId) return { error: "Transaksi tidak valid" };
  const locale = formLocale(formData);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Harus login terlebih dahulu" };

  const { data } = await supabase
    .from("pembayaran")
    .select("order_id, user_id")
    .eq("order_id", orderId)
    .limit(1);
  const pay = data?.[0] as { order_id: string; user_id: string } | undefined;
  if (!pay || pay.user_id !== user.id) return { error: "Transaksi tidak ditemukan" };

  const updated = await applyPaymentStatus(orderId, "dibayar", { mock: true });
  if (!updated) return { error: "Gagal memperbarui pembayaran" };

  revalidatePath(`/${locale}/pembayaran/${orderId}`);
  revalidatePath(`/${locale}/dashboard/reservasi`);
  revalidatePath(`/${locale}/dashboard/pemilik/reservasi`);
  return { success: "Pembayaran simulasi berhasil" };
}
