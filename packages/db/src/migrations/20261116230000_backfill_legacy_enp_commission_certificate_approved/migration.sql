-- Legacy and admin-promoted ENPs: certified, with the credentials of a commissioned notary, but
-- the commission certificate was never marked approved. The notarization guard and the directory
-- now read `commission_certificate_status = 'approved'` as "this is an ENP", so record it.
UPDATE "enp_profiles"
SET "commission_certificate_status" = 'approved',
    "updated_at" = now()
WHERE "certificate_status" = 'certified'
  AND "commission_certificate_status" = 'none'
  AND btrim(coalesce("roll_no", '')) <> ''
  AND btrim(coalesce("npn_commission_no", '')) <> ''
  AND "commission_valid_until" IS NOT NULL
  AND "commission_valid_until" >= now()
  AND lower(coalesce("sc_commission_status", '')) NOT IN (
    'inactive', 'cancelled', 'canceled', 'revoked', 'disqualified', 'suspended', 'unknown'
  );
