import type { BankPembayaran, MetodePembayaran } from "@/lib/db/types";

export type ChargeInput = {
  orderId: string;
  grossAmount: number;
  method: "va" | "qris";
  bank?: BankPembayaran;
  customer?: { nama?: string | null; email?: string | null; wa?: string | null };
};

export type ChargeResult = {
  orderId: string;
  metode: MetodePembayaran;
  bank: BankPembayaran | null;
  vaNumber: string | null;
  billKey: string | null;
  billerCode: string | null;
  qrUrl: string | null;
  qrString: string | null;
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

export const VA_BANKS: BankPembayaran[] = ["bca", "bni", "bri", "mandiri", "permata", "cimb"];

export const BANK_LABEL: Record<BankPembayaran, string> = {
  bca: "BCA",
  bni: "BNI",
  bri: "BRI",
  mandiri: "Mandiri",
  permata: "Permata",
  cimb: "CIMB Niaga",
};

// Status mentah Midtrans -> status internal.
export function mapGatewayStatus(raw: string): GatewayStatus["status"] {
  if (raw === "settlement" || raw === "capture" || raw === "settle") return "dibayar";
  if (raw === "expire") return "kedaluwarsa";
  if (raw === "pending") return "pending";
  return "gagal";
}
