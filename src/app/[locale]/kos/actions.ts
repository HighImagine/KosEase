"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formLocale, withLocale } from "@/lib/locale";
import type { Ketersediaan, TipeKos } from "@/lib/db/types";
import { aturanListForTipe, isAturanKos, MAKS_PENGHUNI_MAX, MAKS_PENGHUNI_MIN } from "@/lib/aturan";

type ActionResult = { error?: string; success?: string };

// Revalidasi KEDUA locale (path publik maupun dashboard ada di /id dan /en).
function revalidateKosPages(kosId?: string) {
  for (const loc of ["id", "en"]) {
    revalidatePath(`/${loc}/dashboard/pemilik`);
    revalidatePath(`/${loc}/dashboard/pemilik/kos`);
    revalidatePath(`/${loc}/dashboard/pemilik/kamar`);
    revalidatePath(`/${loc}/dashboard/admin`);
    revalidatePath(`/${loc}/dashboard/admin/kos`);
    revalidatePath(`/${loc}`);
    revalidatePath(`/${loc}/cari-kos`);
    if (kosId) {
      revalidatePath(`/${loc}/dashboard/pemilik/kos/${kosId}`);
      revalidatePath(`/${loc}/kos/${kosId}`);
    }
  }
}

const PEMILIK_ROLES = ["pemilik", "pemilik_kos"];

// Pesan ramah bila tabel pengajuan_penarikan belum dimigrasikan di lingkungan ini.
function penarikanErrorMessage(message: string): string {
  if (/pengajuan_penarikan/i.test(message) && /(does not exist|tidak ada)/i.test(message)) {
    return "Fitur penarikan belum aktif. Jalankan migrasi pengajuan_penarikan terlebih dahulu.";
  }
  return message;
}

async function getSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, role: null as string | null };
  let role: string | null = null;
  try {
    const { data } = await supabase.from("profiles").select("role").eq("id", user.id).limit(1);
    role = ((data?.[0] as { role?: unknown } | undefined)?.role as string | undefined)?.toLowerCase() ?? null;
  } catch {}
  return { supabase, user, role };
}

// Pastikan user login dan (pemilik kos ybs ATAU admin). Kembalikan error jika tidak.
async function assertKosAccess(kosId: string) {
  const { supabase, user, role } = await getSession();
  if (!user) return { error: "Harus login terlebih dahulu" as const };
  const { data, error } = await supabase.from("kos").select("id_kos, id_pemilik, tipe").eq("id_kos", kosId).limit(1);
  const row = data?.[0] as { id_kos: string; id_pemilik: string; tipe: TipeKos } | undefined;
  if (error || !row) return { error: "Kos tidak ditemukan" as const };
  if (role !== "admin" && row.id_pemilik !== user.id) return { error: "Tidak berhak mengelola kos ini" as const };
  const kosTipe: TipeKos = row.tipe === "Laki-laki" || row.tipe === "Perempuan" ? row.tipe : "Campur";
  return { supabase, user, role, kosTipe };
}

const kosSchema = z.object({
  nama: z.string().min(2, "Nama minimal 2 karakter"),
  tipe: z.enum(["Campur", "Laki-laki", "Perempuan"], { message: "Tipe tidak valid" }),
  lokasi: z.string().min(2, "Kota wajib diisi"),
  alamat: z.string().min(5, "Alamat minimal 5 karakter"),
  status_publikasi: z.enum(["draft", "tayang"]).default("draft"),
  deskripsi: z.string().max(2000, "Deskripsi maksimal 2000 karakter").optional().or(z.literal("")),
});

// Foto kos di form kelola data kos: 1 sampul + 2 sisi. Urutan insert ke galeri
// menentukan urutan tampilan (galeri[0] = sampul jadi cover kos di detail/pencarian).
const FOTO_KOS_SLOTS = [
  { name: "fotoCover", caption: "Sampul" },
  { name: "fotoSisi1", caption: "Sisi 1" },
  { name: "fotoSisi2", caption: "Sisi 2" },
] as const;

// Unggah foto-foto kos (hanya slot yang dipilih file-nya) ke bucket kos-foto
// dan catat ke galeri. replace = true (mode edit): hapus galeri lama dengan
// caption slot yang sama sebelum insert baru, lalu baru simpan yang diupload.
async function unggahFotoKos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  kosId: string,
  slots: Array<{ name: string; caption: string; file: File | null }>,
  replace = false,
): Promise<ActionResult | null> {
  for (const { name, caption, file } of slots) {
    if (!file || file.size === 0) continue;
    if (file.size > 2 * 1024 * 1024) return { error: "Ukuran foto maksimal 2MB" };
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return { error: "Format foto harus JPG, PNG, atau WebP" };
    }
    let hasExisting = false;
    if (replace) {
      const { data: lama } = await supabase.from("galeri").select("image_url").eq("kos_id", kosId).eq("caption", caption);
      hasExisting = (lama ?? []).length > 0;
      const paths = ((lama ?? []) as { image_url: string }[])
        .map((g) => g.image_url.split("/kos-foto/")[1])
        .filter((p): p is string => !!p);
      if (paths.length > 0) await supabase.storage.from("kos-foto").remove(paths);
    }
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${userId}/${kosId}-${Date.now()}-${name}.${ext}`;
    const { error: upError } = await supabase.storage.from("kos-foto").upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (upError) return { error: upError.message };
    const { data: pub } = supabase.storage.from("kos-foto").getPublicUrl(path);
    if (replace && hasExisting) {
      const { error: updError } = await supabase
        .from("galeri")
        .update({ image_url: pub.publicUrl })
        .eq("kos_id", kosId)
        .eq("caption", caption);
      if (updError) return { error: updError.message };
    } else {
      const { error } = await supabase.from("galeri").insert({
        kos_id: kosId,
        image_url: pub.publicUrl,
        caption,
      });
      if (error) return { error: error.message };
    }
  }
  return null;
}

export async function createKosAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const { supabase, user, role } = await getSession();
  if (!user) return { error: "Harus login terlebih dahulu" };
  if (!PEMILIK_ROLES.includes(role ?? "")) {
    // Admin tidak dapat membuat kos; itu hanya tugas pemilik kos.
    return { error: "Hanya pemilik kos yang dapat menambah kos" };
  }
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const parsed = kosSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase
    .from("kos")
    .insert({
      id_pemilik: user.id,
      nama: parsed.data.nama,
      tipe: parsed.data.tipe,
      lokasi: parsed.data.lokasi,
      alamat: parsed.data.alamat,
      status_publikasi: parsed.data.status_publikasi,
      deskripsi: parsed.data.deskripsi || null,
    })
    .select("id_kos")
    .limit(1);
  if (error) return { error: error.message };
  const idKos = (data?.[0] as { id_kos?: string } | undefined)?.id_kos;
  if (!idKos) {
    const locale = formLocale(formData);
    redirect(withLocale("/dashboard/pemilik/kos", locale));
  }

  // Simpan aturan + kapasitas maksimal (hanya mode tambah kos).
  const aturan = [...new Set(formData.getAll("aturan").map(String).filter(isAturanKos))];
  const rawMaks = String(formData.get("maks_penghuni") ?? "").trim();
  let maksPenghuni: number | null = null;
  if (rawMaks !== "") {
    const n = Number(rawMaks);
    if (Number.isInteger(n) && n >= MAKS_PENGHUNI_MIN && n <= MAKS_PENGHUNI_MAX) {
      maksPenghuni = n;
    }
  }
  if (aturan.length > 0 || maksPenghuni !== null) {
    const { error: aturanError } = await supabase
      .from("kos")
      .update({ aturan, maks_penghuni: maksPenghuni })
      .eq("id_kos", idKos);
    if (aturanError) return { error: aturanError.message };
  }

  // Unggah foto sampul + sisi kos untuk kos baru.
  const fotoSlots = FOTO_KOS_SLOTS.map((s) => ({ name: s.name, caption: s.caption, file: formData.get(s.name) as File | null }));
  const fotoError = await unggahFotoKos(supabase, user.id, idKos, fotoSlots);
  if (fotoError) return fotoError;

  const locale = formLocale(formData);
  revalidateKosPages(idKos);
  // Keluar dari form kos → halaman Kelola Kamar (nol form, hanya CTA card
  // "belum ada kamar" + tombol Tambah kamar sekarang).
  redirect(withLocale(`/dashboard/pemilik/kamar?kos=${idKos}`, locale));
}

export async function updateKosAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const parsed = kosSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  // Admin tidak dapat mengedit kos; itu hanya tugas pemilik kos (moderasi
  // dilakukan lewat alur publish/takedown di /dashboard/admin).
  if (access.role === "admin") return { error: "Admin tidak dapat mengedit kos" };
  const { data: currentKos } = await access.supabase.from("kos").select("status_publikasi").eq("id_kos", kosId).limit(1);
  const currentStatus = (currentKos?.[0] as { status_publikasi?: string } | undefined)?.status_publikasi ?? null;
  // Pemilik non-admin tidak boleh menukar status publikasi tanpa persetujuan admin:
  // tayang -> draft memakai alur penarikan, draft -> tayang memakai alur publikasi.
  if (access.role !== "admin") {
    if (currentStatus === "tayang" && parsed.data.status_publikasi === "draft") {
      return { error: "Menarik kos dari publik memerlukan persetujuan admin" };
    }
    if (currentStatus === "draft" && parsed.data.status_publikasi === "tayang") {
      return { error: "Memublikasikan kos memerlukan persetujuan admin" };
    }
  }
  const { error } = await access.supabase
    .from("kos")
    .update({
      nama: parsed.data.nama,
      tipe: parsed.data.tipe,
      lokasi: parsed.data.lokasi,
      alamat: parsed.data.alamat,
      status_publikasi: parsed.data.status_publikasi,
      deskripsi: parsed.data.deskripsi || null,
    })
    .eq("id_kos", kosId);
  if (error) return { error: error.message };

  // Unggah/ganti foto sampul + sisi kos (slot yang baru dipilih file-nya).
  const fotoSlots = FOTO_KOS_SLOTS.map((s) => ({ name: s.name, caption: s.caption, file: formData.get(s.name) as File | null }));
  const fotoError = await unggahFotoKos(access.supabase, access.user.id, kosId, fotoSlots, true);
  if (fotoError) return fotoError;

  const locale = formLocale(formData);
  revalidateKosPages(kosId);
  redirect(withLocale("/dashboard/pemilik/kos", locale));
}

export async function setPublikasiAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (status !== "draft" && status !== "tayang") return { error: "Status tidak valid" };
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  const { supabase, role } = access;
  const { data: currentKos } = await supabase.from("kos").select("status_publikasi").eq("id_kos", kosId).limit(1);
  const currentStatus = (currentKos?.[0] as { status_publikasi?: string } | undefined)?.status_publikasi ?? null;
  // Pemilik non-admin tidak boleh menukar status publikasi tanpa persetujuan admin:
  // tayang -> draft lewat alur penarikan, draft -> tayang lewat alur publikasi.
  if (role !== "admin") {
    if (currentStatus === "tayang" && status === "draft") {
      return { error: "Menarik kos dari publik memerlukan persetujuan admin" };
    }
    if (currentStatus === "draft" && status === "tayang") {
      return { error: "Memublikasikan kos memerlukan persetujuan admin" };
    }
  }
  const { error } = await access.supabase.from("kos").update({ status_publikasi: status }).eq("id_kos", kosId);
  if (error) return { error: error.message };
  revalidateKosPages(kosId);
  return { success: status === "tayang" ? "Kos ditayangkan" : "Kos dikembalikan ke draft" };
}

// Pemilik mengajukan penarikan kos tayang beserta alasannya. Status kos TIDAK
// langsung berubah; admin yang memproses lewat /dashboard/admin/kos.
export async function ajukanPenarikanAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const alasan = String(formData.get("alasan") ?? "").trim();
  if (alasan.length < 5) return { error: "Alasan penarikan minimal 5 karakter" };
  if (alasan.length > 1000) return { error: "Alasan penarikan maksimal 1000 karakter" };
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  if (access.role === "admin") return { error: "Admin tidak dapat mengajukan penarikan kos" };

  const { data: kosRows, error: kosError } = await access.supabase
    .from("kos")
    .select("status_publikasi")
    .eq("id_kos", kosId)
    .limit(1);
  if (kosError) return { error: kosError.message };
  if ((kosRows?.[0] as { status_publikasi?: string } | undefined)?.status_publikasi !== "tayang") {
    return { error: "Hanya kos yang sedang tayang yang dapat diajukan penarikan" };
  }

  const { data: existing, error: existingError } = await access.supabase
    .from("pengajuan_penarikan")
    .select("id")
    .eq("kos_id", kosId)
    .eq("status", "menunggu")
    .limit(1);
  if (existingError) return { error: penarikanErrorMessage(existingError.message) };
  if ((existing ?? []).length > 0) {
    return { error: "Pengajuan penarikan untuk kos ini masih menunggu persetujuan admin" };
  }

  const { error } = await access.supabase
    .from("pengajuan_penarikan")
    .insert({ kos_id: kosId, id_pemilik: access.user.id, alasan });
  if (error) return { error: penarikanErrorMessage(error.message) };
  revalidateKosPages(kosId);
  return { success: "Pengajuan penarikan dikirim. Menunggu persetujuan admin." };
}

// Admin memproses pengajuan: setujui -> kos jadi draft, tolak -> kos tetap tayang.
export async function prosesPenarikanAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const penarikanId = String(formData.get("penarikanId") ?? "");
  const kosId = String(formData.get("kosId") ?? "");
  const aksi = String(formData.get("aksi") ?? "");
  if (aksi !== "setujui" && aksi !== "tolak") return { error: "Aksi tidak valid" };

  const { supabase, user, role } = await getSession();
  if (!user) return { error: "Harus login terlebih dahulu" };
  if (role !== "admin") return { error: "Hanya admin yang dapat memproses pengajuan penarikan" };

  const { data, error: readError } = await supabase
    .from("pengajuan_penarikan")
    .select("id, kos_id, status")
    .eq("id", penarikanId)
    .limit(1);
  if (readError) return { error: readError.message };
  const row = data?.[0] as { id: string; kos_id: string; status: string } | undefined;
  if (!row || row.status !== "menunggu") return { error: "Pengajuan tidak ditemukan atau sudah diproses" };
  const targetKosId = row.kos_id || kosId;

  if (aksi === "setujui") {
    const { error } = await supabase
      .from("kos")
      .update({ status_publikasi: "draft" })
      .eq("id_kos", targetKosId);
    if (error) return { error: error.message };
  }

  const { error } = await supabase
    .from("pengajuan_penarikan")
    .update({
      status: aksi === "setujui" ? "disetujui" : "ditolak",
      diproses_oleh: user.id,
      diproses_at: new Date().toISOString(),
    })
    .eq("id", penarikanId)
    .eq("status", "menunggu");
  if (error) return { error: error.message };

  revalidateKosPages(targetKosId);
  return {
    success: aksi === "setujui" ? "Penarikan disetujui. Kos kini berstatus draft." : "Pengajuan penarikan ditolak.",
  };
}

// Pemilik mengajukan publikasi kos draft. Status kos TIDAK langsung berubah;
// admin yang memproses lewat /dashboard/admin/kos (alur publikasi).
export async function ajukanPublikasiAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  if (access.role === "admin") return { error: "Admin tidak dapat mengajukan publikasi kos" };

  const { data: kosRows, error: kosError } = await access.supabase
    .from("kos")
    .select("status_publikasi")
    .eq("id_kos", kosId)
    .limit(1);
  if (kosError) return { error: kosError.message };
  if ((kosRows?.[0] as { status_publikasi?: string } | undefined)?.status_publikasi !== "draft") {
    return { error: "Hanya kos yang masih draft yang dapat diajukan publikasi" };
  }

  const { data: existing, error: existingError } = await access.supabase
    .from("pengajuan_publikasi")
    .select("id")
    .eq("kos_id", kosId)
    .eq("status", "menunggu")
    .limit(1);
  if (existingError) return { error: existingError.message };
  if ((existing ?? []).length > 0) {
    return { error: "Pengajuan publikasi untuk kos ini masih menunggu persetujuan admin" };
  }

  const { error } = await access.supabase
    .from("pengajuan_publikasi")
    .insert({ kos_id: kosId, id_pemilik: access.user.id, alasan: "" });
  if (error) return { error: error.message };
  revalidateKosPages(kosId);
  return { success: "Pengajuan publikasi dikirim. Menunggu persetujuan admin." };
}

// Admin memproses pengajuan publikasi: setujui -> kos jadi tayang, tolak -> kos tetap draft.
export async function prosesPublikasiAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const publikasiId = String(formData.get("publikasiId") ?? "");
  const kosId = String(formData.get("kosId") ?? "");
  const aksi = String(formData.get("aksi") ?? "");
  if (aksi !== "setujui" && aksi !== "tolak") return { error: "Aksi tidak valid" };

  const { supabase, user, role } = await getSession();
  if (!user) return { error: "Harus login terlebih dahulu" };
  if (role !== "admin") return { error: "Hanya admin yang dapat memproses pengajuan publikasi" };

  const { data, error: readError } = await supabase
    .from("pengajuan_publikasi")
    .select("id, kos_id, status")
    .eq("id", publikasiId)
    .limit(1);
  if (readError) return { error: readError.message };
  const row = data?.[0] as { id: string; kos_id: string; status: string } | undefined;
  if (!row || row.status !== "menunggu") return { error: "Pengajuan tidak ditemukan atau sudah diproses" };
  const targetKosId = row.kos_id || kosId;

  if (aksi === "setujui") {
    const { error } = await supabase
      .from("kos")
      .update({ status_publikasi: "tayang" })
      .eq("id_kos", targetKosId);
    if (error) return { error: error.message };
  }

  const { error } = await supabase
    .from("pengajuan_publikasi")
    .update({
      status: aksi === "setujui" ? "disetujui" : "ditolak",
      diproses_oleh: user.id,
      diproses_at: new Date().toISOString(),
    })
    .eq("id", publikasiId)
    .eq("status", "menunggu");
  if (error) return { error: error.message };

  revalidateKosPages(targetKosId);
  return {
    success: aksi === "setujui" ? "Publikasi disetujui. Kos kini berstatus tayang." : "Pengajuan publikasi ditolak.",
  };
}

// Hapus manual berurutan (tanpa cascade FK): file bucket -> ulasan/perpanjangan
// -> waitlist -> pemesanan -> galeri -> kamar -> relasi fasilitas -> penarikan
// -> kos. Baris anak dibersihkan lewat service role setelah kepemilikan dicek
// agar tidak ada orphan dan tidak bergantung pada policy DELETE per tabel.
export async function deleteKosAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  const { supabase } = access;
  const admin = createAdminClient();

  // Cegah kos dihapus saat masih ada reservasi aktif (menunggu/dikonfirmasi).
  const { data: bookingRows, error: bookingError } = await admin
    .from("pemesanan")
    .select("id, status")
    .eq("kos_id", kosId);
  if (bookingError) return { error: bookingError.message };
  const bookings = (bookingRows ?? []) as { id: string; status: string }[];
  if (bookings.some((b) => b.status === "menunggu" || b.status === "dikonfirmasi")) {
    return { error: "Kos masih punya reservasi aktif. Selesaikan atau batalkan reservasi terlebih dahulu." };
  }
  const bookingIds = bookings.map((b) => b.id);

  if (bookingIds.length > 0) {
    const { error: extError } = await admin.from("pengajuan_perpanjangan").delete().in("pemesanan_id", bookingIds);
    if (extError) return { error: extError.message };
    const { error: reviewError } = await admin.from("ulasan").delete().in("pemesanan_id", bookingIds);
    if (reviewError) return { error: reviewError.message };
  }

  const { error: waitlistError } = await admin.from("waitlist").delete().eq("kos_id", kosId);
  if (waitlistError) return { error: waitlistError.message };
  const { error: bookingDeleteError } = await admin.from("pemesanan").delete().eq("kos_id", kosId);
  if (bookingDeleteError) return { error: bookingDeleteError.message };

  const { data: galeriRows } = await supabase.from("galeri").select("id, image_url").eq("kos_id", kosId);
  const paths = ((galeriRows ?? []) as { id: string; image_url: string }[])
    .map((g) => g.image_url.split("/kos-foto/")[1])
    .filter((p): p is string => !!p);
  if (paths.length > 0) {
    await supabase.storage.from("kos-foto").remove(paths);
  }
  await admin.from("galeri").delete().eq("kos_id", kosId);
  await admin.from("kamar").delete().eq("kos_id", kosId);
  await admin.from("detail_kos").delete().eq("kos_id", kosId);
  await admin.from("pengajuan_penarikan").delete().eq("kos_id", kosId);
  const { error } = await supabase.from("kos").delete().eq("id_kos", kosId);
  if (error) return { error: error.message };

  const isAdminUser = access.role === "admin";
  const locale = formLocale(formData);
  revalidateKosPages();
  redirect(withLocale(isAdminUser ? "/dashboard/admin/kos" : "/dashboard/pemilik/kos", locale));
}

const kamarSchema = z.object({
  nama: z.string().min(2, "Nama kamar minimal 2 karakter"),
  ukuran: z.string().max(50).optional().or(z.literal("")),
  harga: z.coerce.number().int("Harga harus bilangan bulat").min(0, "Harga tidak valid"),
  stok: z.coerce.number().int("Stok harus bilangan bulat").min(0, "Stok tidak valid"),
  deskripsi: z.string().max(1000, "Deskripsi maksimal 1000 karakter").optional().or(z.literal("")),
});

export async function upsertKamarAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const kamarId = String(formData.get("kamarId") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const parsed = kamarSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const ketersediaan: Ketersediaan = parsed.data.stok > 0 ? "Tersedia" : "Penuh";
  const payload = {
    kos_id: kosId,
    nama: parsed.data.nama,
    ukuran: parsed.data.ukuran || null,
    harga: parsed.data.harga,
    stok: parsed.data.stok,
    ketersediaan,
    deskripsi: parsed.data.deskripsi || null,
  };
  const { error } = kamarId
    ? await access.supabase.from("kamar").update(payload).eq("id", kamarId).eq("kos_id", kosId)
    : await access.supabase.from("kamar").insert(payload);
  if (error) return { error: error.message };

  // Simpan fasilitas kos (level kos, diatur dari form kamar).
  const fasilitasIds = formData.getAll("fasilitasId").map(String).filter(Boolean);
  await access.supabase.from("detail_kos").delete().eq("kos_id", kosId);
  if (fasilitasIds.length > 0) {
    const { error: fasilitasError } = await access.supabase
      .from("detail_kos")
      .insert(fasilitasIds.map((fid) => ({ kos_id: kosId, fasilitas_id: fid })));
    if (fasilitasError) return { error: fasilitasError.message };
  }

  revalidateKosPages(kosId);
  return { success: kamarId ? "Kamar diperbarui" : "Kamar ditambahkan" };
}

export async function deleteKamarAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const kamarId = String(formData.get("kamarId") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };

  // Tanpa FK constraint: cegah kamar dihapus saat masih ada reservasi aktif,
  // supaya baris pemesanan tidak kehilangan referensi kamar.
  const { data: active } = await access.supabase
    .from("pemesanan")
    .select("id")
    .eq("kamar_id", kamarId)
    .in("status", ["menunggu", "dikonfirmasi"])
    .limit(1);
  if ((active ?? []).length > 0) {
    return { error: "Kamar masih punya reservasi aktif. Selesaikan atau batalkan reservasi terlebih dahulu." };
  }

  const { error } = await access.supabase.from("kamar").delete().eq("id", kamarId).eq("kos_id", kosId);
  if (error) return { error: error.message };
  revalidateKosPages(kosId);
  return { success: "Kamar dihapus" };
}

// Ubah stok cepat (+1 / -1) dari daftar kamar. Ketersediaan selalu
// diturunkan dari stok aktual: stok > 0 ? Tersedia : Penuh.
export async function adjustKamarStokAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const kamarId = String(formData.get("kamarId") ?? "");
  const delta = Number(formData.get("delta"));
  if (!Number.isInteger(delta) || Math.abs(delta) !== 1) return { error: "Perubahan stok tidak valid" };

  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };

  const { data } = await access.supabase
    .from("kamar")
    .select("stok")
    .eq("id", kamarId)
    .eq("kos_id", kosId)
    .limit(1);
  const row = data?.[0] as { stok: number | null } | undefined;
  if (!row) return { error: "Kamar tidak ditemukan" };

  const stok = Math.max(0, (row.stok ?? 0) + delta);
  const ketersediaan: Ketersediaan = stok > 0 ? "Tersedia" : "Penuh";
  const { error } = await access.supabase
    .from("kamar")
    .update({ stok, ketersediaan })
    .eq("id", kamarId)
    .eq("kos_id", kosId);
  if (error) return { error: error.message };

  revalidateKosPages(kosId);
  return { success: "Stok diperbarui" };
}

// Ganti seluruh set fasilitas kos dengan daftar id terpilih.
export async function setKosFasilitasAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  const ids = formData.getAll("fasilitasId").map(String).filter(Boolean);
  const { error: delError } = await access.supabase.from("detail_kos").delete().eq("kos_id", kosId);
  if (delError) return { error: delError.message };
  if (ids.length > 0) {
    const { error } = await access.supabase
      .from("detail_kos")
      .insert(ids.map((fid) => ({ kos_id: kosId, fasilitas_id: fid })));
    if (error) return { error: error.message };
  }
  revalidateKosPages(kosId);
  return { success: "Fasilitas diperbarui" };
}

// Ganti seluruh aturan kos (checkbox) + kapasitas maksimal penghuni per kamar.
// Aturan merokok/hewan saling eksklusif; validasi juga dilakukan di UI.
export async function setKosAturanAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };

  // Aturan yang tidak berlaku untuk tipe kos ini (mis. "pasutri" pada kos
  // Laki-laki/Perempuan) diabaikan, bukan disimpan.
  const allowed = new Set(aturanListForTipe(access.kosTipe).map((item) => item.key));
  const aturan = [...new Set(formData.getAll("aturan").map(String).filter(isAturanKos))].filter((key) =>
    allowed.has(key),
  );
  if (aturan.includes("merokok") && aturan.includes("dilarang_merokok")) {
    return { error: "Pilih salah satu: boleh merokok atau dilarang merokok." };
  }
  if (aturan.includes("boleh_hewan") && aturan.includes("dilarang_hewan")) {
    return { error: "Pilih salah satu: boleh membawa hewan atau dilarang membawa hewan." };
  }

  const rawMaks = String(formData.get("maks_penghuni") ?? "").trim();
  let maksPenghuni: number | null = null;
  if (rawMaks !== "") {
    const n = Number(rawMaks);
    if (!Number.isInteger(n) || n < MAKS_PENGHUNI_MIN || n > MAKS_PENGHUNI_MAX) {
      return { error: `Maksimal penghuni harus ${MAKS_PENGHUNI_MIN}–${MAKS_PENGHUNI_MAX} orang.` };
    }
    maksPenghuni = n;
  }

  const { error } = await access.supabase
    .from("kos")
    .update({ aturan, maks_penghuni: maksPenghuni })
    .eq("id_kos", kosId);
  if (error) return { error: error.message };

  revalidateKosPages(kosId);
  return { success: "Aturan kos diperbarui" };
}

export async function uploadGaleriAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const kosId = String(formData.get("kosId") ?? "");
  const caption = String(formData.get("caption") ?? "");
  const access = await assertKosAccess(kosId);
  if ("error" in access) return { error: access.error };
  const file = formData.get("foto") as File | null;
  if (!file || file.size === 0) return { error: "Pilih file foto terlebih dahulu" };
  if (file.size > 2 * 1024 * 1024) return { error: "Ukuran foto maksimal 2MB" };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { error: "Format foto harus JPG, PNG, atau WebP" };
  }
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `${access.user.id}/${kosId}-${Date.now()}.${ext}`;
  const { error: uploadError } = await access.supabase.storage.from("kos-foto").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) return { error: uploadError.message };
  const {
    data: { publicUrl },
  } = access.supabase.storage.from("kos-foto").getPublicUrl(path);
  const { error } = await access.supabase
    .from("galeri")
    .insert({ kos_id: kosId, image_url: publicUrl, caption: caption || null });
  if (error) return { error: error.message };
  revalidateKosPages(kosId);
  return { success: "Foto ditambahkan" };
}

export async function deleteGaleriAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const galeriId = String(formData.get("galeriId") ?? "");
  const { supabase, user } = await getSession();
  if (!user) return { error: "Harus login terlebih dahulu" };
  const { data } = await supabase.from("galeri").select("id, kos_id, image_url").eq("id", galeriId).limit(1);
  const row = data?.[0] as { id: string; kos_id: string; image_url: string } | undefined;
  if (!row) return { error: "Foto tidak ditemukan" };
  const access = await assertKosAccess(row.kos_id);
  if ("error" in access) return { error: access.error };
  const path = row.image_url.split("/kos-foto/")[1];
  if (path) await supabase.storage.from("kos-foto").remove([path]);
  const { error } = await supabase.from("galeri").delete().eq("id", galeriId);
  if (error) return { error: error.message };
  revalidateKosPages(row.kos_id);
  return { success: "Foto dihapus" };
}
