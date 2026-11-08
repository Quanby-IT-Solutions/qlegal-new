-- Optional client-noted company name for direct / firm document uploads (quote hint only).

ALTER TABLE "document_review_requests"
  ADD COLUMN "company_retainer_name" text;
