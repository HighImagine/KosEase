"use client";

import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createPembayaranAction } from "./actions";
import { formatHarga } from "@/lib/format";

type FormState = { error?: string; success?: string } | null;

type Props = {
  pemesananId: string;
  kosNama: string;
  kamarNama: string;
  total: number;
  mock: boolean;
  retry?: boolean;
};

export default function KonfirmasiPembayaran({ pemesananId, kosNama, kamarNama, total, mock, retry }: Props) {
  const t = useTranslations("Pembayaran");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState(createPembayaranAction as never, null as FormState);

  return (
    <form action={formAction} className="mx-auto max-w-xl">
      <input type="hidden" name="pemesananId" value={pemesananId} />
      <input type="hidden" name="locale" value={locale} />

      <div className="space-y-4">
        {state?.error && (
          <p className="rounded-lg bg-error/10 px-3 py-2 text-xs text-error">{state.error}</p>
        )}
        {mock && (
          <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[11px] text-text-primary">
            {t("mockNotice")}
          </p>
        )}
      </div>

      <aside className="space-y-4 rounded-2xl bg-surface p-6 shadow-sm">
        <h2 className="font-heading text-sm font-bold text-text-primary">{t("summary")}</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-text-secondary">{t("summaryKos")}</span>
            <span className="text-right font-semibold text-text-primary">{kosNama}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-text-secondary">{t("summaryKamar")}</span>
            <span className="text-right font-semibold text-text-primary">{kamarNama}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2">
            <span className="font-bold text-text-primary">{t("summaryTotal")}</span>
            <span className="font-bold text-accent">{formatHarga(total)}</span>
          </div>
        </div>
        <p className="rounded-lg bg-blue-50 px-3 py-2.5 text-[11px] leading-4 text-blue-700">
          {t("noRefund")}
        </p>
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-accent py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-600 disabled:opacity-50"
        >
          {pending ? t("creating") : retry ? t("bayarUlang") : t("confirmPay")}
        </button>
      </aside>
    </form>
  );
}
