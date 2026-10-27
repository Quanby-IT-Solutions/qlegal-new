-- Queued signers may join LiveKit concurrently when each schedule window is open.
DROP INDEX IF EXISTS "session_signer_queue_one_active_uidx";
