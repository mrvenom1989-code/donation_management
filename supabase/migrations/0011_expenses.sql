-- 0011_expenses.sql
-- Expenses & Fund Utilization module (distinct from donations and receipts).

CREATE SEQUENCE IF NOT EXISTS expense_code_seq START 1;

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_code TEXT NOT NULL UNIQUE,
  expense_date DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL,
  purpose TEXT NOT NULL,
  vendor_name TEXT,
  payment_method payment_method NOT NULL DEFAULT 'bank_transfer',
  payment_reference TEXT,
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE RESTRICT,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id),
  updated_by UUID REFERENCES public.profiles(id),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES public.profiles(id),
  deletion_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.generate_expense_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.expense_code IS NULL OR NEW.expense_code = '' THEN
    NEW.expense_code := 'EXP-' || LPAD(nextval('expense_code_seq')::TEXT, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_expenses_code ON public.expenses;
CREATE TRIGGER trg_expenses_code
  BEFORE INSERT ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.generate_expense_code();

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_expenses_no_hard_delete ON public.expenses;
CREATE TRIGGER trg_expenses_no_hard_delete
  BEFORE DELETE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();

CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_campaign ON public.expenses(campaign_id);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses(category);
CREATE INDEX IF NOT EXISTS idx_expenses_not_deleted ON public.expenses(is_deleted);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS expenses_staff_select ON public.expenses;
CREATE POLICY expenses_staff_select ON public.expenses
  FOR SELECT
  USING (
    public.current_user_role() IN (
      'super_admin',
      'administrator',
      'donation_manager',
      'auditor'
    )
  );

DROP POLICY IF EXISTS expenses_operational_insert ON public.expenses;
CREATE POLICY expenses_operational_insert ON public.expenses
  FOR INSERT
  WITH CHECK (public.is_operational_staff() AND is_deleted = FALSE);

DROP POLICY IF EXISTS expenses_operational_update ON public.expenses;
CREATE POLICY expenses_operational_update ON public.expenses
  FOR UPDATE
  USING (public.is_operational_staff())
  WITH CHECK (
    public.is_operational_staff()
    AND (is_deleted = FALSE OR public.is_admin_or_super())
  );

GRANT SELECT, INSERT, UPDATE ON public.expenses TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.expense_code_seq TO authenticated;
GRANT ALL PRIVILEGES ON public.expenses TO service_role;
GRANT ALL PRIVILEGES ON SEQUENCE public.expense_code_seq TO service_role;
