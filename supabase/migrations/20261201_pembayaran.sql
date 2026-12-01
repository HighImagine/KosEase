-- Pembayaran pesanan via Midtrans (Virtual Account + QRIS).
-- Tanpa refund: keputusan proyek. Dana masuk akun platform lalu dicairkan admin.
-- Tanpa FK constraint (kesepakatan repo): relasi divalidasi di kode.

create table if not exists public.pembayaran (
  id uuid primary key default gen_random_uuid(),
  pemesanan_id uuid not null,
  user_id uuid not null,
  order_id text not null unique,
  gateway text not null default 'midtrans',
  metode text,
  bank text,
  va_number text,
  bill_key text,
  biller_code text,
  qr_url text,
  qr_string text,
  gross_amount bigint not null,
  status text not null default 'menunggu',
  paid_at timestamptz,
  expires_at timestamptz not null,
  payout_status text not null default 'ditahan',
  dicairkan_at timestamptz,
  dicairkan_oleh uuid,
  gateway_payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists pembayaran_pemesanan_idx on public.pembayaran (pemesanan_id);
create index if not exists pembayaran_status_idx on public.pembayaran (status);
create index if not exists pembayaran_expires_idx on public.pembayaran (expires_at);

alter table public.pembayaran enable row level security;

drop policy if exists pembayaran_select_own on public.pembayaran;
create policy pembayaran_select_own on public.pembayaran
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists pembayaran_select_owner on public.pembayaran;
create policy pembayaran_select_owner on public.pembayaran
  for select to authenticated
  using (
    exists (
      select 1
      from public.pemesanan p
      join public.kos k on k.id_kos = p.kos_id
      where p.id = pembayaran.pemesanan_id
        and k.id_pemilik = auth.uid()
    )
  );

drop policy if exists pembayaran_admin_all on public.pembayaran;
create policy pembayaran_admin_all on public.pembayaran
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.pembayaran to authenticated;
grant all on public.pembayaran to service_role;

-- Konfirmasi pemesanan hanya boleh setelah pembayaran benar-benar settlement.
-- Guard di DB supaya tidak bisa dilewati lewat API langsung.
create or replace function public.konfirmasi_pemesanan(p_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_kamar_id uuid;
begin
  select status, kamar_id into v_status, v_kamar_id
  from public.pemesanan
  where id = p_id;

  if not found then
    return 'not_found';
  end if;

  if v_status <> 'menunggu' then
    return 'already_processed';
  end if;

  if not exists (
    select 1 from public.pembayaran
    where pemesanan_id = p_id and status = 'dibayar'
  ) then
    return 'belum_dibayar';
  end if;

  perform set_config('app.pemesanan_rpc', 'on', true);

  update public.kamar
     set stok = stok - 1,
         ketersediaan = case when stok - 1 > 0 then 'Tersedia' else 'Penuh' end
   where id = v_kamar_id
     and stok > 0;

  if not found then
    return 'stok_habis';
  end if;

  update public.pemesanan
     set status = 'dikonfirmasi'
   where id = p_id;

  return 'ok';
end;
$$;

revoke all on function public.konfirmasi_pemesanan(uuid) from public;
grant execute on function public.konfirmasi_pemesanan(uuid) to authenticated;
-- Auto-confirm di service.ts memakai klien admin (service_role), bukan authenticated.
grant execute on function public.konfirmasi_pemesanan(uuid) to service_role;
