// Midtrans Snap (built-in checkout).
// Tidak ada refund: keputusan proyek. Jangan tambahkan panggilan refund di sini.
import { createHash } from "node:crypto";
import { mapGatewayStatus, type ChargeInput, type ChargeResult, type GatewayStatus, type PaymentGateway } from "./gateway";

const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
// Snap (app.*) hanya untuk membuat transaksi. Status & expire memakai Core API (api.*).
const SNAP_BASE = isProduction ? "https://app.midtrans.com" : "https://app.sandbox.midtrans.com";
const API_BASE = isProduction ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";

function authHeader(): string {
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key) throw new Error("MIDTRANS_SERVER_KEY belum diisi");
  return `Basic ${Buffer.from(`${key}:`).toString("base64")}`;
}

async function request(base: string, path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authHeader(),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    console.error("Midtrans API error:", res.status, json);
    const message = typeof json.status_message === "string" ? json.status_message : `Midtrans error ${res.status}`;
    throw new Error(message);
  }
  return json;
}

function expiry() {
  return { expiry_duration: 24, unit: "hour" as const };
}

export const midtransGateway: PaymentGateway = {
  async charge(input: ChargeInput): Promise<ChargeResult> {
    const body: Record<string, unknown> = {
      transaction_details: { order_id: input.orderId, gross_amount: input.grossAmount },
      custom_expiry: expiry(),
      item_details: [
        {
          id: "sewa-kos",
          price: input.grossAmount,
          quantity: 1,
          name: "Sewa kamar kos",
        },
      ],
      ...(input.customer
        ? {
            customer_details: {
              first_name: input.customer.nama ?? "Penyewa",
              email: input.customer.email ?? undefined,
              phone: input.customer.wa ?? undefined,
            },
          }
        : {}),
      ...(input.redirectUrl ? { callbacks: { finish: input.redirectUrl } } : {}),
    };

    const json = await request(SNAP_BASE, "/snap/v1/transactions", { method: "POST", body: JSON.stringify(body) });
    // Response Snap hanya berisi token + redirect_url (tanpa transaction_id).
    // Pakai order_id sebagai identifier agar status tetap bisa dicek via Core API.
    const transactionId = typeof json.transaction_id === "string" && json.transaction_id ? json.transaction_id : input.orderId;
    const snapToken = typeof json.token === "string" ? json.token : "";
    const redirectUrl = typeof json.redirect_url === "string" ? json.redirect_url : null;


    return {
      orderId: input.orderId,
      metode: "snap",
      transactionId,
      snapToken,
      redirectUrl,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      mock: false,
      raw: json,
    };
  },

  async getStatus(orderId: string): Promise<GatewayStatus> {
    try {
      const json = await request(API_BASE, `/v2/${encodeURIComponent(orderId)}/status`, { method: "GET" });
      const raw = String(json.transaction_status ?? "");
      // Order Snap baru belum punya status sampai customer memilih metode bayar
      // (Midtrans balas 404 di body). Status kosong = masih menunggu, bukan gagal.
      return {
        orderId,
        status: raw ? mapGatewayStatus(raw) : "pending",
        raw: json,
      };
    } catch (err) {
      // Cek status tidak boleh mematikan halaman pembayaran; andalkan webhook.
      console.error("Gagal cek status Midtrans:", err);
      return { orderId, status: "pending", raw: {} };
    }
  },

  async expire(orderId: string): Promise<void> {
    await request(API_BASE, `/v2/${encodeURIComponent(orderId)}/expire`, { method: "POST" });
  },
};

// Verifikasi signature notifikasi: SHA512(order_id + status_code + gross_amount + ServerKey).
export function verifyMidtransSignature(payload: {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
}): boolean {
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key || !payload.order_id || !payload.status_code || !payload.gross_amount || !payload.signature_key) {
    return false;
  }
  const expected = createHash("sha512")
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${key}`)
    .digest("hex");
  return expected === payload.signature_key;
}
