// Gateway tiruan untuk pengembangan tanpa Server Key Midtrans.
// Hanya aktif di non-production saat MIDTRANS_SERVER_KEY kosong.
import { createHash } from "node:crypto";
import type { ChargeInput, ChargeResult, GatewayStatus, PaymentGateway } from "./gateway";

function digits(seed: string, length: number): string {
  const hex = createHash("sha256").update(seed).digest("hex");
  let out = "";
  for (let i = 0; out.length < length; i++) {
    out += (parseInt(hex.slice(i % hex.length, (i % hex.length) + 2), 16) % 10).toString();
  }
  return out;
}

export const mockGateway: PaymentGateway = {
  async charge(input: ChargeInput): Promise<ChargeResult> {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const isQris = input.method === "qris";
    return {
      orderId: input.orderId,
      metode: isQris ? "qris" : input.bank === "mandiri" ? "echannel" : input.bank === "permata" ? "permata" : "bank_transfer",
      bank: isQris ? null : (input.bank ?? null),
      vaNumber: isQris ? null : `8808${digits(input.orderId, 12)}`,
      billKey: input.bank === "mandiri" ? digits(input.orderId, 12) : null,
      billerCode: input.bank === "mandiri" ? "70012" : null,
      qrUrl: null,
      qrString: isQris ? `MOCK-QRIS-${digits(input.orderId, 16)}` : null,
      expiresAt,
      mock: true,
      raw: { mock: true, order_id: input.orderId },
    };
  },

  async getStatus(orderId: string): Promise<GatewayStatus> {
    return { orderId, status: "pending", raw: { mock: true } };
  },

  async expire(): Promise<void> {
    // Tidak ada yang perlu dilakukan di mode mock.
  },
};
