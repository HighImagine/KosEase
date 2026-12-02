CREATE TABLE IF NOT EXISTS public.pengajuan_publikasi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kos_id uuid NOT NULL,
  id_pemilik uuid NOT NULL,
  alasan text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'menunggu'
    CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
  diproses_oleh uuid,
  diproses_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pengajuan_publikasi_kos_id_idx ON public.pengajuan_publikasi (kos_id);
CREATE INDEX IF NOT EXISTS pengajuan_publikasi_status_idx ON public.pengajuan_publikasi (status);

CREATE UNIQUE INDEX IF NOT EXISTS pengajuan_publikasi_pending_unique
  ON public.pengajuan_publikasi (kos_id)
  WHERE status = 'menunggu';

ALTER TABLE public.pengajuan_publikasi ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Pemilik dapat melihat pengajuan publikasi miliknya" ON public.pengajuan_publikasi;
CREATE POLICY "Pemilik dapat melihat pengajuan publikasi miliknya" ON public.pengajuan_publikasi
  FOR SELECT USING (id_pemilik = auth.uid());

DROP POLICY IF EXISTS "Pemilik dapat mengajukan publikasi kos miliknya" ON public.pengajuan_publikasi;
CREATE POLICY "Pemilik dapat mengajukan publikasi kos miliknya" ON public.pengajuan_publikasi
  FOR INSERT WITH CHECK (
    id_pemilik = auth.uid()
    AND status = 'menunggu'
    AND diproses_oleh IS NULL
    AND diproses_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.kos k
      WHERE k.id_kos = pengajuan_publikasi.kos_id AND k.id_pemilik = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admin dapat melihat semua pengajuan publikasi" ON public.pengajuan_publikasi;
CREATE POLICY "Admin dapat melihat semua pengajuan publikasi" ON public.pengajuan_publikasi
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admin dapat memperbarui pengajuan publikasi" ON public.pengajuan_publikasi;
CREATE POLICY "Admin dapat memperbarui pengajuan publikasi" ON public.pengajuan_publikasi
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

GRANT SELECT, INSERT, UPDATE ON public.pengajuan_publikasi TO authenticated;
