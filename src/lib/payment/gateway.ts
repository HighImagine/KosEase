import type { MetodePembayaran } from "@/lib/db/types";

export type ChargeInput = {
  orderId: string;
  grossAmount: number;
  method: "snap";
  redirectUrl?: string;
  customer?: { nama?: string | null; email?: string | null; wa?: string | null };
};

export type ChargeResult = {
  orderId: string;
  metode: MetodePembayaran;
  transactionId: string;
  snapToken: string;
  redirectUrl: string | null;
  expiresAt: string;
  mock: boolean;
  raw: Record<string, unknown>;
};

export type GatewayStatus = {
  orderId: string;
  status: "pending" | "dibayar" | "kedaluwarsa" | "gagal";
  raw: Record<string, unknown>;
};

export interface PaymentGateway {
  charge(input: ChargeInput): Promise<ChargeResult>;
  getStatus(orderId: string): Promise<GatewayStatus>;
  expire(orderId: string): Promise<void>;
}

export const SNAP_CHECKOUT_BASE = "https://app.midtrans.com/snap/v1/checkout";

// Status mentah Midtrans -> status internal.
export function mapGatewayStatus(raw: string): GatewayStatus["status"] {
  if (raw === "settlement" || raw === "capture" || raw === "settle") return "dibayar";
  if (raw === "expire") return "kedaluwarsa";
  if (raw === "pending") return "pending";
  return "gagal";
}
