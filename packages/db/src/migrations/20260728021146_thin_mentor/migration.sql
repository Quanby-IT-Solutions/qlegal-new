CREATE TABLE "legal_template_forms" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"enp_user_id" text,
	"built_in_template_id" text,
	"name" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "legal_template_uploads" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"form_id" text NOT NULL,
	"enp_user_id" text NOT NULL,
	"file_object_id" text NOT NULL,
	"original_file_name" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
CREATE INDEX "legal_template_forms_enp_user_id_idx" ON "legal_template_forms" ("enp_user_id");
--> statement-breakpoint
CREATE INDEX "legal_template_forms_built_in_template_id_idx" ON "legal_template_forms" ("built_in_template_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "legal_template_forms_builtin_uidx" ON "legal_template_forms" ("built_in_template_id") WHERE enp_user_id is null and deleted_at is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "legal_template_forms_enp_builtin_uidx" ON "legal_template_forms" ("enp_user_id","built_in_template_id") WHERE built_in_template_id is not null and deleted_at is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "legal_template_forms_enp_name_uidx" ON "legal_template_forms" ("enp_user_id","name") WHERE built_in_template_id is null and deleted_at is null;
--> statement-breakpoint
CREATE INDEX "legal_template_uploads_form_id_idx" ON "legal_template_uploads" ("form_id");
--> statement-breakpoint
CREATE INDEX "legal_template_uploads_enp_user_id_idx" ON "legal_template_uploads" ("enp_user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "legal_template_uploads_active_form_uidx" ON "legal_template_uploads" ("form_id") WHERE is_active = true and deleted_at is null;
--> statement-breakpoint
ALTER TABLE "legal_template_forms" ADD CONSTRAINT "legal_template_forms_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "legal_template_uploads" ADD CONSTRAINT "legal_template_uploads_form_id_legal_template_forms_id_fkey" FOREIGN KEY ("form_id") REFERENCES "legal_template_forms"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "legal_template_uploads" ADD CONSTRAINT "legal_template_uploads_enp_user_id_users_id_fkey" FOREIGN KEY ("enp_user_id") REFERENCES "users"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "legal_template_uploads" ADD CONSTRAINT "legal_template_uploads_file_object_id_file_objects_id_fkey" FOREIGN KEY ("file_object_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT;
