-- Durasi sewa: harian / bulanan / tahunan.
-- Tambah kolom satuan_durasi ke pemesanan, waitlist, pengajuan_perpanjangan.
-- durasi tetap menyimpan angka (1, 3, 7, 14, 1, 3, 6, 1, 2), satuan menentukan artinya.

alter table public.pemesanan add column if not exists satuan_durasi text not null default 'bulan';
alter table public.waitlist add column if not exists satuan_durasi text not null default 'bulan';
alter table public.pengajuan_perpanjangan add column if not exists satuan_durasi text not null default 'bulan';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pemesanan_satuan_durasi_check') then
    alter table public.pemesanan
      add constraint pemesanan_satuan_durasi_check
      check (satuan_durasi in ('hari', 'bulan', 'tahun'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'waitlist_satuan_durasi_check') then
    alter table public.waitlist
      add constraint waitlist_satuan_durasi_check
      check (satuan_durasi in ('hari', 'bulan', 'tahun'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'pengajuan_perpanjangan_satuan_durasi_check') then
    alter table public.pengajuan_perpanjangan
      add constraint pengajuan_perpanjangan_satuan_durasi_check
      check (satuan_durasi in ('hari', 'bulan', 'tahun'));
  end if;
end $$;

-- durasi max sesuai satuan: hari <= 30, bulan <= 24, tahun <= 2
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pemesanan_durasi_range_check') then
    alter table public.pemesanan
      add constraint pemesanan_durasi_range_check
      check (
        (satuan_durasi = 'hari' and durasi between 1 and 30)
        or (satuan_durasi = 'bulan' and durasi between 1 and 24)
        or (satuan_durasi = 'tahun' and durasi between 1 and 2)
      );
  end if;
end $$;

-- total_harga dihitung aplikasi (server action). Trigger insert ditimpa oleh RPC/aksi server,
-- jadi kolom ini tidak dibaca trigger untuk hitung ulang (sudah ada enforce_pemesanan_insert
-- yang kalikan harga x durasi — disesuaikan di migration terpisah bila diperlukan).
