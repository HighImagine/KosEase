import { createAdminClient } from "@/lib/supabase/admin";
import type { Pembayaran } from "@/lib/db/types";
import { getPaymentGateway, isMockPayment } from "./index";

export type AppliedPayment = Pembayaran & { kos_nama?: string };

export type CreatePaymentInput = {
  pemesananId: string;
  userId: string;
  grossAmount: number;
  method: "snap";
  orderId?: string;
  redirectUrl?: string;
  customer?: { nama?: string | null; email?: string | null; wa?: string | null };
};

// Order id unik & mudah dibaca di dashboard Midtrans. Prefix statis "KE"
// memudahkan pemisahan transaksi KosEase dari transaksi lain di akun gateway.
export function makeOrderId(pemesananId: string): string {
  const short = pemesananId.replace(/-/g, "").slice(0, 10).toUpperCase();
  return `KE-${short}-${Date.now().toString(36).toUpperCase()}`;
}

// Pembayaran aktif (belum kedaluwarsa) untuk satu pemesanan. Dipakai agar
// klik ganda / reload tidak membuat transaksi Midtrans baru.
export async function findActivePayment(pemesananId: string): Promise<Pembayaran | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("pembayaran")
    .select("*")
    .eq("pemesanan_id", pemesananId)
    .eq("status", "menunggu")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  return (data?.[0] as Pembayaran | undefined) ?? null;
}

// Buat transaksi gateway lalu simpan barisnya. Tidak ada refund: transaksi
// yang sudah dibuat tidak bisa dibatalkan dari UI, hanya kedaluwarsa.
export async function createPayment(input: CreatePaymentInput): Promise<Pembayaran> {
  const orderId = input.orderId ?? makeOrderId(input.pemesananId);
  const gateway = getPaymentGateway();
  const charge = await gateway.charge({
    orderId,
    grossAmount: input.grossAmount,
    method: input.method,
    redirectUrl: input.redirectUrl,
    customer: input.customer,
  });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("pembayaran")
    .insert({
      pemesanan_id: input.pemesananId,
      user_id: input.userId,
      order_id: charge.orderId,
      gateway: isMockPayment() ? "mock" : "midtrans",
      metode: charge.metode,
      bank: null,
      va_number: null,
      bill_key: null,
      biller_code: null,
      qr_url: null,
      qr_string: null,
      gross_amount: input.grossAmount,
      status: "menunggu",
      expires_at: charge.expiresAt,
      gateway_payload: { ...charge.raw, transaction_id: charge.transactionId, snap_token: charge.snapToken, redirect_url: charge.redirectUrl },
    })
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message ?? "Gagal menyimpan pembayaran");
  return data as Pembayaran;
}

// Sinkronkan status dari gateway (fallback bila webhook terlambat/tidak sampai).
export async function syncPayment(orderId: string): Promise<Pembayaran | null> {
  const gateway = getPaymentGateway();
  const admin = createAdminClient();
  const { data: payRows } = await admin.from("pembayaran").select("gateway_payload").eq("order_id", orderId).limit(1);
  const pay = payRows?.[0] as { gateway_payload: Record<string, unknown> | null } | undefined;
  const transactionId =
    typeof pay?.gateway_payload?.transaction_id === "string" && pay.gateway_payload.transaction_id
      ? pay.gateway_payload.transaction_id
      : orderId;
  const remote = await gateway.getStatus(transactionId);
  return applyPaymentStatus(orderId, remote.status, remote.raw);
}

// Penjaga sisi server: transaksi yang lewat expires_at ditutup lokal tanpa
// menunggu webhook. Idempoten, aman dipanggil saat halaman dibuka.
export async function expireOverduePayment(payment: Pembayaran): Promise<Pembayaran> {
  if (payment.status !== "menunggu") return payment;
  if (new Date(payment.expires_at).getTime() > Date.now()) return payment;
  const transactionId =
    typeof payment.gateway_payload?.transaction_id === "string" && payment.gateway_payload.transaction_id
      ? payment.gateway_payload.transaction_id
      : payment.order_id;
  try {
    await getPaymentGateway().expire(transactionId);
  } catch {
    // Transaksi mungkin sudah kedaluwarsa di gateway; status lokal tetap ditutup.
  }
  return (await applyPaymentStatus(payment.order_id, "kedaluwarsa", {
    reason: "local_expiry",
  })) ?? payment;
}

// Terapkan status gateway ke DB secara idempoten. Dipakai webhook, sync manual,
// dan endpoint mock. Tidak ada refund.
export async function applyPaymentStatus(
  orderId: string,
  status: "pending" | "dibayar" | "kedaluwarsa" | "gagal",
  raw: Record<string, unknown>
): Promise<Pembayaran | null> {
  const admin = createAdminClient();
  const { data: rows } = await admin.from("pembayaran").select("*").eq("order_id", orderId).limit(1);
  const pay = rows?.[0] as Pembayaran | undefined;
  if (!pay) return null;

  const internal = status === "pending" ? "menunggu" : status;

  if (internal === "dibayar") {
    if (pay.status === "dibayar") {
      await admin.from("pembayaran").update({ gateway_payload: raw }).eq("id", pay.id);
      return { ...pay, gateway_payload: raw };
    }
    const { data: updated } = await admin
      .from("pembayaran")
      .update({ status: "dibayar", paid_at: new Date().toISOString(), gateway_payload: raw })
      .eq("id", pay.id)
      .eq("status", "menunggu")
      .select("*");
    const next = (updated?.[0] as Pembayaran | undefined) ?? { ...pay, status: "dibayar" as const };

    const ctx = await bookingContext(pay.pemesanan_id);
    if (ctx) {
      await admin.from("notifikasi").insert([
        {
          user_id: ctx.user_id,
          jenis: "pemesanan",
          judul: `Pembayaran ${ctx.kos_nama} Diterima`,
          isi: "Pembayaran Anda sudah kami terima. Pesanan otomatis terkonfirmasi — menunggu masa sewa dimulai.",
          href: "/dashboard/reservasi",
        },
        ...(ctx.id_pemilik
          ? [
              {
                user_id: ctx.id_pemilik,
                jenis: "pemesanan",
                judul: `Pembayaran Masuk — ${ctx.kos_nama}`,
                isi: "Penyewa sudah membayar. Pesanan otomatis terkonfirmasi (auto-confirm).",
                href: "/dashboard/pemilik/reservasi",
              },
            ]
          : []),
      ]);
    }
    // Auto-confirm: dana sudah lunas (settlement) → booking langsung diproses
    // (decrement stok + status dikonfirmasi) tanpa action manual owner.
    const { error: confirmError } = await admin.rpc("konfirmasi_pemesanan", { p_id: pay.pemesanan_id });
    if (confirmError) {
      console.error("Auto-confirm gagal setelah pembayaran lunas:", confirmError.message);
    }

    return next;
  }

  // Expire / gagal: hanya berlaku untuk pembayaran yang belum dibayar.
  if (pay.status !== "menunggu") return pay;

  const { data: updated } = await admin
    .from("pembayaran")
    .update({ status: internal, gateway_payload: raw })
    .eq("id", pay.id)
    .eq("status", "menunggu")
    .select("*");
  const next = (updated?.[0] as Pembayaran | undefined) ?? { ...pay, status: internal };

  // Batalkan pesanan yang masih menunggu (belum dikonfirmasi pemilik).
  const { data: bookingRows } = await admin
    .from("pemesanan")
    .select("id, user_id, kos_id, status")
    .eq("id", pay.pemesanan_id)
    .limit(1);
  const booking = bookingRows?.[0] as { id: string; user_id: string; kos_id: string; status: string } | undefined;
  if (booking && booking.status === "menunggu") {
    await admin.from("pemesanan").update({ status: "dibatalkan" }).eq("id", booking.id).eq("status", "menunggu");
    const { data: kosRows } = await admin.from("kos").select("nama").eq("id_kos", booking.kos_id).limit(1);
    const kosNama = (kosRows?.[0] as { nama?: string } | undefined)?.nama ?? "Kos";
    await admin.from("notifikasi").insert({
      user_id: booking.user_id,
      jenis: "pemesanan",
      judul: `Pembayaran ${kosNama} Kedaluwarsa`,
      isi: "Batas waktu pembayaran habis. Pesanan dibatalkan otomatis — silakan pesan ulang.",
      href: "/dashboard/reservasi",
    });
  }

  return next;
}

async function bookingContext(pemesananId: string) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("pemesanan")
    .select("id, user_id, kos_id, status")
    .eq("id", pemesananId)
    .limit(1);
  const booking = data?.[0] as { id: string; user_id: string; kos_id: string; status: string } | undefined;
  if (!booking) return null;
  const { data: kosRows } = await admin.from("kos").select("nama, id_pemilik").eq("id_kos", booking.kos_id).limit(1);
  const kos = kosRows?.[0] as { nama?: string; id_pemilik?: string } | undefined;
  return {
    ...booking,
    kos_nama: kos?.nama ?? "Kos",
    id_pemilik: kos?.id_pemilik ?? null,
  };
}
