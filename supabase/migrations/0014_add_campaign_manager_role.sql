-- 0014_add_campaign_manager_role.sql
-- Adds the 'campaign_manager' role to public.app_role.
-- Run this statement BEFORE 0015_split_names_address_and_campaign_manager_rls.sql
-- because PostgreSQL requires new enum values to be committed before referencing them.

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'campaign_manager';
