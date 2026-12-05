-- 0010_donation_advantage_amount.sql
-- Adds CRA split-receipting advantage_amount column to donations (default 0.00).

ALTER TABLE donations
  ADD COLUMN IF NOT EXISTS advantage_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00
  CHECK (advantage_amount >= 0);
