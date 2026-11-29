import { redirect } from "next/navigation";
import DashboardNavbar from "@/components/DashboardNavbar";
import DashboardSidebarUserWrapper from "@/components/DashboardSidebarWrapper";
import StatTile from "@/components/StatTile";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatHarga } from "@/lib/format";
import { getTranslations } from "next-intl/server";
import { CairkanButton } from "./CairkanButton";

type PageProps = {
  searchParams: Promise<{ done?: string }>;
};

type SettledPayment = {
  id: string;
  pemesanan_id: string;
  user_id: string;
  order_id: string;
  metode: string | null;
  bank: string | null;
  gross_amount: number;
  paid_at: string | null;
  payout_status: string;
  created_at: string;
};

export default async function AdminPencairanPage({ searchParams }: PageProps) {
  const t = await getTranslations("AdminPencairan");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/admin/pencairan");
  let role: string | null = null;
  try {
    const { data } = await supabase.from("profiles").select("role").eq("id", user.id).limit(1);
    role = ((data?.[0] as { role?: string } | undefined)?.role ?? null)?.toLowerCase() ?? null;
  } catch {}
  if (role !== "admin") redirect("/");

  const sp = await searchParams;
  const { data: payments } = await supabase
    .from("pembayaran")
    .select("*")
    .eq("status", "dibayar")
    .order("created_at", { ascending: false });

  const list = ((payments ?? []) as SettledPayment[]).filter((p) => p.payout_status === "ditahan");

  const admin = createAdminClient();
  const pemesananIds = [...new Set(list.map((p) => p.pemesanan_id))];
  const bookingRows =
    pemesananIds.length > 0
      ? ((await admin.from("pemesanan").select("id, user_id, kos_id, status").in("id", pemesananIds)).data ??
        []) as { id: string; user_id: string; kos_id: string; status: string }[]
      : [];
  const bookingById = new Map(bookingRows.map((b) => [b.id, b]));

  const kosIds = [...new Set(bookingRows.map((b) => b.kos_id).filter(Boolean))] as string[];
  const kosNames = new Map<string, string>();
  if (kosIds.length > 0) {
    const { data: kosList } = await admin.from("kos").select("id_kos, nama").in("id_kos", kosIds);
    for (const k of (kosList ?? []) as { id_kos: string; nama: string }[]) kosNames.set(k.id_kos, k.nama);
  }

  const userNames = new Map<string, string>();
  const userIds = [...new Set(bookingRows.map((b) => b.user_id))];
  if (userIds.length > 0) {
    const { data: profiles } = await admin.from("profiles").select("id, full_name").in("id", userIds);
    for (const p of (profiles ?? []) as { id: string; full_name: string }[]) userNames.set(p.id, p.full_name);
  }

  const formatTanggal = (iso: string | null): string => {
    if (!iso) return "-";
    try {
      return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return "-";
    }
  };

  return (
    <div className="flex min-h-screen bg-background">
      <DashboardSidebarUserWrapper />

      <div className="flex flex-1 flex-col">
        <DashboardNavbar title={t("title")} />

        <main className="flex-1 p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-xl font-bold text-text-primary">{t("heading")}</h2>
              <p className="mt-0.5 text-xs text-text-secondary">{t("subtitle")}</p>
            </div>
            {sp.done === "1" && (
              <span className="rounded-lg bg-primary-light px-3 py-1.5 text-xs font-semibold text-primary">
                {t("doneNotice")}
              </span>
            )}
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatTile value={list.length} label={t("statSettled")} />
          </div>

          {list.length === 0 ? (
            <div className="rounded-2xl bg-surface p-8 text-center text-sm text-text-secondary">{t("empty")}</div>
          ) : (
            <div className="space-y-4">
              {list.map((p) => {
                const booking = bookingById.get(p.pemesanan_id);
                const kosId = booking?.kos_id ?? "";
                return (
                  <div key={p.id} className="rounded-2xl bg-surface p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-heading text-base font-bold text-text-primary">{kosNames.get(kosId) ?? "Kos"}</p>
                        <p className="mt-0.5 text-xs text-text-secondary">
                          {userNames.get(booking?.user_id ?? "") ?? "Penyewa"}
                        </p>
                        <p className="mt-1 text-[10px] text-text-secondary">
                          {t("orderId", { id: p.order_id })} · {t("paidAt", { date: formatTanggal(p.paid_at) })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-heading text-lg font-bold text-accent">{formatHarga(p.gross_amount)}</p>
                        <CairkanButton pembayaranId={p.id} />
                      </div>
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
