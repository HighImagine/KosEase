// Midtrans Core API (Virtual Account + QRIS).
// Tidak ada refund: keputusan proyek. Jangan tambahkan panggilan refund di sini.
import { createHash } from "node:crypto";
import type { BankPembayaran } from "@/lib/db/types";
import { mapGatewayStatus, type ChargeInput, type ChargeResult, type GatewayStatus, type PaymentGateway } from "./gateway";

const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
const BASE = isProduction ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";

function authHeader(): string {
  const key = process.env.MIDTRANS_SERVER_KEY;
  if (!key) throw new Error("MIDTRANS_SERVER_KEY belum diisi");
  return `Basic ${Buffer.from(`${key}:${key}`).toString("base64")}`;
}

async function request(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const res = await fetch(`${BASE}${path}`, {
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

function bankPayload(bank: BankPembayaran) {
  if (bank === "mandiri") {
    return {
      payment_type: "echannel",
      echannel: { bill_info1: "Pembayaran KosEase", bill_info2: "Sewa kamar kos" },
    };
  }
  if (bank === "permata") {
    return { payment_type: "permata" };
  }
  return { payment_type: "bank_transfer", bank_transfer: { bank } };
}

export const midtransGateway: PaymentGateway = {
  async charge(input: ChargeInput): Promise<ChargeResult> {
    if (input.method === "va" && !input.bank) throw new Error("Pilih bank terlebih dahulu");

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
      ...(input.method === "qris"
        ? { payment_type: "qris" }
        : bankPayload(input.bank as BankPembayaran)),
    };

    const json = await request("/v2/charge", { method: "POST", body: JSON.stringify(body) });
    const vaNumbers = json.va_numbers as { bank: string; va_number: string }[] | undefined;
    const actions = json.actions as { name: string; url: string }[] | undefined;
    const qr = actions?.find((a) => a.name === "generate-qr-code")?.url ?? null;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    return {
      orderId: input.orderId,
      metode: (json.payment_type as ChargeResult["metode"]) ?? (input.method === "qris" ? "qris" : "bank_transfer"),
      bank: input.method === "qris" ? null : (input.bank as BankPembayaran),
      vaNumber: vaNumbers?.[0]?.va_number ?? (json.permata_va_number as string | undefined) ?? null,
      billKey: (json.bill_key as string | undefined) ?? null,
      billerCode: (json.biller_code as string | undefined) ?? null,
      qrUrl: qr,
      qrString: (json.qr_string as string | undefined) ?? null,
      expiresAt,
      mock: false,
      raw: json,
    };
  },

  async getStatus(orderId: string): Promise<GatewayStatus> {
    const json = await request(`/v2/${encodeURIComponent(orderId)}/status`, { method: "GET" });
    return {
      orderId,
      status: mapGatewayStatus(String(json.transaction_status ?? "")),
      raw: json,
    };
  },

  async expire(orderId: string): Promise<void> {
    await request(`/v2/${encodeURIComponent(orderId)}/expire`, { method: "POST" });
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
