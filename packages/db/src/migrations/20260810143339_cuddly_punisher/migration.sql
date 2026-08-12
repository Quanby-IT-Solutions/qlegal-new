CREATE TABLE IF NOT EXISTS "chatbot_document_uploads" (
	"id" serial PRIMARY KEY,
	"source_type" text NOT NULL,
	"file_name" text,
	"extracted_text" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"knowledge_item_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chatbot_document_uploads" ADD CONSTRAINT "chatbot_document_uploads_reviewed_by_users_id_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chatbot_document_uploads" ADD CONSTRAINT "chatbot_document_uploads_YyHv0dkUPVOx_fkey" FOREIGN KEY ("knowledge_item_id") REFERENCES "chatbot_knowledge_items"("id") ON DELETE SET NULL;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
