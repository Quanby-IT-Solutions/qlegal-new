CREATE TABLE IF NOT EXISTS "chatbot_conversations" (
	"id" serial PRIMARY KEY,
	"session_id" text NOT NULL UNIQUE,
	"ip" text NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"last_message_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chatbot_knowledge_items" (
	"id" serial PRIMARY KEY,
	"section" text NOT NULL,
	"kind" text NOT NULL,
	"heading" text NOT NULL,
	"question" text,
	"answer_text" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chatbot_messages" (
	"id" serial PRIMARY KEY,
	"conversation_id" integer NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"section" text,
	"matched_via" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chatbot_ocr_uploads" (
	"id" serial PRIMARY KEY,
	"image_data" text,
	"mime_type" text NOT NULL,
	"extracted_text" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"knowledge_item_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chatbot_messages_conversation_id_idx" ON "chatbot_messages" ("conversation_id");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chatbot_knowledge_items" ADD CONSTRAINT "chatbot_knowledge_items_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chatbot_knowledge_items" ADD CONSTRAINT "chatbot_knowledge_items_updated_by_users_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chatbot_messages" ADD CONSTRAINT "chatbot_messages_conversation_id_chatbot_conversations_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "chatbot_conversations"("id") ON DELETE CASCADE;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chatbot_ocr_uploads" ADD CONSTRAINT "chatbot_ocr_uploads_reviewed_by_users_id_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chatbot_ocr_uploads" ADD CONSTRAINT "chatbot_ocr_uploads_A447Yu78Nb4y_fkey" FOREIGN KEY ("knowledge_item_id") REFERENCES "chatbot_knowledge_items"("id") ON DELETE SET NULL;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
