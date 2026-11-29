"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { cairkanPembayaranAction } from "./actions";

type FormState = { error?: string; success?: string } | null;

export function CairkanButton({ pembayaranId }: { pembayaranId: string }) {
  const t = useTranslations("AdminPencairan");
  const [state, formAction, pending] = useActionState(cairkanPembayaranAction as never, null as FormState);
  return (
    <form action={formAction} className="mt-3">
      <input type="hidden" name="pembayaranId" value={pembayaranId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-accent px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
      >
        {pending ? t("cancelling") : state?.success ? t("cairkanSuccess") : t("cairkan")}
      </button>
      {state?.error && <p className="mt-1 text-[10px] text-error">{state.error}</p>}
    </form>
  );
}
