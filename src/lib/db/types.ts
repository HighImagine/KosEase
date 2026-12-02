// Tipe baris database (schema public, tanpa FK constraint).
// Cerminkan 1:1 dengan kolom + tipe di Supabase. Jangan menambah kolom di sini
// tanpa migrasi SQL terlebih dahulu.

export type TipeKos = "Campur" | "Laki-laki" | "Perempuan";
export type StatusPublikasi = "draft" | "tayang";
export type Ketersediaan = "Tersedia" | "Penuh";
export type StatusPenarikan = "menunggu" | "disetujui" | "ditolak";
export type StatusPengajuanPublikasi = "menunggu" | "disetujui" | "ditolak";
export type SatuanDurasi = "hari" | "bulan" | "tahun";

// Pembayaran pesanan lewat Midtrans Snap. Tanpa refund — keputusan proyek.
export type MetodePembayaran = "snap";
export type BankPembayaran = "bca" | "bni" | "bri";
export type StatusPembayaran = "menunggu" | "dibayar" | "kedaluwarsa" | "gagal";
export type StatusPencairan = "ditahan" | "dicairkan";

export type Pembayaran = {
  id: string;
  pemesanan_id: string;
  user_id: string;
  order_id: string;
  gateway: string;
  metode: MetodePembayaran | null;
  bank: BankPembayaran | null;
  va_number: string | null;
  bill_key: string | null;
  biller_code: string | null;
  qr_url: string | null;
  qr_string: string | null;
  gross_amount: number;
  status: StatusPembayaran;
  paid_at: string | null;
  expires_at: string;
  payout_status: StatusPencairan;
  dicairkan_at: string | null;
  dicairkan_oleh: string | null;
  gateway_payload: Record<string, unknown> | null;
  created_at: string;
};

// Aturan kos (checkbox di dashboard pemilik). Daftar lengkap + label/icon
// ada di src/lib/aturan.ts. Key disimpan sebagai text[] di kolom kos.aturan.
export type AturanKos =
  | "belum_menikah"
  | "pasutri"
  | "boleh_anak"
  | "bawa_tamu"
  | "tamu_menginap"
  | "merokok"
  | "dilarang_merokok"
  | "boleh_hewan"
  | "dilarang_hewan"
  | "akses_24_jam"
  | "jam_malam_tamu";

// Antrian waitlist penyewaan kos (dipakai saat kos/kamar penuh).
export type StatusWaitlist = "menunggu" | "ditawarkan" | "diklaim" | "selesai" | "dibatalkan" | "kedaluwarsa";

export type Waitlist = {
  id: string; // uuid
  user_id: string; // uuid -> auth.users.id
  kos_id: string; // uuid -> kos.id_kos (tanpa FK)
  kamar_id: string; // uuid -> kamar.id (tanpa FK)
  nama: string;
  no_wa: string;
  tanggal_mulai: string; // date
  durasi: number; // angka satuan
  satuan_durasi: SatuanDurasi;
  catatan: string | null;
  status: StatusWaitlist;
  slot_mulai: string | null;
  ditawarkan_at: string | null;
  berlaku_sampai: string | null;
  pemesanan_id: string | null;
  created_at: string; // timestamptz
};

export type Notifikasi = {
  id: string;
  user_id: string;
  jenis: "waitlist" | "perpanjangan" | "pemesanan" | "sistem";
  judul: string;
  isi: string;
  href: string | null;
  dibaca_at: string | null;
  created_at: string;
};

export type PengajuanPerpanjangan = {
  id: string;
  pemesanan_id: string;
  user_id: string;
  tambahan_bulan: number;
  satuan_durasi: SatuanDurasi;
  status: "menunggu" | "disetujui" | "ditolak";
  diproses_oleh: string | null;
  diproses_at: string | null;
  alasan_tolak: string | null;
  created_at: string;
};

// Pengajuan penarikan kos oleh pemilik (menunggu persetujuan admin).
export type PengajuanPenarikan = {
  id: string; // uuid
  kos_id: string; // uuid -> kos.id_kos (tanpa FK)
  id_pemilik: string; // uuid -> profiles.id (tanpa FK)
  alasan: string;
  status: StatusPenarikan;
  diproses_oleh: string | null; // uuid admin
  diproses_at: string | null; // timestamptz
  created_at: string; // timestamptz
};

export type PengajuanPublikasi = {
  id: string; // uuid
  kos_id: string; // uuid -> kos.id_kos (tanpa FK)
  id_pemilik: string; // uuid -> profiles.id (tanpa FK)
  alasan: string; // catatan pemilik (opsional, default '')
  status: StatusPengajuanPublikasi;
  diproses_oleh: string | null; // uuid admin
  diproses_at: string | null; // timestamptz
  created_at: string; // timestamptz
};

export type Kos = {
  id_kos: string; // uuid
  id_pemilik: string; // uuid -> profiles.id (tanpa FK, dicek di kode + RLS)
  nama: string;
  tipe: TipeKos;
  lokasi: string;
  alamat: string;
  harga: number; // bigint, tidak lagi diisi (diambil dari min kamar.harga)
  status_publikasi: StatusPublikasi;
  deskripsi: string | null;
  rating: number; // numeric(2,1), default 0 (dihitung saat fitur ulasan ada)
  ulasan: number; // integer, jumlah ulasan
  aturan: AturanKos[]; // text[], default '{}'
  maks_penghuni: number | null; // integer 1-20, per kamar
  created_at: string; // timestamptz
};

export type Kamar = {
  id: string; // uuid
  kos_id: string; // uuid -> kos.id_kos (tanpa FK)
  nama: string;
  deskripsi: string | null;
  stok: number; // bigint
  ketersediaan: Ketersediaan; // ditulis kode saat simpan: stok > 0 ? Tersedia : Penuh
  harga: number; // bigint, per bulan (IDR)
  ukuran: string | null;
  created_at: string;
};

export type Galeri = {
  id: string; // uuid
  kos_id: string; // uuid -> kos.id_kos (tanpa FK)
  image_url: string; // URL publik bucket kos-foto (atau path lokal saat fallback)
  caption: string | null;
  created_at: string;
};

export type Fasilitas = {
  id: string; // uuid
  nama: string;
  created_at: string;
};

// Bentuk agregat untuk kartu listing.
export type KosCardData = {
  kos: Kos;
  cover: string | null; // galeri pertama (created_at ASC) atau null
  kamarTersedia: number; // jumlah tipe kamar dengan ketersediaan Tersedia
  kamarTotal: number;
  stokTersedia: number; // total stok kamar Tersedia
  hargaTermurah: number | null; // min harga kamar milik kos ini (null jika belum ada kamar)
  fasilitas?: string[]; // nama fasilitas yang dimiliki kos (via detail_kos; opsional untuk fallback statis)
};

// Bentuk agregat untuk halaman detail.
export type KosDetail = {
  kos: Kos;
  kamar: Kamar[];
  galeri: Galeri[];
  fasilitas: string[]; // nama fasilitas
};
