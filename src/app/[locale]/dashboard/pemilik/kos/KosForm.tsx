"use client";
import Image from "next/image";
import { useActionState, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Modal from "@/components/Modal";
import { useScrollToMessage } from "@/hooks/useScrollToMessage";
import { IconUsersGroup } from "@tabler/icons-react";
import UploadPopup, { toMB } from "@/components/UploadPopup";
import {
  aturanListForTipe,
  MAKS_PENGHUNI_MAX,
  MAKS_PENGHUNI_MIN,
  type AturanItem,
} from "@/lib/aturan";
import type { AturanKos, Galeri, Kos, TipeKos } from "@/lib/db/types";

type FormState = { error?: string; success?: string } | null;
type KosAction = (_prev: unknown, formData: FormData) => Promise<FormState>;

const inputCls =
  "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-xs text-text-primary outline-none placeholder:text-text-secondary focus:border-primary";
const labelCls = "block text-[10px] font-semibold text-text-primary";
const MAX_BYTES = 2 * 1024 * 1024;

export default function KosForm({
  kos,
  galeri,
  action,
}: { kos?: Kos | null; galeri?: Galeri[]; action: KosAction }) {
  const t = useTranslations("KosForm");
  const ta = useTranslations("AturanKos");
  const locale = useLocale();
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const [formTipe, setFormTipe] = useState<TipeKos>(kos?.tipe ?? "Campur");
  const [aturan, setAturan] = useState<AturanKos[]>(kos?.aturan ?? []);
  const [fileNames, setFileNames] = useState<(string | null)[]>([null, null, null]);
  const [oversize, setOversize] = useState<{ name: string; sizeMB: string } | null>(null);
  const fileRefs = useRef<(HTMLInputElement | null)[]>([null, null, null]);
  // Foto yang sudah ada per caption slot (Sampul / Sisi 1 / Sisi 2) -> penanda
  // agar slot edit tidak tampak kosong.
  const existingByCaption = useMemo(() => {
    const m = new Map<string, Galeri>();
    (galeri ?? []).forEach((g) => {
      if (g.caption && !m.has(g.caption)) m.set(g.caption, g);
    });
    return m;
  }, [galeri]);
  // Sampul + 2 sisi. Urutan ini juga urutan insert ke galeri -> sampul jadi galeri[0] (cover kos).
  const FOTO_SLOTS = [
    { name: "fotoCover", label: "Sampul", caption: "Sampul" },
    { name: "fotoSisi1", label: "Sisi 1", caption: "Sisi 1" },
    { name: "fotoSisi2", label: "Sisi 2", caption: "Sisi 2" },
  ] as const;
  const wrappedAction = async (prev: unknown, formData: FormData) => {
    setDismissedFor(null);
    return await action(prev, formData);
  };
  const [state, formAction, pending] = useActionState(wrappedAction as never, null as FormState);
  const error = state?.error ?? null;
  const msgRef = useRef<HTMLDivElement>(null);
  useScrollToMessage(state, msgRef);

  const toggle = (item: AturanItem, checked: boolean) => {
    setAturan((prev) => {
      let next = checked ? [...prev, item.key] : prev.filter((key) => key !== item.key);
      if (checked && item.conflictsWith) {
        next = next.filter((key) => key !== item.conflictsWith);
      }
      return [...new Set(next)];
    });
  };

  const handleFileChange = (index: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setFileNames((prev) => {
        const next = [...prev];
        next[index] = null;
        return next;
      });
      return;
    }
    if (file.size > MAX_BYTES) {
      setOversize({ name: file.name, sizeMB: toMB(file.size) });
      e.target.value = "";
      return;
    }
    setFileNames((prev) => {
      const next = [...prev];
      next[index] = file.name;
      return next;
    });
  };

  const isCreate = !kos;
  const initialMaks = kos?.maks_penghuni ?? "";

  return (
    <form action={formAction} className="space-y-4">
      <div ref={msgRef}>
        {state?.success && <p className="rounded-md bg-success/10 px-3 py-2 text-xs text-success">{state.success}</p>}
      </div>
      {error && dismissedFor !== error && <Modal open message={error} onClose={() => setDismissedFor(error)} />}
      {kos && <input type="hidden" name="kosId" value={kos.id_kos} />}
      <input type="hidden" name="locale" value={locale} />

      <div>
        <label htmlFor="nama" className={labelCls}>{t("name")}</label>
        <input id="nama" name="nama" required defaultValue={kos?.nama ?? ""} placeholder={t("namePh")} className={inputCls} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="tipe" className={labelCls}>{t("type")}</label>
          <select
            id="tipe"
            name="tipe"
            defaultValue={formTipe}
            onChange={(e) => setFormTipe(e.target.value as TipeKos)}
            className={inputCls}
          >
            <option value="Campur">Campur</option>
            <option value="Laki-laki">Laki-laki</option>
            <option value="Perempuan">Perempuan</option>
          </select>
        </div>
        <div>
          <label htmlFor="lokasi" className={labelCls}>{t("location")}</label>
          <input id="lokasi" name="lokasi" required defaultValue={kos?.lokasi ?? ""} placeholder={t("locationPh")} className={inputCls} />
        </div>
      </div>

      <div>
        <label htmlFor="alamat" className={labelCls}>{t("address")}</label>
        <input id="alamat" name="alamat" required defaultValue={kos?.alamat ?? ""} placeholder={t("addressPh")} className={inputCls} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="harga" className={labelCls}>{t("price")}</label>
          <input id="harga" name="harga" type="number" min={0} step={50000} required defaultValue={kos?.harga ?? 0} className={inputCls} />
          <p className="mt-1 text-[10px] text-text-secondary">{t("priceHint")}</p>
        </div>
        <div>
          <span className={labelCls}>{t("status")}</span>
          {kos ? (
            <>
              <input type="hidden" name="status_publikasi" value={kos.status_publikasi} />
              <p className="mt-1.5 text-xs font-semibold text-text-primary">
                {kos.status_publikasi === "tayang" ? t("tayangOpt") : t("draftOpt")}
              </p>
              <p className="mt-1 text-[10px] text-text-secondary">{t("statusHint")}</p>
            </>
          ) : (
            <select id="status_publikasi" name="status_publikasi" defaultValue="draft" className={inputCls}>
              <option value="draft">{t("draftOpt")}</option>
              <option value="tayang">{t("tayangOpt")}</option>
            </select>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="deskripsi" className={labelCls}>{t("desc")}</label>
        <textarea id="deskripsi" name="deskripsi" rows={4} defaultValue={kos?.deskripsi ?? ""} placeholder={t("descPh")} className={`${inputCls} resize-none`} />
      </div>

      {isCreate && (
        <>
          <div className="space-y-2">
            <h3 className="font-heading text-base font-bold text-text-primary">{ta("title")}</h3>
            <p className="mt-1 text-xs text-text-secondary">{ta("desc")}</p>
            {aturanListForTipe(formTipe).map((item) => {
              const Icon = item.icon;
              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary has-checked:border-primary has-checked:bg-primary-light"
                >
                  <input
                    type="checkbox"
                    name="aturan"
                    value={item.key}
                    checked={aturan.includes(item.key)}
                    onChange={(e) => toggle(item, e.target.checked)}
                    className="accent-primary"
                  />
                  <Icon size={15} stroke={1.8} className="shrink-0" />
                  {ta(item.labelKey)}
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <IconUsersGroup size={16} stroke={1.8} className="text-primary" />
            <label htmlFor="maks_penghuni" className="text-xs font-semibold text-text-primary">
              {ta("maksPenghuni")}
            </label>
            <input
              id="maks_penghuni"
              name="maks_penghuni"
              type="number"
              min={MAKS_PENGHUNI_MIN}
              max={MAKS_PENGHUNI_MAX}
              defaultValue={initialMaks}
              placeholder="1"
              className="w-20 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-text-primary outline-none focus:border-primary"
            />
            <span className="text-xs text-text-secondary">{ta("maksPenghuniSuffix")}</span>
          </div>

          {oversize && (
            <UploadPopup open fileName={oversize.name} sizeMB={oversize.sizeMB} maxMB={2} onClose={() => setOversize(null)} />
          )}
        </>
      )}

      <div className="space-y-2">
        <h3 className="font-heading text-base font-bold text-text-primary">{t("fotoTitle")}</h3>
        <p className="mt-1 text-xs text-text-secondary">{t("fotoDesc")}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {FOTO_SLOTS.map((slot, i) => {
            const existing = existingByCaption.get(slot.caption);
            return (
              <div key={slot.name}>
                {existing ? (
                  <div className="flex flex-col items-center gap-1">
                    <Image
                      src={existing.image_url}
                      alt={slot.label}
                      width={64}
                      height={64}
                      className="rounded-lg border border-border object-cover"
                    />
                    <p className="text-[10px] font-semibold text-text-secondary">{t("fotoAda")}</p>
                    <button
                      type="button"
                      onClick={() => fileRefs.current[i]?.click()}
                      className="rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] font-semibold text-text-primary hover:border-primary hover:text-primary"
                    >
                      {t("fotoGanti")}
                    </button>
                  </div>
                ) : (
                  <div>
                    <span className="block text-[10px] font-semibold text-text-primary">{slot.label}</span>
                    <input
                      ref={(el) => { fileRefs.current[i] = el; }}
                      name={slot.name}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange(i)}
                      className="hidden"
                    />
                    {fileNames[i] && (
                      <p className="mt-1.5 truncate text-[11px] font-semibold text-primary">📎 {fileNames[i]}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => fileRefs.current[i]?.click()}
                      className="mt-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] font-semibold text-text-primary hover:border-primary hover:text-primary"
                    >
                      {fileNames[i] ? t("changeFoto") : t("chooseFoto")}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <button type="submit" disabled={pending} className="flex w-full items-center justify-center rounded-lg bg-primary py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-50">
        {pending ? t("saving") : kos ? t("save") : t("create")}
      </button>
    </form>
  );
}
