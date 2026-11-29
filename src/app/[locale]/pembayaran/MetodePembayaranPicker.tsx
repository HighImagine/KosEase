"use client";

import { useState } from "react";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { IconBuildingBank, IconQrcode } from "@tabler/icons-react";
import { createPembayaranAction } from "./actions";
import { BANK_LABEL, VA_BANKS } from "@/lib/payment/gateway";
import type { BankPembayaran } from "@/lib/db/types";
import { formatHarga } from "@/lib/format";

type FormState = { error?: string; success?: string } | null;

type Props = {
  pemesananId: string;
  kosNama: string;
  kamarNama: string;
  total: number;
  mock: boolean;
};

export default function MetodePembayaranPicker({ pemesananId, kosNama, kamarNama, total, mock }: Props) {
  const t = useTranslations("Pembayaran");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState(createPembayaranAction as never, null as FormState);
  const [metode, setMetode] = useState<"va" | "qris">("va");
  const [bank, setBank] = useState<BankPembayaran>("bca");

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <input type="hidden" name="pemesananId" value={pemesananId} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="metode" value={metode} />
      {metode === "va" && <input type="hidden" name="bank" value={bank} />}

      <div className="space-y-4">
        {state?.error && (
          <p className="rounded-lg bg-error/10 px-3 py-2 text-xs text-error">{state.error}</p>
        )}

        <section className="rounded-2xl bg-surface p-5 shadow-sm">
          <h2 className="font-heading text-sm font-bold text-text-primary">{t("chooseMethod")}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMetode("va")}
              className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                metode === "va" ? "border-primary bg-primary-light" : "border-border hover:border-primary/40"
              }`}
            >
              <IconBuildingBank size={22} stroke={1.7} className="mt-0.5 text-primary" />
              <span>
                <span className="block text-sm font-semibold text-text-primary">{t("vaTitle")}</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-text-secondary">{t("vaDesc")}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMetode("qris")}
              className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                metode === "qris" ? "border-primary bg-primary-light" : "border-border hover:border-primary/40"
              }`}
            >
              <IconQrcode size={22} stroke={1.7} className="mt-0.5 text-primary" />
              <span>
                <span className="block text-sm font-semibold text-text-primary">{t("qrisTitle")}</span>
                <span className="mt-0.5 block text-[11px] leading-4 text-text-secondary">{t("qrisDesc")}</span>
              </span>
            </button>
          </div>
        </section>

        {metode === "va" && (
          <section className="rounded-2xl bg-surface p-5 shadow-sm">
            <h2 className="font-heading text-sm font-bold text-text-primary">{t("chooseBank")}</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {VA_BANKS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setBank(item)}
                  className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    bank === item
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-background text-text-primary hover:border-primary/40"
                  }`}
                >
                  {BANK_LABEL[item]}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-text-secondary">{t("vaHint")}</p>
          </section>
        )}

        {metode === "qris" && (
          <section className="rounded-2xl bg-surface p-5 shadow-sm">
            <p className="text-xs leading-relaxed text-text-secondary">{t("qrisHint")}</p>
          </section>
        )}

        {mock && (
          <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[11px] text-text-primary">
            {t("mockNotice")}
          </p>
        )}
      </div>

      <aside className="space-y-4 self-start rounded-2xl bg-surface p-6 shadow-sm">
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
          {pending ? t("creating") : t("create")}
        </button>
      </aside>
    </form>
  );
}
