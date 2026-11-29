// Notifikasi Midtrans (HTTP POST). Signature wajib valid; status diterapkan
// idempoten oleh service. Tidak ada refund.
import { NextResponse } from "next/server";
import { mapGatewayStatus, verifyMidtransSignature } from "@/lib/payment";
import { applyPaymentStatus } from "@/lib/payment/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const signaturePayload = {
    order_id: typeof payload.order_id === "string" ? payload.order_id : undefined,
    status_code: payload.status_code != null ? String(payload.status_code) : undefined,
    gross_amount: payload.gross_amount != null ? String(payload.gross_amount) : undefined,
    signature_key: typeof payload.signature_key === "string" ? payload.signature_key : undefined,
  };

  if (!verifyMidtransSignature(signaturePayload)) {
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }

  const transactionStatus = String(payload.transaction_status ?? "");
  const fraudStatus = String(payload.fraud_status ?? "");
  if (transactionStatus === "capture" && fraudStatus && fraudStatus !== "accept") {
    // Kartu kredit dengan fraud challenge: jangan tandai lunas.
    return NextResponse.json({ ok: true, ignored: true });
  }

  const status = mapGatewayStatus(transactionStatus);
  const updated = await applyPaymentStatus(signaturePayload.order_id!, status, payload);
  if (!updated) return NextResponse.json({ ok: false, error: "unknown_order" }, { status: 404 });

  return NextResponse.json({ ok: true });
}
