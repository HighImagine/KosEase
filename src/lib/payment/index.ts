import { midtransGateway } from "./midtrans";
import { mockGateway } from "./mock";
import type { PaymentGateway } from "./gateway";

export function isMockPayment(): boolean {
  return !process.env.MIDTRANS_SERVER_KEY;
}

export function getPaymentGateway(): PaymentGateway {
  if (isMockPayment()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("MIDTRANS_SERVER_KEY belum diisi di production");
    }
    return mockGateway;
  }
  return midtransGateway;
}

export * from "./gateway";
export { verifyMidtransSignature } from "./midtrans";
