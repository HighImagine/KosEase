-- Total harga pertimbangkan satuan durasi (hari / bulan / tahun).
create or replace function public.enforce_pemesanan_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_harga bigint;
  v_total bigint;
begin
  if auth.uid() is not null and not public.is_admin() then
    select k.harga into v_harga
    from public.kamar k
    where k.id = new.kamar_id;

    if v_harga is null then
      raise exception 'Kamar tidak ditemukan';
    end if;
    new.status := 'menunggu';
    new.alasan_key := null;
    new.alasan_custom := null;
    new.ditolak_at := null;

    -- harga kamar adalah per bulan. Konversi menurut satuan durasi.
    if new.satuan_durasi = 'hari' then
      v_total := ((v_harga::numeric / 30) * new.durasi)::bigint;
    elsif new.satuan_durasi = 'tahun' then
      v_total := v_harga * 12 * new.durasi;
    else
      v_total := v_harga * new.durasi;
    end if;

    new.total_harga := v_total;
  end if;

  return new;
end;
$$;
