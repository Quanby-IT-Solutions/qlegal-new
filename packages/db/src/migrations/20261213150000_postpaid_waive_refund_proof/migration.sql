-- ENP-uploaded proof that they already refunded the client (optional on waive create).
ALTER TABLE "postpaid_waive_requests" ADD COLUMN IF NOT EXISTS "enp_refunded_client" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "postpaid_waive_requests" ADD COLUMN IF NOT EXISTS "refund_proof_file_object_id" text;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "postpaid_waive_requests" ADD CONSTRAINT "postpaid_waive_requests_refund_proof_file_object_id_file_objects_id_fkey" FOREIGN KEY ("refund_proof_file_object_id") REFERENCES "public"."file_objects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
