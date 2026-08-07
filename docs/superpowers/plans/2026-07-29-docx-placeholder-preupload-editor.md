# DOCX Placeholder Pre-Upload Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let ENPs add DOCX placeholder tokens in the platform before uploading a custom legal form or built-in template override.

**Architecture:** Add a browser-side preparation layer in `apps/web/features/legal-templates`. A reusable dialog extracts DOCX text, allows placeholder insertion, produces a prepared DOCX `File`, and hands it back to the existing upload/validate/configure flows.

**Tech Stack:** Next.js client components, React 19, TypeScript, Vitest, Testing Library, `mammoth`, browser `Blob`/`File` APIs.

## Global Constraints

- Use `pnpm`.
- Keep code inside `apps/web/features/legal-templates`.
- Do not add database schema or contract changes for this first version.
- Do not create barrel files in `apps/`.
- Co-locate types with implementation.
- Keep the existing backend validation and field configuration flow as the source of truth.

---

## File Structure

- Create `apps/web/features/legal-templates/lib/docx-placeholder-editor.ts`: pure utilities for DOCX text extraction, placeholder validation/detection, XML escaping, and simple DOCX file generation.
- Create `apps/web/features/legal-templates/lib/docx-placeholder-editor.test.ts`: focused utility tests.
- Create `apps/web/features/legal-templates/components/docx-placeholder-prep-dialog.tsx`: reusable preparation dialog.
- Create `apps/web/features/legal-templates/components/docx-placeholder-prep-dialog.test.tsx`: component tests for insertion and confirm behavior.
- Modify `apps/web/features/legal-templates/components/legal-form-create-dialog.tsx`: prepare selected DOCX before custom-form upload.
- Modify `apps/web/features/legal-templates/components/legal-template-replace-button.tsx`: prepare selected DOCX before built-in replacement upload.
- Modify `apps/web/features/legal-templates/components/legal-templates-hub.test.tsx`: update upload-flow tests to expect prepared files and blocked unprepared submission.

---

### Task 1: DOCX Placeholder Utility

**Files:**
- Create: `apps/web/features/legal-templates/lib/docx-placeholder-editor.ts`
- Create: `apps/web/features/legal-templates/lib/docx-placeholder-editor.test.ts`

**Interfaces:**
- Produces: `PLACEHOLDER_KEY_PATTERN: RegExp`
- Produces: `detectPlaceholderKeys(text: string): string[]`
- Produces: `isValidPlaceholderKey(key: string): boolean`
- Produces: `placeholderToken(key: string): string`
- Produces: `extractDocxText(file: File): Promise<string>`
- Produces: `createPreparedDocxFile(input: { sourceFile: File; text: string }): Promise<File>`

- [ ] **Step 1: Write failing utility tests**

Add `apps/web/features/legal-templates/lib/docx-placeholder-editor.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest"

import {
	createPreparedDocxFile,
	detectPlaceholderKeys,
	extractDocxText,
	isValidPlaceholderKey,
	placeholderToken,
} from "./docx-placeholder-editor"

vi.mock("mammoth", () => ({
	default: {
		extractRawText: vi.fn().mockResolvedValue({ value: "Hello {{client_name}}" }),
	},
}))

describe("docx-placeholder-editor", () => {
	it("validates placeholder keys with the backend-compatible shape", () => {
		expect(isValidPlaceholderKey("client_name")).toBe(true)
		expect(isValidPlaceholderKey("client1")).toBe(true)
		expect(isValidPlaceholderKey("1client")).toBe(false)
		expect(isValidPlaceholderKey("client-name")).toBe(false)
		expect(isValidPlaceholderKey("")).toBe(false)
	})

	it("detects unique placeholder keys in document text", () => {
		expect(
			detectPlaceholderKeys("{{client_name}} and {{ amount_1 }} and {{client_name}}")
		).toEqual(["client_name", "amount_1"])
	})

	it("formats placeholder tokens", () => {
		expect(placeholderToken("client_name")).toBe("{{client_name}}")
	})

	it("extracts DOCX text through mammoth", async () => {
		const file = new File(["docx"], "template.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		await expect(extractDocxText(file)).resolves.toBe("Hello {{client_name}}")
	})

	it("creates a prepared DOCX file that preserves placeholder text", async () => {
		const sourceFile = new File(["docx"], "Client Intake.docx", {
			type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
		})

		const prepared = await createPreparedDocxFile({
			sourceFile,
			text: "Hello {{client_name}}\nSecond paragraph",
		})

		expect(prepared.name).toBe("Client Intake-prepared.docx")
		expect(prepared.type).toBe(
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document"
		)
		expect(await prepared.text()).toContain("{{client_name}}")
	})
})
```

- [ ] **Step 2: Run tests to verify RED**

Run: `pnpm --filter @repo/web test -- docx-placeholder-editor.test.ts`

Expected: FAIL because `docx-placeholder-editor.ts` does not exist.

- [ ] **Step 3: Implement utility**

Create `apps/web/features/legal-templates/lib/docx-placeholder-editor.ts` with:

```ts
const DOCX_CONTENT_TYPE =
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document"

export const PLACEHOLDER_KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,79}$/

export function isValidPlaceholderKey(key: string) {
	return PLACEHOLDER_KEY_PATTERN.test(key.trim())
}

export function placeholderToken(key: string) {
	return `{{${key.trim()}}}`
}

export function detectPlaceholderKeys(text: string) {
	const keys = new Set<string>()
	for (const match of text.matchAll(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,79})\s*\}\}/g)) {
		keys.add(match[1])
	}
	return [...keys]
}

export async function extractDocxText(file: File) {
	const mammoth = await import("mammoth")
	const result = await mammoth.default.extractRawText({ arrayBuffer: await file.arrayBuffer() })
	return result.value.trim()
}

function escapeXml(value: string) {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;")
}

function createDocumentXml(text: string) {
	const paragraphs = text
		.split(/\r?\n/)
		.map(line => line.trim())
		.filter(Boolean)
		.map(line => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`)
		.join("")
	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`
}

export async function createPreparedDocxFile({
	sourceFile,
	text,
}: {
	sourceFile: File
	text: string
}) {
	const { default: PizZip } = await import("pizzip")
	const zip = new PizZip()
	zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)
	zip.folder("_rels")?.file(".rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
	zip.folder("word")?.file("document.xml", createDocumentXml(text))
	const blob = zip.generate({ type: "blob", mimeType: DOCX_CONTENT_TYPE })
	const baseName = sourceFile.name.replace(/\.docx$/i, "")
	return new File([blob], `${baseName}-prepared.docx`, { type: DOCX_CONTENT_TYPE })
}
```

- [ ] **Step 4: Add web dependency for DOCX generation if needed**

If `apps/web/package.json` does not include `pizzip`, add it with:

Run: `pnpm --filter @repo/web add pizzip`

Expected: `apps/web/package.json` includes `"pizzip"` and lockfile is updated.

- [ ] **Step 5: Verify GREEN and commit**

Run: `pnpm --filter @repo/web test -- docx-placeholder-editor.test.ts`

Expected: PASS.

Commit:

```bash
git add apps/web/package.json pnpm-lock.yaml apps/web/features/legal-templates/lib/docx-placeholder-editor.ts apps/web/features/legal-templates/lib/docx-placeholder-editor.test.ts
git commit -m "feat: add docx placeholder preparation utilities"
```

---

### Task 2: Reusable Preparation Dialog

**Files:**
- Create: `apps/web/features/legal-templates/components/docx-placeholder-prep-dialog.tsx`
- Create: `apps/web/features/legal-templates/components/docx-placeholder-prep-dialog.test.tsx`

**Interfaces:**
- Consumes: utilities from Task 1.
- Produces: `DocxPlaceholderPrepDialog(props: { open: boolean; file: File | null; onPrepared: (file: File) => void; onCancel: () => void }): JSX.Element`

- [ ] **Step 1: Write failing component tests**

Add tests that:

- Mock `extractDocxText` to return `Client:`.
- Mock `createPreparedDocxFile` to return `new File(["prepared {{client_name}}"], "prepared.docx", { type: DOCX_CONTENT_TYPE })`.
- Render the dialog with a DOCX file.
- Type `client_name` into the placeholder input.
- Click `Insert placeholder`.
- Assert `{{client_name}}` appears in the textarea and detected list.
- Click `Use prepared DOCX`.
- Assert `onPrepared` receives the prepared file.
- Render the dialog with no placeholder in text and assert confirm shows an alert and does not call `onPrepared`.

Run: `pnpm --filter @repo/web test -- docx-placeholder-prep-dialog.test.tsx`

Expected: FAIL because the component does not exist.

- [ ] **Step 2: Implement dialog**

Create a client component that:

- Loads text in `useEffect` when `open && file`.
- Uses shadcn `Dialog`, `Textarea`, `Input`, `Button`, and `Label`.
- Maintains `text`, `placeholderKey`, `error`, and `isPreparing`.
- Inserts tokens at the current textarea cursor if possible, otherwise appends a new line.
- Uses `detectPlaceholderKeys(text)` for the detected list.
- Disables confirm until extracted text is loaded.
- On confirm, requires at least one detected placeholder, then calls `createPreparedDocxFile`.

- [ ] **Step 3: Verify GREEN and commit**

Run: `pnpm --filter @repo/web test -- docx-placeholder-prep-dialog.test.tsx`

Expected: PASS.

Commit:

```bash
git add apps/web/features/legal-templates/components/docx-placeholder-prep-dialog.tsx apps/web/features/legal-templates/components/docx-placeholder-prep-dialog.test.tsx
git commit -m "feat: add docx placeholder prep dialog"
```

---

### Task 3: Integrate Preparation Into Upload Flows

**Files:**
- Modify: `apps/web/features/legal-templates/components/legal-form-create-dialog.tsx`
- Modify: `apps/web/features/legal-templates/components/legal-template-replace-button.tsx`
- Modify: `apps/web/features/legal-templates/components/legal-templates-hub.test.tsx`

**Interfaces:**
- Consumes: `DocxPlaceholderPrepDialog` from Task 2.
- Produces: both upload flows upload the prepared `File` returned by the prep dialog.

- [ ] **Step 1: Write failing flow tests**

In `legal-templates-hub.test.tsx`, update existing custom form and replacement upload tests so they:

- Select a DOCX file.
- See the `Prepare DOCX Placeholders` dialog.
- Insert `client_name`.
- Click `Use prepared DOCX`.
- Submit the original create/replace dialog.
- Assert `uploadLegalTemplateFileMock` receives a file named with `-prepared.docx`.

Add a test for each flow that selects a DOCX and attempts submit before preparation, expecting `uploadLegalTemplateFileMock` not to be called.

Run: `pnpm --filter @repo/web test -- legal-templates-hub.test.tsx`

Expected: FAIL because upload still uses the raw file and no prep dialog exists in these flows.

- [ ] **Step 2: Modify `LegalFormCreateDialog`**

Add state:

```ts
const [sourceFile, setSourceFile] = React.useState<File | null>(null)
const [preparedFile, setPreparedFile] = React.useState<File | null>(null)
const [prepOpen, setPrepOpen] = React.useState(false)
```

On DOCX selection:

- set `sourceFile`
- clear `preparedFile`
- open prep dialog

On submit:

- require `preparedFile`
- upload `preparedFile`
- use `preparedFile.name`, `preparedFile.type`, and `preparedFile.size`

Render `DocxPlaceholderPrepDialog` with `file={sourceFile}` and `onPrepared={file => { setPreparedFile(file); setPrepOpen(false) }}`.

- [ ] **Step 3: Modify `LegalTemplateReplaceButton`**

Apply the same state and submit rules as `LegalFormCreateDialog`.

- [ ] **Step 4: Verify GREEN and commit**

Run:

```bash
pnpm --filter @repo/web test -- legal-templates-hub.test.tsx
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web exec prettier --check features/legal-templates/lib/docx-placeholder-editor.ts features/legal-templates/lib/docx-placeholder-editor.test.ts features/legal-templates/components/docx-placeholder-prep-dialog.tsx features/legal-templates/components/docx-placeholder-prep-dialog.test.tsx features/legal-templates/components/legal-form-create-dialog.tsx features/legal-templates/components/legal-template-replace-button.tsx features/legal-templates/components/legal-templates-hub.test.tsx
git diff --check
```

Expected: all pass.

Commit:

```bash
git add apps/web/features/legal-templates/components/legal-form-create-dialog.tsx apps/web/features/legal-templates/components/legal-template-replace-button.tsx apps/web/features/legal-templates/components/legal-templates-hub.test.tsx
git commit -m "feat: require docx placeholder prep before template upload"
```

---

## Final Verification

- [ ] Run `pnpm --filter @repo/web test -- legal-templates-hub.test.tsx docx-placeholder-editor.test.ts docx-placeholder-prep-dialog.test.tsx`
- [ ] Run `pnpm --filter @repo/web typecheck`
- [ ] Run `pnpm --filter @repo/web exec prettier --check features/legal-templates/lib/docx-placeholder-editor.ts features/legal-templates/lib/docx-placeholder-editor.test.ts features/legal-templates/components/docx-placeholder-prep-dialog.tsx features/legal-templates/components/docx-placeholder-prep-dialog.test.tsx features/legal-templates/components/legal-form-create-dialog.tsx features/legal-templates/components/legal-template-replace-button.tsx features/legal-templates/components/legal-templates-hub.test.tsx`
- [ ] Run `git diff --check`
- [ ] Confirm `git status --short` is clean after final commits.
