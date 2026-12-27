-- ============================================================================
-- DEPRECATED / NO-OP MIGRATION
-- ============================================================================
-- This legacy UUID-based migration previously conflicted with the canonical
-- TEXT business-key schema on: tenants, branches, products, stock_ledger,
-- and pos_shifts.
--
-- ALL schema definitions (including the append-only immutability triggers
-- on stock_ledger and general_ledger, balanced GL voucher constraint trigger,
-- and derived FEFO views) have been consolidated into the SINGLE canonical
-- PostgreSQL schema file:
--
--     sql/cloudsql_schema.sql
--
-- Do NOT re-introduce conflicting DDL statements here.
-- ============================================================================

SELECT 'DEPRECATED: Use sql/cloudsql_schema.sql as the single canonical PostgreSQL schema.' AS migration_notice;
