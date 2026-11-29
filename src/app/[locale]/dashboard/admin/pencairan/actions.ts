"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { error?: string; success?: string };

// Admin mencairkan dana dari pembayaran yang sudah settlement. Tidak ada refund.
export async function cairkanPembayaranAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const id = String(formData.get("pembayaranId") ?? "");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Harus login terlebih dahulu" };

  const { data: profiles } = await supabase.from("profiles").select("role").eq("id", user.id).limit(1);
  const role = ((profiles?.[0] as { role?: string } | undefined)?.role ?? "").toLowerCase();
  if (role !== "admin") return { error: "Tidak berhak memproses" };

  const { data: payments } = await supabase
    .from("pembayaran")
    .select("id, pemesanan_id, status, payout_status, gross_amount")
    .eq("id", id)
    .limit(1);
  const payment = payments?.[0] as
    | { id: string; pemesanan_id: string; status: string; payout_status: string; gross_amount: number }
    | undefined;
  if (!payment) return { error: "Pembayaran tidak ditemukan" };
  if (payment.status !== "dibayar") return { error: "Pembayaran belum lunas" };
  if (payment.payout_status === "dicairkan") return { success: "Pembayaran sudah dicairkan" };

  const { error } = await supabase
    .from("pembayaran")
    .update({
      payout_status: "dicairkan",
      dicairkan_at: new Date().toISOString(),
      dicairkan_oleh: user.id,
    })
    .eq("id", id)
    .eq("payout_status", "ditahan");

  if (error) return { error: error.message };

  revalidatePath("/id/dashboard/admin");
  revalidatePath("/en/dashboard/admin");
  return { success: "Pembayaran dicairkan" };
}
