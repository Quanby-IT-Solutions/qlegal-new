-- Filled-in built-in legal templates saved under a title, to reopen and reuse.
--
-- `legal_template_drafts` holds a single working draft per user per template (unique index),
-- so an ENP preparing deeds for several clients could only ever keep one. This table keeps
-- any number per template, each with its own title.
CREATE TABLE IF NOT EXISTS "legal_template_saved_documents" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"user_id" text NOT NULL,
	"template_id" text NOT NULL,
	"title" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "legal_template_saved_documents" ADD CONSTRAINT "legal_template_saved_documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_template_saved_documents_user_updated_idx" ON "legal_template_saved_documents" ("user_id", "updated_at");
--> statement-breakpoint
-- The app reaches this table only through the backend, whose role owns it and bypasses RLS.
-- With RLS on and no policies, Supabase's public anon/authenticated keys cannot read it.
ALTER TABLE "legal_template_saved_documents" ENABLE ROW LEVEL SECURITY;
