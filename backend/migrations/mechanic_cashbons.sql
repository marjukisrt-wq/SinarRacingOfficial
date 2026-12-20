-- Opsional: Jalankan di Supabase SQL Editor hanya jika ingin memakai tabel dedicated 'mechanic_cashbons'.
-- Jika belum dijalankan, backend otomatis menyimpan data cashbon dengan aman di tabel 'store_settings' (id = 98).

CREATE TABLE IF NOT EXISTS public.mechanic_cashbons (
  id TEXT PRIMARY KEY,
  mechanic_id BIGINT NULL,
  mechanic_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('PINJAM', 'BAYAR')),
  amount BIGINT NOT NULL CHECK (amount > 0),
  date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT 'Admin',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mechanic_cashbons_name ON public.mechanic_cashbons (mechanic_name);
CREATE INDEX IF NOT EXISTS idx_mechanic_cashbons_date ON public.mechanic_cashbons (date DESC);
