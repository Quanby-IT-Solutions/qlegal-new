-- Admin remarks when approving a postpaid waive request (shown to the ENP).
ALTER TABLE "postpaid_waive_requests" ADD COLUMN IF NOT EXISTS "approved_reason" text;
