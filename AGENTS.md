<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# KosEase

Next 16.3.3 (Turbopack) + React 19.2.8 + TypeScript + Tailwind CSS 4. Single package, no monorepo.

## Commands

- `npm run dev` — dev server (http://localhost:3000)
- `npm run build` — production build (`next build`)
- `npm start` — serve production build
- `npm run lint` — ESLint only (flat config, `eslint-config-next` core-web-vitals + typescript). **No typecheck command configured.**

No test runner, no CI workflows, no pre-commit hooks configured.

## Project Structure

- `src/app/` — App Router routes (`page.tsx`, `layout.tsx`, `kos/[id]/page.tsx`, `kos/layout.tsx`, `cari-kos/`, `dashboard/`, `login/`, `register/`)
- `src/app/kos/layout.tsx` — wraps all `/kos/*` pages with `NavbarWrapper` (server component)
- `src/app/pemesanan/page.tsx` — booking page (server, reads `searchParams.kosId`)
- `src/app/pemesanan/PemesananForm.tsx` — booking form (client, holds all form state)
- `src/app/(auth)/actions.ts` — server actions: `registerAction`, `loginAction`, `logoutAction`, `forgotPasswordAction`, `resetPasswordAction`, `updateProfileAction`
- `src/app/kos/actions.ts` — CRUD kos/kamar/galeri/fasilitas: `createKosAction`, `updateKosAction`, `setPublikasiAction`, `ajukanPenarikanAction` (pemilik minta tarik kos + alasan), `prosesPenarikanAction` (admin setujui/tolak), `deleteKosAction` (tolak bila ada reservasi aktif, lalu hapus berantai via service role), `upsertKamarAction`, `deleteKamarAction`, `setKosFasilitasAction`, `uploadGaleriAction`, `deleteGaleriAction`
- `src/app/dashboard/profil/page.tsx` — profile page (server, fetches user + profiles)
- `src/app/dashboard/pemilik/kos/` — kelola kos pemilik: `page.tsx` (daftar), `tambah/page.tsx`, `[id]/page.tsx` (edit data kos only + publish/withdraw/delete), `KosForm.tsx` (data kos + aturan + galeri saat tambah), `KosListActions.tsx`. Form kos HANYA berisi data kos (bukan kamar)
- `src/app/dashboard/pemilik/kamar/` — SATU-SATUNYA tempat CRUD kamar: `page.tsx` (daftar grouped per kos), `KamarFormModal` (tambah/edit kamar + fasilitas kos), `KamarFilter`, `KamarBoard`, `StokStepper`, `DeleteKamarDialog`. `KamarManager` inline di `[id]` kos DIHAPUS.
- `src/app/dashboard/admin/kos/page.tsx` — moderasi semua kos (takedown = set `draft`)
- `src/lib/db/` — `types.ts` (tipe baris DB 1:1 dengan kolom SQL), `queries.ts` (baca publik/owner/admin), `compat.ts` (fallback `kosList` saat tabel kosong — hapus setelah data produksi terisi)
- `src/lib/format.ts` — `formatHarga` (jangan import dari `@/data/kos` di kode baru)
- `src/lib/assets.ts` — file konstanta path aset (saat ini TIDAK dipakai; path `/img/...` ditulis mentah di tiap komponen — hasil revert eksperimen, lihat riwayat). Kalau diaktifkan lagi: ganti file gambar → nama berversi + ubah 1 konstanta
- `src/proxy.ts` — TUNGGAL untuk next-intl + auth guard; matcher luas next-intl (`/((?!api|trpc|_next|_vercel|.*\..*).*)`). Guard kupas prefix `/id|/en` dulu (`stripLocale`), redirect SELALU bawa prefix. Cookie sesi ditempel ke respons intl (`applyCookies`)
- `src/i18n/` — `routing.ts` (`locales: [id,en]`, `localePrefix: "always"`, default `id`, `localeDetection: false` — root `/` SELALU ke `/id`, tidak ikut bahasa browser; English hanya lewat switcher/URL `/en`), `navigation.ts` (WAJIB untuk semua Link/redirect/router client), `request.ts`
- `messages/{id,en}.json` — katalog string (~35 namespace); EN diterjemahkan AI, perlu koreksi manusia
- Switcher bahasa ada di 2 titik: seksi "Bahasa" di dropdown avatar (`Navbar.tsx`, `router.replace` halaman sama — tanpa entri history) dan pil `LanguageSwitcher` di Footer (dihapus dari navbar agar tak duplikat). `SidebarLanguageSwitcher` sudah dihapus; posisi bawah ketiga sidebar dashboard sekarang berisi link Website menuju `/`.
- `src/lib/locale.ts` — `withLocale(path, locale)` + `formLocale(fd)` untuk redirect di server actions (redirect next-intl tidak dijamin di actions → pakai `next/navigation` + path berprefix)
- Semua route di `src/app/[locale]/...`; root `app/layout.tsx` hanya passthrough (html/lang di `[locale]/layout.tsx` + `NextIntlClientProvider` + `setRequestLocale` + `generateStaticParams`)
- `src/components/` — shared UI: `Navbar`, `NavbarWrapper`, `Footer`, `ProfileForm`, `DashboardNavbar`, `DashboardSidebarUser`, `DashboardSidebarUserWrapper`, `LogoutButton`, `StatTile` (angka ringkas dashboard), `StatusPemesananPill` (+ `statusPemesananKey` untuk label status pesanan)
- `src/data/kos.ts` — static data source: `kosList` (6 kos), `TipeKamar` has field `deskripsi: string`
- `src/lib/supabase/` — `client.ts` (client-side), `server.ts` (server-side)
- `public/img/` — static assets; `avatar-default.png` is the default avatar fallback
- Path alias: `@/*` → `src/*` (`tsconfig.json:22`)

## Conventions

- Styling: Tailwind CSS 4 via `@tailwindcss/postcss` + `@import "tailwindcss"` in `src/app/globals.css`. Theme tokens defined as CSS variables in `globals.css` (`--primary`, `--accent`, etc.) and exposed via `@theme inline`.
- Fonts: `next/font/google` — Geist + Rubik (`src/app/layout.tsx:5`), exposed as CSS variables.
- ESLint ignores: `.next/**`, `out/**`, `build/**`, `next-env.d.ts` (see `eslint.config.mjs`).
- Language: UI/content is Indonesian (`lang="id"` in layout, kos domain terminology).
- `CLAUDE.md` just contains `@AGENTS.md` — AGENTS.md is the single instruction source.

## Supabase

- Project URL: `https://tbgvoahqynwsiqfrqkem.supabase.co`
- Auth: `@supabase/ssr` + `zod` validation
- Storage bucket: `avatars` (user avatar uploads)
- `next.config.ts` has `images.remotePatterns` for `tbgvoahqynwsiqfrqkem.supabase.co/storage/v1/avatars/**` — **required for `<Image>` to render uploaded avatars**
- `.env.local` contains `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. There is a TODO comment about rotating the anon key. `SUPABASE_SERVICE_ROLE_KEY` is server-side only.

## Auth & Roles

- DB roles: `penyewa`, `pemilik`, `pemilik_kos` (keduanya pemilik), `admin`. Redirect login di `actions.ts:66-71`: pemilik → `/dashboard`, lainnya → `/`
- `NavbarWrapper` (server component) fetches user from `auth.getUser()` + `profiles` table — **2 sequential Supabase queries per page**
- Route guard: `src/proxy.ts` (bukan `middleware.ts` — tidak ada file itu). Belum login + akses `/dashboard/*` → redirect `/login?next=...`; `/dashboard/admin/*` wajib role `admin`; **`/dashboard/pemilik/*` wajib role `pemilik`/`pemilik_kos` — admin tetap diizinkan (inspeksi), penyewa dipantulkan ke `/dashboard`**. Role dibaca sekali per request lewat `getRole()` memo. Halaman `/admin` (login admin) itu PUBLIK — jangan ikut dijaga (pernah bug ayam-telur)
- Sidebar: `DashboardSidebarUserWrapper` otomatis pakai sidebar sesuai role — `AdminSidebar` bila admin (menu: Beranda, Kembali ke Website, Kelola Pengguna, Verifikasi Pemilik Kos, Moderasi Publikasi Kos + Keluar merah). Model moderasi: pemilik langsung tayang, admin takedown reaktif via `draft` (bukan approval), `PemilikSidebar` bila pemilik (menu: Beranda, Reservasi Masuk + badge jumlah `menunggu`, Kelola Kos, Kelola Kamar + profil-link + Keluar merah), selain itu `DashboardSidebarUser`. Desain acuan: `public/img/sidebar-ds-admin.png`
- `/dashboard/pemilik/kamar` = SATU-SATUNYA tempat CRUD kamar (lintas kos): search + filter (URL params `q`/`kos`/`status`), statistik ringkas, daftar dikelompokkan per kos, modal tambah/edit, stok cepat +/-, konfirmasi hapus. Komponen: `KamarFilter`, `KamarBoard`, `KamarFormModal`, `StokStepper`, `DeleteKamarDialog`. Query `getMyKamarBoard()` (2 query: kos + kamar); CRUD tetap pakai action di `kos/actions.ts` (+ `adjustKamarStokAction`). Komponen `KamarManager` inline di `[id]` kos DIHAPUS (duplikat CRUD kamar).
- Alur pemilik (kos & kamar terpisah): `kos/tambah` → isi data kos + aturan + galeri → simpan → redirect ke halaman Kelola Kamar (`/dashboard/pemilik/kamar?kos=<id>`) yang nol form, hanya CTA card "Kos ini belum ada kamar" + tombol "Tambah kamar sekarang" → buka `KamarFormModal` (detail kamar + fasilitas kos). Halaman `[id]` kos tidak lagi punya form kamar.
- Login admin mendarat di `/dashboard/admin` (Beranda admin: snapshot + 3 preview padat); `/dashboard/admin/pengguna` masih placeholder
- Beranda pemilik = `OwnerHome` (`src/app/[locale]/dashboard/OwnerHome.tsx`), action-first: greeting + Reservasi Masuk (read-only, aksi tetap di halaman reservasi) + Perlu Tindakan + Kos Saya dengan meter stok. `/dashboard/pemilik` hanya `redirect` ke `/dashboard`. Data dari `getPemilikDashboardData()` (3 gelombang query); badge sidebar dari `getPendingReservasiCount()`

## Database (Supabase, schema `public`)

- **12 tabel**, **tanpa FK constraint** (kesepakatan), semuanya RLS aktif (diverifikasi langsung dari DB):
  - Inti kos: `kos` (`id_kos` uuid PK, `id_pemilik` uuid → `profiles.id`, `nama`/`tipe`/`lokasi`/`alamat` text default `''`, `deskripsi` text, `harga` bigint, `status_publikasi` text default `draft`, `rating` numeric, `ulasan` bigint, `aturan` text[], `maks_penghuni` integer 1–20, `created_at` timestamptz); `kamar` (`id, kos_id, nama, deskripsi, stok` bigint, `ketersediaan` text default `Tersedia`, `harga` bigint, `ukuran`, `created_at`); `galeri` (`id, kos_id, image_url, caption, created_at`); `fasilitas` (master: `id, nama` NOT NULL unik, `created_at`); `detail_kos` (relasi: `id, kos_id, fasilitas_id, created_at`, unik `(kos_id, fasilitas_id)` — fasilitas level kos); `profiles` (`id` uuid PK default `auth.uid()`, `full_name`, `role` default `penyewa`, `phone`, `avatar_url`, `status_verifikasi`, `dokumen_url`, `info_pengajuan` jsonb, `diverifikasi_oleh`, `diverifikasi_at`, `created_at`; baris dibuat trigger `handle_new_user`)
  - Pengajuan/verifikasi: **tidak ada tabel `pengajuan_pemilik`** — pengajuan pemilik disimpan di `profiles` (`status_verifikasi`: `menunggu_verifikasi`/`disetujui`/`ditolak`, `info_pengajuan` jsonb berisi nama/no_hp/alamat/alasan/info_kos/diajukan_at/alasan_tolak, `dokumen_url` = storage path bucket privat); `pengajuan_penarikan` (`id, kos_id, id_pemilik, alasan, status, diproses_oleh, diproses_at, created_at`; status: `menunggu`/`disetujui`/`ditolak` — alur tarik kos v2, migrasi `supabase/migrations/20261124_pengajuan_penarikan.sql`)
  - Booking/waitlist/notifikasi/ulasan: `pemesanan` (lihat poin booking di bawah); `pengajuan_perpanjangan` (`id, pemesanan_id, user_id, tambahan_bulan` integer 1–24, `status` default `menunggu`, `diproses_oleh`, `diproses_at`, `alasan_tolak`, `created_at`); `waitlist` (`id, user_id, kos_id, kamar_id, nama, no_wa, tanggal_mulai` date, `durasi` integer default 3, `catatan, status` default `menunggu`, `slot_mulai` date, `ditawarkan_at`, `berlaku_sampai`, `pemesanan_id`, `created_at`; status: `menunggu`/`ditawarkan`/`diklaim`/`selesai`/`dibatalkan`/`kedaluwarsa`); `notifikasi` (`id, user_id, jenis, judul, isi, href, dibaca_at, created_at`); `ulasan` (`id, pemesanan_id` unik, `user_id, kos_id, rating` 1–5, `komentar, created_at`; trigger `sync_kos_rating_from_ulasan` mengisi `kos.rating`/`kos.ulasan` — **UI ulasan belum ada**)
  - RPC (`public`, semua `SECURITY DEFINER`, tanpa view): `handle_new_user()`, `is_admin()`, `submit_pengajuan_pemilik(...)`, `admin_review_pengajuan_pemilik(p_user_id, p_action, p_alasan_tolak)`, `admin_update_user_role(p_user_id, p_role)`, `get_kos_owner(p_id)` (nama + avatar untuk kartu publik), `konfirmasi_pemesanan(p_id uuid)`, `sync_kos_rating_from_ulasan()`
- Selalu tulis skema lengkap dengan tipe data saat diskusi DB dengan user
- RLS: publik baca hanya `status_publikasi='tayang'` (plus anaknya via `EXISTS` ke `kos`); tulis hanya `id_pemilik = auth.uid()` atau `is_admin()`; `fasilitas` tulis-admin-saja; `profiles` hanya baris sendiri + admin (`profiles_select_own`/`profiles_admin_all`) — kartu pemilik publik lewat RPC `get_kos_owner`, bukan SELECT langsung. GRANT diselaraskan: `konfirmasi_pemesanan` EXECUTE untuk `authenticated` + `service_role` (auto-confirm via klien admin); `authenticated` boleh UPDATE `profiles` (dikunci trigger `trg_protect_profile_privileged` untuk `role`/`status_verifikasi`/`diverifikasi_*`/`dokumen_url`/`info_pengajuan`), DELETE `pengajuan_penarikan` (policy admin), dan CRUD `ulasan`. Trigger `trg_enforce_pemesanan_insert` memaksa status `menunggu` + `total_harga = kamar.harga × durasi`; `trg_enforce_pemesanan_update` menolak `dikonfirmasi` langsung (wajib RPC `konfirmasi_pemesanan`). Bucket: `avatars` + `kos-foto` (public read), `dokumen-pengajuan` (**private** — KTP; baca via signed URL 1 jam, hanya owner + admin). `profiles.dokumen_url` menyimpan storage *path*, bukan URL
- Konsekuensi tanpa cascade: `deleteKosAction` menolak hapus bila ada `pemesanan` berstatus `menunggu`/`dikonfirmasi`, lalu menghapus berantai via service role: `ulasan` + `pengajuan_perpanjangan` (per pemesanan) → `waitlist` → `pemesanan` → file bucket → `galeri` → `kamar` → `detail_kos` → `pengajuan_penarikan` → `kos`. `notifikasi` sengaja dibiarkan (milik user, href ke halaman reservasi)
- `kos.harga` = min harga kamar, dihitung ulang (`recalcHargaMin`) setiap kamar berubah; `kamar.ketersediaan` ditulis kode (`stok > 0 ? Tersedia : Penuh`)
- Aturan kos: `kos.aturan` (`text[]`, key checkbox) + `kos.maks_penghuni` (`integer` 1–20, per kamar). Katalog key/label/icon di `src/lib/aturan.ts`; form `AturanManager` di halaman kelola kos, action `setKosAturanAction`; tampil sebagai chip ber-icon di detail kos. Migrasi `supabase/migrations/20261128_kos_aturan.sql`
- Halaman baca (home, cari-kos, `kos/[id]`, pemesanan) query DB dulu, fallback ke `kosList` bila kosong (`compat.ts`); `kosId` kini uuid string (fallback numerik lama masih didukung)
- Alur tarik kos (withdraw v2): pemilik kos tayang klik "Ajukan Penarikan" → isi alasan → baris `pengajuan_penarikan` status `menunggu`; admin melihat notif di Beranda admin → klik ke `/dashboard/admin/kos?status=penarikan` → baca alasan → "Setujui & Tarik" (kos jadi `draft`) atau "Tolak". Pemilik non-admin tetap diblokir langsung `tayang→draft` di server action. Form edit kos tidak lagi mengubah status (hidden input); status hanya lewat tombol publikasi/penarikan
- Perpanjangan: alur owner approve/reject, admin tidak terlibat. Renter ajukan via `/dashboard/reservasi` → `PerpanjanganForm` (H-30 sampai akhir sewa). Owner lihat daftar di `/dashboard/pemilik/reservasi` → `ExtensionDecision` (approve / tolak / "Setujui & batalkan klaim waitlist"). Ketika disetujui: durasi booking naik + `total_harga` ditambah `kamar.harga × tambahan_bulan`, notifikasi ke penyewa, `lastEnd` baru → waitlist notifier recompute (daily). `addMonths` UTC/day-clamp bug fixed. Konflik waitlist: `setujui` tetap diizinkan (notif available), `perpanjangan` = approve + batalkan klaim waitlist.
- Backend booking ADA: tabel `pemesanan` (`id, user_id, kos_id, kamar_id, nama_pemesan, no_wa, tanggal_mulai` date, `durasi` integer 1–24, `total_harga` bigint, `catatan, status` default `menunggu`, `waitlist_id` uuid nullable, `alasan_key`/`alasan_custom`/`ditolak_at` (alasan penolakan), `created_at`; status: menunggu/dikonfirmasi/ditolak/dibatalkan; tanpa FK). **Tipe uang seragam**: `kos.harga`/`kamar.harga`/`pemesanan.total_harga` = `bigint` (migrasi `20261130_erd_hardening.sql`). RLS: insert/select own, cancel own hanya `menunggu→dibatalkan` (policy, bukan cuma UI), owner kelola via `EXISTS` ke `kos`, admin semua
- Alasan penolakan reservasi disimpan sebagai **key** (`penuh|tanggal|data|renovasi|lainnya`) + `alasan_custom` hanya untuk `lainnya`, bukan kalimat terjemahan — supaya dirender dalam bahasa penerima. Katalog key/label ada di `src/lib/alasan-penolakan.ts` + namespace `AlasanPenolakan` (`messages/{id,en}.json`); label tampil di `/dashboard/reservasi` (penyewa) dan riwayat Reservasi Masuk (pemilik). Notifikasi penolakan hanya menunjuk ke halaman reservasi (tidak memuat kalimat alasan)
- Submit (`pemesanan/actions.ts: createPemesananAction`) hitung ulang total di server + tolak kamar penuh/kos tak tayang; form kirim `kamar_id` (bukan nama). `/dashboard/reservasi` baca data + batalkan; `/dashboard/pemilik/reservasi` = Reservasi Masuk (konfirmasi/tolak) + preview di Beranda pemilik (`OwnerHome` di `/dashboard`). Status/riwayat masih shell. Blok reservasi di `/dashboard` hanya penyewa
- Waitlist notifier: edge function `supabase/functions/waitlist-notifier/index.ts` → mark slot `kedaluwarsa` kalau `berlaku_sampai` lewat, hitung `lastEnd` dari booking `dikonfirmasi`, `notifyOn = lastEnd - 3 hari`, kirim notifikasi ke FIFO waitlist yang `menunggu` saat `today >= notifyOn`. Trigger via `triggerWaitlistNotificationsAction` (admin-only, di `src/app/(auth)/actions.ts`) + auto-recompute pas booking dikonfirmasi (`setPemesananStatusAction` → `konfirmasi_pemesanan` RPC → trigger). Scheduler: schedule `waitlist-notifier` berjalan harian di Supabase Dashboard (Settings → Edge Functions → waitlist-notifier → schedule).

## Avatar Handling

- Default fallback: `/img/avatar-default.png` (exists in `public/img/`)
- `NavbarWrapper.tsx` fetches `avatar_url` from `profiles` table; passes `avatarUrl` to `Navbar`, `DashboardNavbar`, `DashboardSidebarUser`
- All navbar/dashboard components render `<Image src={avatarUrl ?? "/img/avatar-default.png"}>` — no `IconUser` fallback in avatar display positions

## Booking Flow

- `pemesanan/page.tsx` (server) reads `searchParams.kosId`, finds kos from `kosList`, passes `kos` prop to `PemesananForm`
- `PemesananForm.tsx` (client, `"use client"`) holds all state: `selectedKamar`, `durasi`, `nama`, `wa`, `tanggal`, `catatan`
- Dropdown shows kamar names only; `harga` and `stok` shown in ringkasan card on the right

## Pembayaran Flow (Midtrans — QRIS + Bank Transfer)
- Migrasi `supabase/migrations/20261201_pembayaran.sql` + tabel/RPC `public.pembayaran` (status: `menunggu|dibayar|kedaluwarsa|gagal`; payout: `ditahan|dicairkan`)
- `src/lib/payment/` — `gateway.ts` (interface + `VA_BANKS` + `BANK_LABEL` + `mapGatewayStatus`), `midtrans.ts` (Core API + `verifyMidtransSignature`), `mock.ts` (dev only, tanpa `MIDTRANS_SERVER_KEY`), `service.ts` (create/sync/expire + `applyPaymentStatus`), `index.ts` (pilih gateway via `MIDTRANS_SERVER_KEY`, `isMockPayment()`)
- `src/app/[locale]/pembayaran/page.tsx` — picker metode Bank Transfer + QRIS (server action `createPembayaranAction`, reuse transaksi aktif via `findActivePayment`)
- `src/app/[locale]/pembayaran/[orderId]/page.tsx` + `PaymentPanel.tsx` — instruksi (Bank Transfer/QRIS), countdown, sync status, mock settle, polling `router.refresh`
- `src/app/api/midtrans/webhook/route.ts` — webhook notification (POST, signature wajib valid via `verifyMidtransSignature`, cegah capture bila fraud_status != accept)
- Setelah booking dibuat (`pemesanan/actions.ts`) → redirect ke `/pembayaran?pemesanan=<uuid>` (booking belum aktif sebelum dibayar)
- Konfirmasi pemilik (`setPemesananStatusAction` → RPC `konfirmasi_pemesanan`) wajib menunggu `status='dibayar'` pembayaran (guard RPC: `belum_dibayar`); self-cancel penyewa diblokir bila sudah dibayar (tanpa refund)
- Auto-confirm: `applyPaymentStatus` → saat status `dibayar` langsung invoke RPC `konfirmasi_pemesanan` (decrement stok + status `dikonfirmasi`); owner tidak perlu action manual, dan reject owner diblokir bila pembayaran `dibayar`
- Auto-expire: `expireOverduePayment()` dipanggil server saat halaman pembayaran dibuka + webhook Midtrans
- Scheduler pencairan dana: admin di `/dashboard/admin/pencairan` (`CairkanButton` → `cairkanPembayaranAction`)

## Other Notes

- `PRD.md` exists at root but is in `.gitignore` — not committed to repo
- `src/data/kos.ts` tersisa sebagai fallback + helper murni (`tipeStyles`, `getKetersediaanStatus`, `statusStyles`); sumber baca utama kini Supabase
- Plain `<form action={fn}>` untuk server action 2-argumen tidak lolos typecheck — bungkus: `action={async (fd: FormData) => { await fn(null, fd); }}` (lihat `KosListActions.tsx`), jangan `as any`. Inline wrapper HANYA di Client Component; di Server Component action harus referensi langsung
- String UI baru WAJIB masuk `messages/id.json` + `en.json` (key hilang = runtime error next-intl). Pesan zod/error actions + isi DB (nama/deskripsi kos) masih Indonesia — Fase 2
- `revalidatePath` HARUS per locale: pakai `revalidateKosPages()` di `kos/actions.ts` (revalidasi `/id` dan `/en` sekaligus)
- `useSearchParams`/`notFound`/plain `redirect` tetap dari `next/navigation`; sisanya dari `@/i18n/navigation`
- `next.config.ts` `images.remotePatterns` mencakup `.../storage/v1/object/public/kos-foto/**` — wajib untuk render foto galeri via `<Image>`
