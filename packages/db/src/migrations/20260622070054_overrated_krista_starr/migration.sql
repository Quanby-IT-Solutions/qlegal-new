CREATE TABLE "message_filter_terms" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"term" text NOT NULL,
	"normalized" text NOT NULL,
	"language" text DEFAULT 'other' NOT NULL,
	"category" text DEFAULT 'profanity' NOT NULL,
	"action" text DEFAULT 'mask' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "message_filter_terms_normalized_uq" ON "message_filter_terms" ("normalized");--> statement-breakpoint
CREATE INDEX "message_filter_terms_active_idx" ON "message_filter_terms" ("is_active");
