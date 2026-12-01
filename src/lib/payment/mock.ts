// Gateway tiruan untuk pengembangan tanpa Server Key Midtrans.
// Hanya aktif di non-production saat MIDTRANS_SERVER_KEY kosong.
import type { ChargeInput, ChargeResult, GatewayStatus, PaymentGateway } from "./gateway";

export const mockGateway: PaymentGateway = {
  async charge(input: ChargeInput): Promise<ChargeResult> {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    return {
      orderId: input.orderId,
      metode: "snap",
      transactionId: "",
      snapToken: "",
      redirectUrl: null,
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
