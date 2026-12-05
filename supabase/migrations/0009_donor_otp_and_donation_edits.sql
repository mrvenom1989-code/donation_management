-- 0009_donor_otp_and_donation_edits.sql
-- Adds custom Gmail-OTP + password columns to donors so donors can register
-- and sign in directly without cluttering staff auth.users / profiles.

ALTER TABLE donors
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS otp_code_hash TEXT,
  ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS otp_attempts INTEGER NOT NULL DEFAULT 0;
