import DashboardNavbar from "@/components/DashboardNavbar";
import DashboardSidebarUserWrapper from "@/components/DashboardSidebarWrapper";
import EmptyStateCard from "@/components/EmptyStateCard";
import { getMinKamarHargaByKos, getMyKosList, getPendingPenarikan, getPendingPengajuanPublikasi } from "@/lib/db/queries";
import { formatHarga } from "@/lib/format";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { AjukanPenarikanButton, AjukanPublikasiButton, DeleteKosButton } from "./KosListActions";

export default async function KelolaKosPage() {
  const t = await getTranslations("KelolaKos");
  const tc = await getTranslations("Common");
  const to = await getTranslations("OwnerOnboarding");
  const [kosList, pending, pendingPublikasi] = await Promise.all([
    getMyKosList(),
    getPendingPenarikan(),
    getPendingPengajuanPublikasi(),
  ]);
  const hargaByKos = await getMinKamarHargaByKos(kosList.map((k) => k.id_kos));
  const pendingByKos = new Map(pending.map((p) => [p.kos_id, p.alasan]));
  const pendingPublikasiByKos = new Map(pendingPublikasi.map((p) => [p.kos_id, p]));

  return (
    <div className="flex min-h-screen bg-background">
      <DashboardSidebarUserWrapper />

      <div className="flex flex-1 flex-col">
        <DashboardNavbar title={t("title")} />

        <main className="flex-1 p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-xl font-bold text-text-primary">{t("heading")}</h2>
            {kosList.length > 0 && (
              <Link href="/dashboard/pemilik/kos/tambah" className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark">
                {t("add")}
              </Link>
            )}
          </div>

          {kosList.length === 0 ? (
            <EmptyStateCard
              badge={to("badge")}
              title={to("title")}
              description={to("desc")}
              ctaLabel={to("cta")}
              ctaHref="/dashboard/pemilik/kos/tambah"
              steps={[
                { title: to("step1Title"), description: to("step1Desc") },
                { title: to("step2Title"), description: to("step2Desc") },
                { title: to("step3Title"), description: to("step3Desc") },
              ]}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {kosList.map((kos) => (
                <div key={kos.id_kos} className="rounded-xl bg-surface p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-heading text-base font-bold text-text-primary">{kos.nama}</h3>
                      <p className="mt-0.5 text-xs text-text-secondary">{kos.lokasi} · {kos.tipe}</p>
                      <p className="mt-1 text-sm font-bold text-primary">{formatHarga(hargaByKos.get(kos.id_kos) ?? 0)}<span className="text-xs font-normal text-text-secondary"> {tc("perMonth")}</span></p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold text-white ${kos.status_publikasi === "tayang" ? "bg-success" : "bg-warning"}`}>
                      {kos.status_publikasi === "tayang" ? t("tayang") : t("draft")}
                    </span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link href={`/dashboard/pemilik/kos/${kos.id_kos}`} className="rounded-lg bg-primary px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-primary-dark">
                      {t("manage")}
                    </Link>
                    {kos.status_publikasi === "tayang" && (
                      <Link href={`/kos/${kos.id_kos}`} className="rounded-lg border border-border px-3 py-1.5 text-[10px] font-semibold text-text-secondary hover:text-primary">
                        {t("viewPublic")}
                      </Link>
                    )}
                    {kos.status_publikasi === "tayang" ? (
                      <AjukanPenarikanButton kosId={kos.id_kos} alasan={pendingByKos.get(kos.id_kos) ?? null} />
                    ) : (
                      <AjukanPublikasiButton kosId={kos.id_kos} pending={pendingPublikasiByKos.has(kos.id_kos)} />
                    )}
                    <DeleteKosButton kosId={kos.id_kos} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
