import DashboardNavbar from "@/components/DashboardNavbar";
import { getFasilitasMaster, getOwnedKosDetail, getPendingPenarikan } from "@/lib/db/queries";
import { updateKosAction } from "@/app/[locale]/kos/actions";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { IconArrowLeft } from "@tabler/icons-react";
import KosForm from "../KosForm";
import { AjukanPenarikanButton, DeleteKosButton, PublikasiToggle } from "../KosListActions";
import GaleriManager from "./GaleriManager";
import FasilitasPicker from "./FasilitasPicker";
import AturanManager from "./AturanManager";

type PageProps = {
  params: Promise<{ id: string }>;
};

function Section({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-6 shadow-sm">
      <h2 className="font-heading text-base font-bold text-text-primary">{title}</h2>
      <p className="mt-1 text-xs text-text-secondary">{desc}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function KelolaKosDetailPage({ params }: PageProps) {
  const { id } = await params;
  const t = await getTranslations("KelolaKos");
  const tk = await getTranslations("KelolaKosDetail");
  const tc = await getTranslations("Common");
  const detail = await getOwnedKosDetail(id);

  if (!detail) {
    return (
      <div className="min-h-screen bg-background">
        <DashboardNavbar title={t("title")} />
        <main className="flex-1 p-6">
          <div className="rounded-xl bg-surface p-8 text-center">
            <p className="text-sm text-text-secondary">{tc("noAccess")}</p>
            <Link href="/dashboard/pemilik/kos" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
              <IconArrowLeft size={14} stroke={2} />
              {t("backToList")}
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const { kos, kamar, galeri, fasilitas } = detail;
  const master = await getFasilitasMaster();
  const pending = await getPendingPenarikan();
  const alasanPenarikan = pending.find((p) => p.kos_id === kos.id_kos)?.alasan ?? null;

  // Tanpa sidebar: halaman form fokus penuh.
  return (
    <div className="min-h-screen bg-background">
        <DashboardNavbar title={t("manageTitle", { name: kos.nama })} />

        <main className="flex-1 p-6">
          <div className="mx-auto max-w-2xl space-y-4">
            <Link href="/dashboard/pemilik/kos" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark">
              <IconArrowLeft size={14} stroke={2} />
              {t("backToList")}
            </Link>

            <Section title={tk("dataTitle")} desc={tk("dataDesc")}>
              <KosForm kos={kos} action={updateKosAction} />
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <span className="text-[11px] text-text-secondary">
                  {tk("status")} <strong className="text-text-primary">{kos.status_publikasi === "tayang" ? t("tayang") : t("draft")}</strong>
                </span>
                {kos.status_publikasi === "tayang" ? (
                  <AjukanPenarikanButton kosId={kos.id_kos} alasan={alasanPenarikan} />
                ) : (
                  <PublikasiToggle kosId={kos.id_kos} status={kos.status_publikasi} />
                )}
                <DeleteKosButton kosId={kos.id_kos} />
              </div>
            </Section>

            <Section title={tk("kamarTitle")} desc={tk("kamarDesc")}>
              {kamar.length === 0 ? (
                <div className="rounded-xl border border-dashed border-primary/40 bg-primary-light/40 px-4 py-5 text-center">
                  <p className="text-xs font-semibold text-text-primary">{tk("kamarEmpty")}</p>
                  <Link
                    href={`/dashboard/pemilik/kamar?kos=${kos.id_kos}`}
                    className="mt-3 inline-flex rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-dark"
                  >
                    {tk("kamarEmptyCta")}
                  </Link>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-text-secondary">{tk("kamarCount", { n: kamar.length })}</p>
                  <Link
                    href={`/dashboard/pemilik/kamar?kos=${kos.id_kos}`}
                    className="rounded-lg border border-border px-3 py-1.5 text-[10px] font-semibold text-text-secondary hover:text-primary"
                  >
                    {tk("kamarManage")}
                  </Link>
                </div>
              )}
            </Section>

            <Section title={tk("galeriTitle")} desc={tk("galeriDesc")}>
              <GaleriManager kosId={kos.id_kos} galeri={galeri} />
            </Section>

            <Section title={tk("fasilitasTitle")} desc={tk("fasilitasDesc")}>
              <FasilitasPicker kosId={kos.id_kos} master={master} selected={fasilitas} />
            </Section>

            <Section title={tk("aturanTitle")} desc={tk("aturanDesc")}>
              <AturanManager kosId={kos.id_kos} selected={kos.aturan ?? []} maksPenghuni={kos.maks_penghuni} tipe={kos.tipe} />
            </Section>
          </div>
        </main>
    </div>
  );
}
