CREATE TYPE "legal_template_export_format" AS ENUM('docx', 'pdf');--> statement-breakpoint
CREATE TYPE "legal_template_field_type" AS ENUM('text', 'textarea', 'date', 'number', 'checkbox', 'select');--> statement-breakpoint
CREATE TYPE "legal_template_format" AS ENUM('docx', 'pdf', 'unknown');--> statement-breakpoint
CREATE TYPE "legal_template_validation_status" AS ENUM('pending', 'valid', 'invalid');--> statement-breakpoint
CREATE TABLE "legal_template_fields" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"form_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"type" "legal_template_field_type" DEFAULT 'text'::"legal_template_field_type" NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"options" jsonb DEFAULT '[]' NOT NULL,
	"default_value" text,
	"help_text" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "legal_template_form_drafts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"form_id" text NOT NULL,
	"user_id" text NOT NULL,
	"draft_data" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legal_template_render_jobs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"form_id" text NOT NULL,
	"upload_id" text NOT NULL,
	"user_id" text NOT NULL,
	"export_format" "legal_template_export_format" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "legal_template_uploads" ADD COLUMN "template_format" "legal_template_format" DEFAULT 'unknown'::"legal_template_format" NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_template_uploads" ADD COLUMN "detected_placeholder_keys" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_template_uploads" ADD COLUMN "validation_status" "legal_template_validation_status" DEFAULT 'pending'::"legal_template_validation_status" NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_template_uploads" ADD COLUMN "last_validated_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "legal_template_fields_form_key_unique" ON "legal_template_fields" ("form_id","key");--> statement-breakpoint
CREATE INDEX "legal_template_fields_form_order_idx" ON "legal_template_fields" ("form_id","sort_order");--> statement-breakpoint
CREATE INDEX "legal_template_fields_enp_user_idx" ON "legal_template_fields" ("enp_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "legal_template_form_drafts_user_form_unique" ON "legal_template_form_drafts" ("user_id","form_id");--> statement-breakpoint
CREATE INDEX "legal_template_form_drafts_user_idx" ON "legal_template_form_drafts" ("user_id");--> statement-breakpoint
CREATE INDEX "legal_template_render_jobs_user_created_idx" ON "legal_template_render_jobs" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "legal_template_render_jobs_form_idx" ON "legal_template_render_jobs" ("form_id");--> statement-breakpoint
ALTER TABLE "legal_template_fields" ADD CONSTRAINT "legal_template_fields_form_id_legal_template_forms_id_fkey" FOREIGN KEY ("form_id") REFERENCES "legal_template_forms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "legal_template_fields" ADD CONSTRAINT "legal_template_fields_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "legal_template_form_drafts" ADD CONSTRAINT "legal_template_form_drafts_form_id_legal_template_forms_id_fkey" FOREIGN KEY ("form_id") REFERENCES "legal_template_forms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "legal_template_form_drafts" ADD CONSTRAINT "legal_template_form_drafts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "legal_template_render_jobs" ADD CONSTRAINT "legal_template_render_jobs_form_id_legal_template_forms_id_fkey" FOREIGN KEY ("form_id") REFERENCES "legal_template_forms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "legal_template_render_jobs" ADD CONSTRAINT "legal_template_render_jobs_T868eCHAhxWg_fkey" FOREIGN KEY ("upload_id") REFERENCES "legal_template_uploads"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "legal_template_render_jobs" ADD CONSTRAINT "legal_template_render_jobs_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;