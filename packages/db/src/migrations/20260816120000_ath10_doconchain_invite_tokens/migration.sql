ALTER TABLE "doconchain_sub_org_invites" ADD COLUMN "token_hash" text;
--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invites" ADD COLUMN "expires_at" timestamp;
--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invites" ADD COLUMN "consumed_at" timestamp;
--> statement-breakpoint
UPDATE "doconchain_sub_org_invites"
SET
	"token_hash" = encode(sha256(convert_to("token", 'UTF8')), 'hex'),
	"expires_at" = "created_at" + interval '7 days'
WHERE "token_hash" IS NULL OR "expires_at" IS NULL;
--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invites" ALTER COLUMN "token_hash" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invites" ALTER COLUMN "expires_at" SET NOT NULL;
--> statement-breakpoint
DROP INDEX IF EXISTS "doconchain_sub_org_invites_token_idx";
--> statement-breakpoint
DROP INDEX IF EXISTS "doconchain_sub_org_invites_token_unique";
--> statement-breakpoint
ALTER TABLE "doconchain_sub_org_invites" DROP COLUMN "token";
--> statement-breakpoint
CREATE UNIQUE INDEX "doconchain_sub_org_invites_token_hash_unique"
	ON "doconchain_sub_org_invites" ("token_hash");
--> statement-breakpoint
CREATE INDEX "doconchain_sub_org_invites_token_hash_idx"
	ON "doconchain_sub_org_invites" ("token_hash");

-- Existing plaintext tokens are hashed in place and expire seven days after their
-- original issuance. Older legacy links are invalidated and can be re-issued by
-- opening the admin invite QR flow, which rotates the stored digest.
