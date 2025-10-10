-- CLEANUP SCRIPT - Execute this first to clean existing print jobs
-- This will remove all existing print jobs for a fresh test

-- Clean up existing print jobs and audit records
DELETE FROM print_jobs_audit;
DELETE FROM print_jobs;

-- Reset the sequence counters
SELECT setval('print_jobs_id_seq', 1, false);
SELECT setval('print_jobs_audit_id_seq', 1, false);

SELECT 'Print jobs cleaned up successfully' AS status;