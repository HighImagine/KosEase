import DashboardNavbar from "@/components/DashboardNavbar";
import DashboardSidebarUserWrapper from "@/components/DashboardSidebarWrapper";
import { getAllKosForAdmin, getMinKamarHargaByKos, getPendingPenarikan, getPendingPengajuanPublikasi } from "@/lib/db/queries";
import { formatHarga } from "@/lib/format";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { DeleteKosButton, PublikasiToggle } from "@/app/[locale]/dashboard/pemilik/kos/KosListActions";
import AdminKosFilter from "./AdminKosFilter";
import PenarikanActions from "./PenarikanActions";
import PublikasiActions from "./PublikasiActions";

type PageProps = {
  searchParams: Promise<{ q?: string; status?: string }>;
};

export default async function AdminKosPage({ searchParams }: PageProps) {
  const { q, status } = await searchParams;
  const t = await getTranslations("AdminKos");
  const tk = await getTranslations("KelolaKos");
  const tc = await getTranslations("Common");
  const [kosList, pendingPenarikan, pendingPublikasi] = await Promise.all([
    getAllKosForAdmin(),
    getPendingPenarikan(),
    getPendingPengajuanPublikasi(),
  ]);
  const hargaByKos = await getMinKamarHargaByKos(kosList.map((k) => k.id_kos));
  const pendingByKos = new Map(pendingPenarikan.map((p) => [p.kos_id, p]));
  const pendingPublikasiByKos = new Map(pendingPublikasi.map((p) => [p.kos_id, p]));
  const filtered = kosList.filter((k) => {
    const statusMatch =
      !status ||
      status === "semua" ||
      (status === "penarikan" ? pendingByKos.has(k.id_kos) : status === "publikasi" ? pendingPublikasiByKos.has(k.id_kos) : k.status_publikasi === status);
    const kw = (q ?? "").trim().toLowerCase();
    const haystack = [k.nama, k.lokasi, k.tipe, k.owner_name ?? ""].map((f) => f.toLowerCase());
    const queryMatch = !kw || haystack.some((f) => f.includes(kw));
    return statusMatch && queryMatch;
  });

  return (
    <div className="flex min-h-screen bg-background">
      <DashboardSidebarUserWrapper />

      <div className="flex flex-1 flex-col">
        <DashboardNavbar title={t("title")} />

        <main className="flex-1 p-6">
          <AdminKosFilter />
          <h2 className="font-heading text-xl font-bold text-text-primary mb-4">{t("heading", { n: filtered.length })}</h2>

          {filtered.length === 0 ? (
            <div className="rounded-xl bg-surface p-8 text-center">
              <p className="text-sm text-text-secondary">{t("empty")}</p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filtered.map((kos) => {
                const penarikan = pendingByKos.get(kos.id_kos);
                const publikasi = pendingPublikasiByKos.get(kos.id_kos);
                return (
                <div key={kos.id_kos} className="rounded-xl bg-surface p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-heading text-base font-bold text-text-primary">{kos.nama}</h3>
                      <p className="mt-0.5 text-xs text-text-secondary">
                        {kos.lokasi} · {kos.tipe} · {t("owner", { name: kos.owner_name ?? "-" })}
                      </p>
                      <p className="mt-1 text-sm font-bold text-primary">{formatHarga(hargaByKos.get(kos.id_kos) ?? 0)}<span className="text-xs font-normal text-text-secondary"> {tc("perMonth")}</span></p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold text-white ${kos.status_publikasi === "tayang" ? "bg-success" : "bg-warning"}`}>
                      {kos.status_publikasi === "tayang" ? tk("tayang") : tk("draft")}
                    </span>
                  </div>
                  {penarikan && (
                    <div className="mt-4 rounded-xl border border-warning/40 bg-warning/10 p-3">
                      <p className="text-[10px] font-bold text-warning">{t("withdrawRequest")}</p>
                      <p className="mt-1 text-xs text-text-primary">{penarikan.alasan}</p>
                      <PenarikanActions penarikanId={penarikan.id} kosId={kos.id_kos} />
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {kos.status_publikasi === "tayang" && (
                      <Link href={`/kos/${kos.id_kos}`} className="rounded-lg border border-border px-3 py-1.5 text-[10px] font-semibold text-text-secondary hover:text-primary">
                        {t("viewPublic")}
                      </Link>
                    )}
                    {!penarikan && (publikasi ? (
                      <PublikasiActions publikasiId={publikasi.id} kosId={kos.id_kos} />
                    ) : (
                      <PublikasiToggle kosId={kos.id_kos} status={kos.status_publikasi} />
                    ))}
                    <DeleteKosButton kosId={kos.id_kos} />
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
