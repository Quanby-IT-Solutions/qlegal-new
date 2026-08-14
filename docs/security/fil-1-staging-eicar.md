# FIL-1 staging verification: ClamAV scan worker

Run this after deploying the worker image and migration to staging. It records the evidence required before production promotion; do not upload EICAR to production.

1. Confirm `file-scan-worker` and `clamav` are healthy, and that `FILE_SCAN_OPERATOR_EMAIL` is set in the staging environment.
2. Upload the EICAR anti-malware test string as a permitted document through the ordinary authenticated upload flow.
3. Confirm the owner receives the malware-blocked email and record the file id. Query the database:

   ```sql
   SELECT f.id, f.virus_scan_status, j.status, j.attempts, j.last_error
   FROM file_objects f
   JOIN file_scan_jobs j ON j.file_object_id = f.id
   WHERE f.id = '<uploaded-file-id>';
   ```

   Expected: `virus_scan_status = infected`, `status = complete`, and `attempts = 1`.

4. Capture the worker log entry and owner email delivery result in the release ticket. To verify the terminal-error alert, temporarily make ClamAV unreachable in staging, upload a harmless document, wait for three attempts, then confirm `virus_scan_status = error`, job `status = failed`, and the operator alert arrives. Restore ClamAV immediately afterwards.

Existing files are intentionally backfilled to `skipped`; they receive no job and remain distinguishable from scanner-confirmed `clean` files.
