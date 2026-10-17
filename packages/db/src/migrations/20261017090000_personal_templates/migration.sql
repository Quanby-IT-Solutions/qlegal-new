-- An ENP's own documents, uploaded as DOCX and edited in the app like a word processor.
-- The DOCX is converted to HTML once on upload; `content_html` is the document from then on.
CREATE TABLE IF NOT EXISTS "personal_templates" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"content_html" text NOT NULL,
	"source_file_object_id" text,
	"source_file_name" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "personal_templates" ADD CONSTRAINT "personal_templates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "personal_templates" ADD CONSTRAINT "personal_templates_source_file_object_id_file_objects_id_fk" FOREIGN KEY ("source_file_object_id") REFERENCES "public"."file_objects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "personal_templates_user_updated_idx" ON "personal_templates" ("user_id", "updated_at");
--> statement-breakpoint
-- The app reaches this table only through the backend, whose role owns it and bypasses RLS.
-- With RLS on and no policies, Supabase's public anon/authenticated keys cannot read it.
ALTER TABLE "personal_templates" ENABLE ROW LEVEL SECURITY;
