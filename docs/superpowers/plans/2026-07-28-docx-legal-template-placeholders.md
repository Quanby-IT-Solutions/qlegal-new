# DOCX Legal Template Placeholders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable each ENP to upload DOCX legal templates with placeholders, configure the fillable fields in-platform, and export completed forms as either DOCX or PDF from an export dialog.

**Architecture:** Treat DOCX as the first-class custom legal template format. The backend owns DOCX placeholder detection, field metadata, draft persistence, rendering, and DOCX-to-PDF conversion; the web app owns upload/configuration UX, dynamic fill forms, and an export dialog with DOCX/PDF radio options. Existing built-in templates stay as fallback for ENPs that have not uploaded replacements.

**Tech Stack:** Drizzle ORM + PostgreSQL, NestJS, oRPC + Zod contracts, Next.js 16 App Router, TanStack Query, shadcn/Tailwind, `docxtemplater`, `pizzip`, LibreOffice headless for DOCX-to-PDF conversion, existing `mammoth` for optional DOCX text preview.

## Global Constraints

- Use `pnpm`; do not use `npm` or `yarn`.
- Keep application imports direct; do not add barrel files under `apps/`.
- Co-locate app-only types with components/services that use them.
- Keep `apps/web/app/` routing-only; feature logic stays under `apps/web/features/legal-templates/`.
- Never accept `userId`/`enpUserId` from the client; derive ownership from the authenticated Better Auth session.
- DOCX custom templates are private to the owning ENP.
- PDF export for custom DOCX templates must not use Adobe APIs.
- Uploaded PDFs remain stored/downloadable references in this phase; fillable custom templates require DOCX.
- Existing built-in legal templates remain available when no ENP override exists.
- Every completed task must run its listed tests and commit only that task's files.

---

## File Structure

**Database**
- Modify `packages/db/src/schema.ts` to add placeholder field metadata, custom form drafts, and render audit rows.
- Add one Drizzle migration under `packages/db/src/migrations/<generated-folder>/` after schema changes.

**Contracts**
- Modify `packages/contracts/src/modules/v1/legal-templates/legal-templates.schema.ts` for placeholder, field, draft, validation, and render schemas.
- Modify `packages/contracts/src/modules/v1/legal-templates/legal-templates.contract.ts` for JSON endpoints.
- Modify `packages/contracts/src/modules/v1/legal-templates/legal-templates.schema.test.ts` for schema coverage.

**Backend**
- Modify `apps/backend/package.json` after adding `docxtemplater` and `pizzip`.
- Modify `apps/backend/src/config/env.config.ts` to add `LIBREOFFICE_BIN`.
- Create `apps/backend/src/modules/v1/legal-templates/docx-template-utils.ts` for placeholder extraction and DOCX rendering.
- Create `apps/backend/src/modules/v1/legal-templates/document-conversion.service.ts` for DOCX-to-PDF conversion.
- Modify `apps/backend/src/modules/v1/legal-templates/legal-templates.module.ts` to provide the conversion service.
- Modify `apps/backend/src/modules/v1/legal-templates/legal-templates.service.ts` for field configuration, custom drafts, and render preparation.
- Modify `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.ts` for oRPC methods plus a binary HTTP render endpoint.
- Modify `apps/backend/src/modules/v1/files/files.service.ts` and `apps/backend/src/modules/v1/files/files.controller.ts` only if the legal template upload route currently permits non-DOCX files as fillable templates.
- Modify backend specs next to the touched services/controllers.

**Frontend**
- Modify `apps/web/features/legal-templates/api/legal-templates.hooks.ts` to add field, draft, validation, and render hooks/helpers.
- Modify `apps/web/features/legal-templates/components/legal-templates-hub.tsx` to move custom creation into a top-right button and dialog.
- Modify or replace `apps/web/features/legal-templates/components/enp-template-manager.tsx` so it is dialog content rather than a large panel above cards.
- Create `apps/web/features/legal-templates/components/legal-form-create-dialog.tsx` for creating custom forms and uploading DOCX.
- Create `apps/web/features/legal-templates/components/legal-template-replace-button.tsx` for built-in replacement uploads beside editor actions.
- Create `apps/web/features/legal-templates/components/legal-template-field-config-dialog.tsx` for field labels/types/options.
- Create `apps/web/features/legal-templates/components/custom-docx-template-editor.tsx` for dynamic filling and export.
- Create `apps/web/features/legal-templates/components/export-template-dialog.tsx` for DOCX/PDF radio selection.
- Modify all built-in editor components that render `Save Draft` and `Export PDF` buttons to include the shared replace/export action where applicable.
- Modify `apps/web/features/legal-templates/components/legal-templates-hub.test.tsx` and add focused component tests if the file becomes too large.

---

### Task 1: Add Database Schema for DOCX Placeholder Templates

**Files:**
- Modify: `packages/db/src/schema.ts`
- Create: `packages/db/src/migrations/<generated-folder>/migration.sql`

**Interfaces:**
- Produces: `legalTemplateFields`, `legalTemplateFormDrafts`, `legalTemplateRenderJobs`
- Produces: new `legalTemplateUploads.detectedPlaceholderKeys`, `legalTemplateUploads.templateFormat`, `legalTemplateUploads.validationStatus`, `legalTemplateUploads.lastValidatedAt`

- [ ] **Step 1: Add schema fields and tables**

Add these concepts to `packages/db/src/schema.ts` using existing `createTable` conventions:

```ts
export const legalTemplateFieldTypeEnum = pgEnum("legal_template_field_type", [
	"text",
	"textarea",
	"date",
	"number",
	"checkbox",
	"select",
])

export const legalTemplateFormatEnum = pgEnum("legal_template_format", ["docx", "pdf", "unknown"])
export const legalTemplateValidationStatusEnum = pgEnum("legal_template_validation_status", [
	"pending",
	"valid",
	"invalid",
])
export const legalTemplateExportFormatEnum = pgEnum("legal_template_export_format", ["docx", "pdf"])

export const legalTemplateFields = createTable(
	"legal_template_fields",
	t => ({
		id: t.uuid("id").defaultRandom().primaryKey(),
		formId: t
			.uuid("form_id")
			.notNull()
			.references(() => legalTemplateForms.id, { onDelete: "cascade" }),
		enpUserId: t
			.text("enp_user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		key: t.text("key").notNull(),
		label: t.text("label").notNull(),
		type: legalTemplateFieldTypeEnum("type").default("text").notNull(),
		required: t.boolean("required").default(false).notNull(),
		options: t.jsonb("options").$type<string[]>().default([]).notNull(),
		defaultValue: t.text("default_value"),
		helpText: t.text("help_text"),
		sortOrder: t.integer("sort_order").default(0).notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
		deletedAt: t.timestamp("deleted_at"),
	}),
	t => [
		uniqueIndex("legal_template_fields_form_key_unique").on(t.formId, t.key),
		index("legal_template_fields_form_order_idx").on(t.formId, t.sortOrder),
		index("legal_template_fields_enp_user_idx").on(t.enpUserId),
	]
)

export const legalTemplateFormDrafts = createTable(
	"legal_template_form_drafts",
	t => ({
		id: t.uuid("id").defaultRandom().primaryKey(),
		formId: t
			.uuid("form_id")
			.notNull()
			.references(() => legalTemplateForms.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		draftData: t.jsonb("draft_data").$type<Record<string, unknown>>().default({}).notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("legal_template_form_drafts_user_form_unique").on(t.userId, t.formId),
		index("legal_template_form_drafts_user_idx").on(t.userId),
	]
)

export const legalTemplateRenderJobs = createTable(
	"legal_template_render_jobs",
	t => ({
		id: t.uuid("id").defaultRandom().primaryKey(),
		formId: t
			.uuid("form_id")
			.notNull()
			.references(() => legalTemplateForms.id, { onDelete: "cascade" }),
		uploadId: t
			.uuid("upload_id")
			.notNull()
			.references(() => legalTemplateUploads.id, { onDelete: "cascade" }),
		userId: t
			.text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		exportFormat: legalTemplateExportFormatEnum("export_format").notNull(),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
	}),
	t => [
		index("legal_template_render_jobs_user_created_idx").on(t.userId, t.createdAt),
		index("legal_template_render_jobs_form_idx").on(t.formId),
	]
)
```

Add columns to `legalTemplateUploads`:

```ts
templateFormat: legalTemplateFormatEnum("template_format").default("unknown").notNull(),
detectedPlaceholderKeys: t.jsonb("detected_placeholder_keys").$type<string[]>().default([]).notNull(),
validationStatus: legalTemplateValidationStatusEnum("validation_status").default("pending").notNull(),
lastValidatedAt: t.timestamp("last_validated_at"),
```

Add relations for the three new tables and include them in the exported `schema` object.

- [ ] **Step 2: Generate migration**

Run:

```bash
pnpm db:generate
```

Expected: Drizzle creates one migration containing enum/table additions and `legal_template_uploads` column additions.

- [ ] **Step 3: Verify database package**

Run:

```bash
pnpm --filter @repo/db typecheck
```

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add packages/db/src/schema.ts packages/db/src/migrations
git commit -m "feat: add legal template placeholder schema"
```

---

### Task 2: Extend Contracts for Fields, Drafts, Validation, and Render Requests

**Files:**
- Modify: `packages/contracts/src/modules/v1/legal-templates/legal-templates.schema.ts`
- Modify: `packages/contracts/src/modules/v1/legal-templates/legal-templates.contract.ts`
- Modify: `packages/contracts/src/modules/v1/legal-templates/legal-templates.schema.test.ts`

**Interfaces:**
- Consumes: `legalTemplateFields` and upload validation columns from Task 1
- Produces: typed oRPC schemas for backend and frontend

- [ ] **Step 1: Add schema tests first**

Add tests covering field keys, export format, DOCX-only fillable validation, and draft data:

```ts
it("accepts configured legal template fields", () => {
	const result = LegalTemplateFieldSchema.parse({
		id: "550e8400-e29b-41d4-a716-446655440000",
		formId: "550e8400-e29b-41d4-a716-446655440001",
		key: "client_name",
		label: "Client name",
		type: "text",
		required: true,
		options: [],
		defaultValue: null,
		helpText: null,
		sortOrder: 0,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
	})

	expect(result.key).toBe("client_name")
})

it("rejects unsafe placeholder keys", () => {
	expect(() =>
		LegalTemplateFieldUpsertSchema.parse({
			key: "../client",
			label: "Client",
			type: "text",
			required: false,
			options: [],
			defaultValue: null,
			helpText: null,
			sortOrder: 0,
		})
	).toThrow()
})

it("accepts docx and pdf export formats", () => {
	expect(LegalTemplateRenderRequestSchema.parse({
		formId: "550e8400-e29b-41d4-a716-446655440001",
		format: "pdf",
		values: { client_name: "Ada" },
	}).format).toBe("pdf")
})
```

Run:

```bash
pnpm --filter @repo/contracts test -- legal-templates.schema.test.ts
```

Expected: FAIL because schemas do not exist yet.

- [ ] **Step 2: Add schemas**

Add these schemas and exported types:

```ts
export const LegalTemplateFieldTypeSchema = z.enum([
	"text",
	"textarea",
	"date",
	"number",
	"checkbox",
	"select",
])

export const LegalTemplateExportFormatSchema = z.enum(["docx", "pdf"])
export const LegalTemplateFormatSchema = z.enum(["docx", "pdf", "unknown"])
export const LegalTemplateValidationStatusSchema = z.enum(["pending", "valid", "invalid"])
export const LegalTemplatePlaceholderKeySchema = z
	.string()
	.min(1)
	.max(80)
	.regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Use letters, numbers, and underscores; start with a letter")

export const LegalTemplateFieldSchema = z.object({
	id: z.uuid(),
	formId: z.uuid(),
	key: LegalTemplatePlaceholderKeySchema,
	label: z.string().min(1).max(120),
	type: LegalTemplateFieldTypeSchema,
	required: z.boolean(),
	options: z.array(z.string().min(1).max(120)).max(50),
	defaultValue: z.string().nullable(),
	helpText: z.string().max(240).nullable(),
	sortOrder: z.number().int().min(0),
	createdAt: DateLikeSchema,
	updatedAt: DateLikeSchema,
})

export const LegalTemplateFieldUpsertSchema = LegalTemplateFieldSchema.pick({
	key: true,
	label: true,
	type: true,
	required: true,
	options: true,
	defaultValue: true,
	helpText: true,
	sortOrder: true,
})

export const LegalTemplateFieldsUpsertRequestSchema = z.object({
	formId: z.uuid(),
	fields: z.array(LegalTemplateFieldUpsertSchema).max(200),
})

export const LegalTemplateDraftByFormIdSchema = z.object({ formId: z.uuid() })
export const LegalTemplateFormDraftSchema = z.object({
	formId: z.uuid(),
	draftData: z.record(z.string(), z.unknown()),
	updatedAt: DateLikeSchema.nullable(),
})

export const LegalTemplateUpsertFormDraftSchema = z.object({
	formId: z.uuid(),
	draftData: z.record(z.string(), z.unknown()),
})

export const LegalTemplateRenderRequestSchema = z.object({
	formId: z.uuid(),
	format: LegalTemplateExportFormatSchema,
	values: z.record(z.string(), z.unknown()),
})

export const LegalTemplateValidateUploadRequestSchema = z.object({ uploadId: z.uuid() })
export const LegalTemplateValidateUploadResponseSchema = z.object({
	uploadId: z.uuid(),
	templateFormat: LegalTemplateFormatSchema,
	validationStatus: LegalTemplateValidationStatusSchema,
	detectedPlaceholderKeys: z.array(LegalTemplatePlaceholderKeySchema),
	errors: z.array(z.string()),
})
```

Extend the form/upload response schemas so the active upload includes:

```ts
templateFormat: LegalTemplateFormatSchema,
validationStatus: LegalTemplateValidationStatusSchema,
detectedPlaceholderKeys: z.array(LegalTemplatePlaceholderKeySchema),
```

- [ ] **Step 3: Add contract endpoints**

Add oRPC endpoints:

```ts
listFields: oc
	.route({ method: "GET", path: "/legal-templates/forms/{formId}/fields", summary: "List legal template fields", tags: ["Legal Templates"] })
	.input(LegalTemplateDraftByFormIdSchema)
	.output(z.array(LegalTemplateFieldSchema)),

upsertFields: oc
	.route({ method: "PUT", path: "/legal-templates/forms/{formId}/fields", summary: "Update legal template fields", tags: ["Legal Templates"] })
	.input(LegalTemplateFieldsUpsertRequestSchema)
	.output(z.array(LegalTemplateFieldSchema)),

validateUpload: oc
	.route({ method: "POST", path: "/legal-templates/uploads/{uploadId}/validate", summary: "Validate a legal template upload", tags: ["Legal Templates"] })
	.input(LegalTemplateValidateUploadRequestSchema)
	.output(LegalTemplateValidateUploadResponseSchema),

getFormDraft: oc
	.route({ method: "GET", path: "/legal-templates/forms/{formId}/draft", summary: "Get custom legal form draft", tags: ["Legal Templates"] })
	.input(LegalTemplateDraftByFormIdSchema)
	.output(LegalTemplateFormDraftSchema),

upsertFormDraft: oc
	.route({ method: "PUT", path: "/legal-templates/forms/{formId}/draft", summary: "Save custom legal form draft", tags: ["Legal Templates"] })
	.input(LegalTemplateUpsertFormDraftSchema)
	.output(LegalTemplateFormDraftSchema),
```

Do not define the binary render endpoint as oRPC. It will be a normal Nest HTTP route in Task 5 because it returns `application/vnd.openxmlformats-officedocument.wordprocessingml.document` or `application/pdf`.

- [ ] **Step 4: Run contract tests**

```bash
pnpm --filter @repo/contracts test -- legal-templates.schema.test.ts
pnpm --filter @repo/contracts typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/modules/v1/legal-templates
git commit -m "feat: extend legal template placeholder contracts"
```

---

### Task 3: Add DOCX Placeholder Extraction and Rendering Utilities

**Files:**
- Modify: `apps/backend/package.json`
- Create: `apps/backend/src/modules/v1/legal-templates/docx-template-utils.ts`
- Create: `apps/backend/src/modules/v1/legal-templates/docx-template-utils.spec.ts`

**Interfaces:**
- Produces: `extractDocxPlaceholderKeys(buffer: Buffer): string[]`
- Produces: `renderDocxTemplate(input: { template: Buffer; values: Record<string, unknown> }): Buffer`
- Produces: `isDocxMimeType(mimeType: string): boolean`

- [ ] **Step 1: Add backend dependencies**

Run:

```bash
pnpm --filter @repo/backend add docxtemplater pizzip
```

Expected: `apps/backend/package.json` and `pnpm-lock.yaml` update.

- [ ] **Step 2: Write utility tests**

Create `docx-template-utils.spec.ts` with a minimal DOCX fixture built through `PizZip`:

```ts
import PizZip from "pizzip"
import { extractDocxPlaceholderKeys, renderDocxTemplate } from "./docx-template-utils"

function createDocxFixture(bodyXml: string): Buffer {
	const zip = new PizZip()
	zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)
	zip.folder("_rels")?.file(".rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
	zip.folder("word")?.file("document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}</w:body></w:document>`)
	return zip.generate({ type: "nodebuffer", compression: "DEFLATE" })
}

describe("docx-template-utils", () => {
	it("extracts unique placeholder keys", () => {
		const docx = createDocxFixture(`<w:p><w:r><w:t>{{client_name}}</w:t></w:r><w:r><w:t>{{client_name}}</w:t></w:r><w:r><w:t>{{amount_1}}</w:t></w:r></w:p>`)
		expect(extractDocxPlaceholderKeys(docx)).toEqual(["client_name", "amount_1"])
	})

	it("renders placeholders into a valid docx buffer", () => {
		const docx = createDocxFixture(`<w:p><w:r><w:t>Hello {{client_name}}</w:t></w:r></w:p>`)
		const rendered = renderDocxTemplate({ template: docx, values: { client_name: "Ada" } })
		expect(Buffer.isBuffer(rendered)).toBe(true)
		expect(rendered.length).toBeGreaterThan(100)
	})

	it("rejects malformed docx input", () => {
		expect(() => extractDocxPlaceholderKeys(Buffer.from("not a docx"))).toThrow("Invalid DOCX template")
	})
})
```

Run:

```bash
pnpm --filter @repo/backend test -- docx-template-utils
```

Expected: FAIL because the utility does not exist.

- [ ] **Step 3: Implement utility**

Create `docx-template-utils.ts`:

```ts
import Docxtemplater from "docxtemplater"
import PizZip from "pizzip"

const DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const PLACEHOLDER_PATTERN = /{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g

export function isDocxMimeType(mimeType: string): boolean {
	return mimeType === DOCX_MIME_TYPE
}

export function extractDocxPlaceholderKeys(buffer: Buffer): string[] {
	try {
		const zip = new PizZip(buffer)
		const keys = new Set<string>()

		for (const fileName of Object.keys(zip.files)) {
			if (!/^word\/(document|header\d+|footer\d+)\.xml$/.test(fileName)) continue
			const xml = zip.file(fileName)?.asText() ?? ""
			for (const match of xml.matchAll(PLACEHOLDER_PATTERN)) {
				keys.add(match[1])
			}
		}

		return [...keys]
	} catch {
		throw new Error("Invalid DOCX template")
	}
}

export function renderDocxTemplate(input: {
	template: Buffer
	values: Record<string, unknown>
}): Buffer {
	try {
		const zip = new PizZip(input.template)
		const doc = new Docxtemplater(zip, {
			delimiters: { start: "{{", end: "}}" },
			paragraphLoop: true,
			linebreaks: true,
			nullGetter: () => "",
		})

		doc.render(input.values)
		return doc.getZip().generate({ type: "nodebuffer", compression: "DEFLATE" })
	} catch {
		throw new Error("Unable to render DOCX template")
	}
}
```

- [ ] **Step 4: Verify**

```bash
pnpm --filter @repo/backend test -- docx-template-utils
pnpm --filter @repo/backend typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/package.json pnpm-lock.yaml apps/backend/src/modules/v1/legal-templates/docx-template-utils.ts apps/backend/src/modules/v1/legal-templates/docx-template-utils.spec.ts
git commit -m "feat: add docx legal template renderer"
```

---

### Task 4: Implement Backend Placeholder Validation, Fields, and Custom Drafts

**Files:**
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.service.ts`
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.ts`
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.spec.ts`

**Interfaces:**
- Consumes: contract endpoints from Task 2
- Consumes: `extractDocxPlaceholderKeys()` from Task 3
- Produces: service methods `validateUpload`, `listFields`, `upsertFields`, `getFormDraft`, `upsertFormDraft`

- [ ] **Step 1: Write service tests**

Add tests for:

```ts
it("creates default field config from detected DOCX placeholders", async () => {
	const result = await service.validateUpload({ uploadId: "upload-1" }, createEnpContext("enp-1"))
	expect(result.detectedPlaceholderKeys).toEqual(["client_name", "document_date"])
	expect(mockDb.insert).toHaveBeenCalledWith(legalTemplateFields)
})

it("rejects field keys not present in the active DOCX upload", async () => {
	await expect(
		service.upsertFields({
			formId: "form-1",
			fields: [{
				key: "unknown_key",
				label: "Unknown",
				type: "text",
				required: false,
				options: [],
				defaultValue: null,
				helpText: null,
				sortOrder: 0,
			}],
		}, createEnpContext("enp-1"))
	).rejects.toThrow("Field keys must exist in the active DOCX template")
})

it("saves a private custom form draft for the authenticated user", async () => {
	const result = await service.upsertFormDraft({
		formId: "form-1",
		draftData: { client_name: "Ada" },
	}, createEnpContext("enp-1"))
	expect(result.draftData).toEqual({ client_name: "Ada" })
})
```

Run:

```bash
pnpm --filter @repo/backend test -- legal-templates.service
```

Expected: FAIL because methods do not exist yet.

- [ ] **Step 2: Add service methods**

Implement these signatures in `LegalTemplatesService`:

```ts
async validateUpload(
	input: V1Inputs["legalTemplates"]["validateUpload"],
	ctx: QlegalSessionContext
): Promise<V1Outputs["legalTemplates"]["validateUpload"]>

async listFields(
	input: V1Inputs["legalTemplates"]["listFields"],
	ctx: QlegalSessionContext
): Promise<V1Outputs["legalTemplates"]["listFields"]>

async upsertFields(
	input: V1Inputs["legalTemplates"]["upsertFields"],
	ctx: QlegalSessionContext
): Promise<V1Outputs["legalTemplates"]["upsertFields"]>

async getFormDraft(
	input: V1Inputs["legalTemplates"]["getFormDraft"],
	ctx: QlegalSessionContext
): Promise<V1Outputs["legalTemplates"]["getFormDraft"]>

async upsertFormDraft(
	input: V1Inputs["legalTemplates"]["upsertFormDraft"],
	ctx: QlegalSessionContext
): Promise<V1Outputs["legalTemplates"]["upsertFormDraft"]>
```

Rules inside these methods:
- Resolve the form by `formId`/`uploadId` with `legalTemplateForms.enpUserId = ctx.userId`.
- Require the active upload to be a DOCX before creating fields.
- Read the upload file through the existing storage/file service path rather than trusting client-provided file metadata.
- Persist detected placeholders on `legalTemplateUploads.detectedPlaceholderKeys`.
- Mark DOCX uploads `valid` when at least one placeholder is found; mark `invalid` with an empty key list when none are found.
- On first validation, create one field row per placeholder with a human label generated from the key: `client_name` -> `Client name`.
- On field updates, require every provided key to exist in `detectedPlaceholderKeys`.
- For `select` fields, require at least one option; for non-`select` fields, store `options: []`.
- Draft data keys must be a subset of configured field keys.

- [ ] **Step 3: Wire controller methods**

Add `@Implement(v1.legalTemplates.<method>)` methods for the five new oRPC endpoints. Each method must create context from the authenticated session using the existing legal-template controller pattern.

- [ ] **Step 4: Verify**

```bash
pnpm --filter @repo/backend test -- legal-templates
pnpm --filter @repo/backend typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/legal-templates
git commit -m "feat: configure docx legal template fields"
```

---

### Task 5: Add Secure DOCX and PDF Render Endpoint

**Files:**
- Modify: `apps/backend/src/config/env.config.ts`
- Create: `apps/backend/src/modules/v1/legal-templates/document-conversion.service.ts`
- Create: `apps/backend/src/modules/v1/legal-templates/document-conversion.service.spec.ts`
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.module.ts`
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.service.ts`
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.ts`
- Modify: `apps/backend/src/modules/v1/legal-templates/legal-templates.controller.spec.ts`

**Interfaces:**
- Consumes: `renderDocxTemplate()` from Task 3
- Produces: `prepareRenderedDocument(input, ctx): Promise<{ buffer: Buffer; mimeType: string; fileName: string }>`
- Produces: HTTP endpoint `POST /api/v1/legal-templates/forms/:formId/render`

- [ ] **Step 1: Add conversion service tests**

Create tests that mock `child_process.execFile`:

```ts
it("converts a docx buffer to pdf with a fixed binary and temp files", async () => {
	const service = new DocumentConversionService({ libreOfficeBin: "soffice" })
	const result = await service.convertDocxToPdf(Buffer.from("docx-bytes"))
	expect(result.mimeType).toBe("application/pdf")
	expect(execFileMock).toHaveBeenCalledWith(
		"soffice",
		expect.arrayContaining(["--headless", "--convert-to", "pdf"]),
		expect.objectContaining({ timeout: 30000 }),
		expect.any(Function)
	)
})

it("returns a clear error when pdf conversion fails", async () => {
	const service = new DocumentConversionService({ libreOfficeBin: "soffice" })
	await expect(service.convertDocxToPdf(Buffer.from("docx-bytes"))).rejects.toThrow("PDF export is unavailable")
})
```

Run:

```bash
pnpm --filter @repo/backend test -- document-conversion
```

Expected: FAIL because the service does not exist yet.

- [ ] **Step 2: Implement `DocumentConversionService`**

Implement conversion with these constraints:
- Use `execFile`, not shell execution.
- Use a temporary directory under `os.tmpdir()`.
- Write only generated random filenames.
- Pass `--headless --convert-to pdf --outdir <tmpdir> <docxPath>`.
- Use a 30-second timeout.
- Always remove the temporary directory in `finally`.
- Return `{ buffer, mimeType: "application/pdf" }`.
- Throw `ServiceUnavailableException("PDF export is unavailable")` when LibreOffice is missing or conversion fails.

Add `LIBREOFFICE_BIN` to backend env validation:

```ts
LIBREOFFICE_BIN: z.string().default("soffice"),
```

- [ ] **Step 3: Add render service method**

In `LegalTemplatesService`, implement:

```ts
async prepareRenderedDocument(
	input: V1Inputs["legalTemplates"]["render"],
	ctx: QlegalSessionContext
): Promise<{ buffer: Buffer; mimeType: string; fileName: string }>
```

If `V1Inputs["legalTemplates"]["render"]` is unavailable because render is intentionally not in the oRPC contract, define a local method input type in `legal-templates.service.ts`:

```ts
type RenderLegalTemplateInput = {
	formId: string
	format: "docx" | "pdf"
	values: Record<string, unknown>
}
```

Rules:
- Resolve the form and active upload by `formId` and `ctx.userId`.
- Require `templateFormat === "docx"` and `validationStatus === "valid"`.
- Fetch configured fields and reject missing required values.
- Remove values whose keys are not configured fields.
- Render DOCX with `renderDocxTemplate()`.
- If `format === "docx"`, return the DOCX buffer with MIME `application/vnd.openxmlformats-officedocument.wordprocessingml.document`.
- If `format === "pdf"`, convert the rendered DOCX through `DocumentConversionService`.
- Insert one `legalTemplateRenderJobs` row with user, form, upload, and export format.
- File names must be sanitized: `<form-name>-<YYYY-MM-DD>.<docx|pdf>`.

- [ ] **Step 4: Add binary controller endpoint**

Add a normal Nest route on the legal template controller:

```ts
@Post("legal-templates/forms/:formId/render")
async renderForm(
	@Param("formId") formId: string,
	@Body() body: { format: "docx" | "pdf"; values: Record<string, unknown> },
	@Session() session: UserSession,
	@Res() res: Response
) {
	const rendered = await this.legalTemplatesService.prepareRenderedDocument(
		{ formId, format: body.format, values: body.values },
		this.createContext(session)
	)
	res.setHeader("Content-Type", rendered.mimeType)
	res.setHeader("Content-Disposition", `attachment; filename="${rendered.fileName}"`)
	return res.send(rendered.buffer)
}
```

Use Zod parsing from `LegalTemplateRenderRequestSchema` before calling the service so the non-oRPC route has the same validation quality as oRPC endpoints.

- [ ] **Step 5: Verify**

```bash
pnpm --filter @repo/backend test -- legal-templates document-conversion
pnpm --filter @repo/backend typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src/config/env.config.ts apps/backend/src/modules/v1/legal-templates
git commit -m "feat: export custom legal templates as docx or pdf"
```

---

### Task 6: Add Frontend API Hooks and Binary Export Helper

**Files:**
- Modify: `apps/web/features/legal-templates/api/legal-templates.hooks.ts`
- Modify: `apps/web/features/legal-templates/components/legal-templates-hub.test.tsx`

**Interfaces:**
- Consumes: oRPC endpoints from Task 2
- Consumes: HTTP render endpoint from Task 5
- Produces: hooks for field config and draft state
- Produces: `exportCustomLegalTemplate(input): Promise<void>`

- [ ] **Step 1: Write hook tests or component-level integration expectations**

Update mocks in `legal-templates-hub.test.tsx` so tests can assert these exports exist:

```ts
useLegalTemplateFieldsQuery: vi.fn(),
useUpsertLegalTemplateFieldsMutation: vi.fn(),
useValidateLegalTemplateUploadMutation: vi.fn(),
useLegalTemplateFormDraftQuery: vi.fn(),
useUpsertLegalTemplateFormDraftMutation: vi.fn(),
exportCustomLegalTemplate: vi.fn(),
```

Run:

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
```

Expected: FAIL until hooks are exported.

- [ ] **Step 2: Implement hooks**

Add these functions in `legal-templates.hooks.ts`:

```ts
export function useLegalTemplateFieldsQuery(formId: string | null) {
	return useQuery({
		...api.legalTemplates.listFields.queryOptions({ input: { formId: formId ?? "" } }),
		enabled: Boolean(formId),
	})
}

export function useUpsertLegalTemplateFieldsMutation() {
	const queryClient = useQueryClient()
	return useMutation(
		api.legalTemplates.upsertFields.mutationOptions({
			onSuccess: (_data, variables) => {
				queryClient.invalidateQueries({ queryKey: api.legalTemplates.listFields.key({ input: { formId: variables.formId } }) })
				queryClient.invalidateQueries({ queryKey: api.legalTemplates.listForms.key() })
			},
		})
	)
}

export function useValidateLegalTemplateUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation(
		api.legalTemplates.validateUpload.mutationOptions({
			onSuccess: () => queryClient.invalidateQueries({ queryKey: api.legalTemplates.listForms.key() }),
		})
	)
}
```

Add matching draft hooks using `getFormDraft` and `upsertFormDraft`.

- [ ] **Step 3: Add binary export helper**

Add:

```ts
export async function exportCustomLegalTemplate(input: {
	formId: string
	format: "docx" | "pdf"
	values: Record<string, unknown>
}) {
	const response = await fetch(`${env.NEXT_PUBLIC_API_BASE_URL}/api/v1/legal-templates/forms/${input.formId}/render`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		credentials: "include",
		body: JSON.stringify({ format: input.format, values: input.values }),
	})

	if (!response.ok) {
		throw new Error(await response.text())
	}

	const blob = await response.blob()
	const disposition = response.headers.get("Content-Disposition") ?? ""
	const fileName = disposition.match(/filename="([^"]+)"/)?.[1] ?? `legal-template.${input.format}`
	const url = URL.createObjectURL(blob)
	const link = document.createElement("a")
	link.href = url
	link.download = fileName
	link.click()
	URL.revokeObjectURL(url)
}
```

Import `env` from `@/env`.

- [ ] **Step 4: Verify**

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
pnpm --filter @repo/web typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/legal-templates/api/legal-templates.hooks.ts apps/web/features/legal-templates/components/legal-templates-hub.test.tsx
git commit -m "feat: add legal template field and export hooks"
```

---

### Task 7: Replace the Large Manager with Create and Configure Dialogs

**Files:**
- Modify: `apps/web/features/legal-templates/components/legal-templates-hub.tsx`
- Modify: `apps/web/features/legal-templates/components/enp-template-manager.tsx`
- Create: `apps/web/features/legal-templates/components/legal-form-create-dialog.tsx`
- Create: `apps/web/features/legal-templates/components/legal-template-field-config-dialog.tsx`
- Modify: `apps/web/features/legal-templates/components/legal-templates-hub.test.tsx`

**Interfaces:**
- Consumes: upload hooks from existing feature and Task 6
- Produces: top-right `Create New Legal Form` action
- Produces: field configuration dialog after upload validation

- [ ] **Step 1: Write UI tests**

Add tests:

```ts
it("shows create new legal form as a top-right action", () => {
	render(<LegalTemplatesHub />)
	expect(screen.getByRole("button", { name: /create new legal form/i })).toBeInTheDocument()
})

it("does not render the ENP template manager as a large panel above template cards", () => {
	render(<LegalTemplatesHub />)
	expect(screen.queryByText(/template overrides/i)).not.toBeInTheDocument()
})

it("opens field configuration after a DOCX custom form upload validates", async () => {
	const user = userEvent.setup()
	render(<LegalTemplatesHub />)
	await user.click(screen.getByRole("button", { name: /create new legal form/i }))
	expect(screen.getByRole("dialog")).toBeInTheDocument()
})
```

Run:

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
```

Expected: FAIL until UI is changed.

- [ ] **Step 2: Implement create dialog**

`legal-form-create-dialog.tsx` should:
- Use existing upload helper for legal-template uploads.
- Accept only `.docx` for fillable custom forms.
- Allow form name and optional description.
- Call `createCustomForm`, upload file, `registerUpload`, then `validateUpload`.
- Open `LegalTemplateFieldConfigDialog` with detected placeholders.
- Show a clear validation error when the DOCX has no `{{placeholder_key}}` tags.

- [ ] **Step 3: Implement field config dialog**

`legal-template-field-config-dialog.tsx` should:
- Render one row per placeholder.
- Let ENPs edit `label`, `type`, `required`, `helpText`, and select `options`.
- Use a textarea for select options where one option is entered per line.
- Disable save if a select field has no options.
- Call `useUpsertLegalTemplateFieldsMutation`.

- [ ] **Step 4: Update hub layout**

Move the create action into the top-right area near the page title. Remove the always-visible `EnpTemplateManager` panel from above the cards. Keep custom form cards in the card grid.

- [ ] **Step 5: Verify**

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
pnpm --filter @repo/web typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/features/legal-templates/components/legal-templates-hub.tsx apps/web/features/legal-templates/components/enp-template-manager.tsx apps/web/features/legal-templates/components/legal-form-create-dialog.tsx apps/web/features/legal-templates/components/legal-template-field-config-dialog.tsx apps/web/features/legal-templates/components/legal-templates-hub.test.tsx
git commit -m "feat: add legal form creation dialog"
```

---

### Task 8: Add Replace Template Action Beside Built-in Editor Actions

**Files:**
- Create: `apps/web/features/legal-templates/components/legal-template-replace-button.tsx`
- Modify: all `apps/web/features/legal-templates/components/*-editor.tsx` files that render `Save Draft` and `Export PDF`
- Modify: `apps/web/features/legal-templates/components/legal-templates-hub.test.tsx`

**Interfaces:**
- Consumes: existing upload/register hooks and Task 6 validation hook
- Produces: a shared replacement upload button for built-in legal forms

- [ ] **Step 1: Write UI test**

Add an editor-focused test using a representative built-in template:

```ts
it("shows replace template beside save and export actions for built-in editors", async () => {
	render(<LegalTemplatesHub />)
	await userEvent.click(screen.getByText(/affidavit of loss/i))
	expect(screen.getByRole("button", { name: /save draft/i })).toBeInTheDocument()
	expect(screen.getByRole("button", { name: /replace template/i })).toBeInTheDocument()
	expect(screen.getByRole("button", { name: /export/i })).toBeInTheDocument()
})
```

Run:

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
```

Expected: FAIL until the button is wired.

- [ ] **Step 2: Implement replace button**

`legal-template-replace-button.tsx` should:
- Accept `{ builtInTemplateId: TemplateId; templateName: string }`.
- Open a dialog with DOCX upload.
- Reuse the existing file upload path.
- Register the upload against the built-in template form by passing `builtInTemplateId`.
- Call `validateUpload` after registration.
- Open the field configuration dialog.
- Use compact button styling so it fits beside `Save Draft` and `Export`.

- [ ] **Step 3: Wire every built-in editor**

In each editor action row, place:

```tsx
<LegalTemplateReplaceButton builtInTemplateId="affidavit-of-loss" templateName="Affidavit of Loss" />
```

between the Save Draft and Export buttons. Use the matching built-in template id for each file.

- [ ] **Step 4: Verify**

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
pnpm --filter @repo/web typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/features/legal-templates/components
git commit -m "feat: add built-in legal template replacement action"
```

---

### Task 9: Add Dynamic Custom DOCX Form Editor and Export Format Dialog

**Files:**
- Create: `apps/web/features/legal-templates/components/custom-docx-template-editor.tsx`
- Create: `apps/web/features/legal-templates/components/export-template-dialog.tsx`
- Modify: `apps/web/features/legal-templates/components/legal-templates-hub.tsx`
- Modify: `apps/web/features/legal-templates/components/custom-template-card.tsx`
- Modify: `apps/web/features/legal-templates/components/legal-templates-hub.test.tsx`

**Interfaces:**
- Consumes: fields and draft hooks from Task 6
- Consumes: `exportCustomLegalTemplate()` from Task 6
- Produces: fillable UI for custom DOCX templates and ENP overrides
- Produces: export dialog with radio options for `DOCX` and `PDF`

- [ ] **Step 1: Write UI tests**

Add tests:

```ts
it("renders configured custom DOCX fields when opening a custom form", async () => {
	mockUseLegalTemplateFieldsQuery.mockReturnValue({
		data: [{ key: "client_name", label: "Client name", type: "text", required: true, options: [], helpText: null }],
		isLoading: false,
	})
	render(<LegalTemplatesHub />)
	await userEvent.click(screen.getByText(/custom agreement/i))
	expect(screen.getByLabelText(/client name/i)).toBeInTheDocument()
})

it("opens export dialog with docx and pdf radio options", async () => {
	render(<CustomDocxTemplateEditor formId="form-1" formName="Custom Agreement" />)
	await userEvent.click(screen.getByRole("button", { name: /export/i }))
	expect(screen.getByRole("radio", { name: /docx/i })).toBeInTheDocument()
	expect(screen.getByRole("radio", { name: /pdf/i })).toBeInTheDocument()
})
```

Run:

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
```

Expected: FAIL until components exist.

- [ ] **Step 2: Implement `ExportTemplateDialog`**

Dialog behavior:
- Use a radio group with `DOCX` selected by default and `PDF` as the second option.
- Primary button label is `Export`.
- While exporting, disable both radio options and buttons.
- On submit, call the provided `onExport(format)` callback.
- On success, close the dialog.

- [ ] **Step 3: Implement `CustomDocxTemplateEditor`**

Component behavior:
- Fetch fields by `formId`.
- Fetch draft by `formId`.
- Render inputs by field type:
  - `text`: single-line input
  - `textarea`: textarea
  - `date`: date input
  - `number`: number input
  - `checkbox`: checkbox
  - `select`: select from configured options
- Show required indicators through label text only where existing form style already does this.
- Save Draft calls `useUpsertLegalTemplateFormDraftMutation`.
- Export opens `ExportTemplateDialog`, then calls `exportCustomLegalTemplate({ formId, format, values })`.
- Before export, block when required values are empty and show a toast with the first missing label.

- [ ] **Step 4: Route custom cards to custom editor**

When a custom legal form card is selected, render `CustomDocxTemplateEditor` instead of only opening file access/download. Built-in cards still render their current editor unless the ENP chooses to replace and export through the custom DOCX path.

- [ ] **Step 5: Verify**

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
pnpm --filter @repo/web typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/features/legal-templates/components
git commit -m "feat: add custom docx legal template editor"
```

---

### Task 10: Final Integration and Runtime Verification

**Files:**
- Modify: `docs/superpowers/plans/2026-07-28-docx-legal-template-placeholders.md` only if execution notes need status updates

**Interfaces:**
- Consumes: all previous task outputs
- Produces: verified end-to-end implementation

- [ ] **Step 1: Run package typechecks**

```bash
pnpm --filter @repo/db typecheck
pnpm --filter @repo/contracts typecheck
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/web typecheck
```

Expected: PASS.

- [ ] **Step 2: Run focused tests**

```bash
pnpm --filter @repo/contracts test -- legal-templates.schema.test.ts
pnpm --filter @repo/backend test -- legal-templates docx-template-utils document-conversion
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
```

Expected: PASS.

- [ ] **Step 3: Run formatting guard**

```bash
git diff --check
```

Expected: no whitespace errors.

- [ ] **Step 4: Manual QA**

Run the backend and web app:

```bash
pnpm --filter @repo/backend dev
pnpm --filter @repo/web dev
```

Verify:
- ENP opens Legal Templates.
- Top-right `Create New Legal Form` opens a dialog.
- Uploading a DOCX with `{{client_name}}` and `{{document_date}}` detects both fields.
- Field labels/types can be edited and saved.
- Opening the custom card shows the dynamic fill form.
- Save Draft persists values after reload.
- Export opens a dialog with DOCX and PDF radio options.
- DOCX export downloads a completed DOCX.
- PDF export downloads a completed PDF when LibreOffice is installed.
- If LibreOffice is not installed, PDF export shows the backend `PDF export is unavailable` error without breaking DOCX export.
- Existing built-in templates still open and export their current PDF when no custom DOCX replacement exists.
- Built-in editor action rows show `Save Draft`, `Replace Template`, and `Export`.

- [ ] **Step 5: Commit verification notes if plan was updated**

```bash
git add docs/superpowers/plans/2026-07-28-docx-legal-template-placeholders.md
git commit -m "docs: record docx legal template verification"
```

Only run this commit when the plan file changed during execution.

---

## Risk Notes

- DOCX placeholders can be split across Word XML runs when typed in Microsoft Word with mixed styling. `docxtemplater` handles many cases during rendering, but placeholder extraction must be tested with real uploaded templates before relying on split-run detection.
- PDF export without Adobe requires a converter. LibreOffice headless is the practical open-source path, so deployment images must include LibreOffice or PDF export must return a clear unavailable error.
- Uploaded PDFs are not fillable in this phase. They can stay as private stored templates/downloads, but custom fill + DOCX/PDF export requires DOCX input.
- The existing built-in template editors are duplicated; wiring `Replace Template` into all editors is mechanical and should be reviewed for missed files.

## Execution Order

1. Database schema and migration.
2. Contracts.
3. DOCX utility and backend dependency.
4. Backend validation, field config, and custom drafts.
5. Backend DOCX/PDF render endpoint.
6. Frontend hooks and export helper.
7. Create/configure dialogs.
8. Built-in replace buttons.
9. Dynamic custom DOCX editor and export format dialog.
10. Final verification and manual QA.
