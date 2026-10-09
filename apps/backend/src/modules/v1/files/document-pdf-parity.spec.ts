import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * `WN-172` — the same document arrived as a PDF from the browser and a `.docx` from the
 * phone.
 *
 * `apps/web/features/appointments/lib/convert-file-to-pdf.ts` converts Word and images in
 * the browser "so the API only receives application/pdf". The mobile client sends the file
 * it was given. Nothing errored — the bucket accepts both — so the divergence was invisible
 * until someone compared what was stored.
 *
 * Source-contract tests, in this module's established shape: each property is one a later
 * edit could quietly remove, and the loss would again be silent.
 */
describe("WIR-12 — a Word document is stored as a PDF, whichever client sent it", () => {
	const dir = __dirname
	const service = readFileSync(path.join(dir, "files.service.ts"), "utf8")
	const controller = readFileSync(path.join(dir, "files.controller.ts"), "utf8")
	const resumable = readFileSync(path.join(dir, "resumable-uploads.service.ts"), "utf8")
	const buckets = readFileSync(path.join(dir, "file-buckets.ts"), "utf8")

	describe("both upload routes converge, so one conversion covers both", () => {
		it("the single-shot route stores through uploadOpenDocumentForClient", () => {
			expect(controller).toContain('@Post("for-open-upload")')
			expect(controller).toContain("uploadOpenDocumentForClient")
		})

		it("the resumable route's completion stores through the same method", () => {
			// If this ever stops being true, conversion silently stops applying to the
			// route the mobile app actually uses — which is the resumable one.
			expect(resumable).toContain("this.files.uploadOpenDocumentForClient")
		})

		it("that method converts before it stores", () => {
			expect(service).toContain("file: await this.asPdfIfConvertible(args.file)")
		})
	})

	describe("what is converted, and what is deliberately not", () => {
		it("both Word formats are converted, including the legacy .doc", () => {
			// The legacy format is the one clients actually arrive with, and the one
			// mammoth — and so the browser's own converter — cannot read at all.
			expect(service).toContain('"application/msword"')
			expect(service).toContain(
				'"application/vnd.openxmlformats-officedocument.wordprocessingml.document"'
			)
			expect(service).toContain("if (!CONVERTIBLE_MIMES.has(file.mimetype.toLowerCase())) return file")
		})

		it("a photographed page is converted too, not just a Word file", () => {
			// FR-DOC-02's first upload route is "photograph paper pages", and the picker
			// offers it first — but the image stayed an image, and
			// `createProjectUuidFromPdfFile` refuses anything that is not a PDF with
			// "Signing requires a PDF". The app's most prominent way to bring a document in
			// produced one that could not be notarised.
			for (const mime of ['"image/jpeg"', '"image/png"']) {
				expect(service).toContain(mime)
			}
		})

		it("does not claim formats LibreOffice cannot read", () => {
			// HEIC is the one to get wrong: iOS names it, and listing it would swap a stored
			// HEIC for a failed conversion and the same stored HEIC. The picker re-encodes to
			// JPEG on the way out, so the camera path never produces one.
			expect(service).not.toContain('"image/heic"')
			expect(service).not.toContain('"image/heif"')
		})

		it("conversion is LibreOffice, never a text extractor", () => {
			// mammoth.extractRawText redrawn as plain Times Roman discards bold, tables,
			// images, signature blocks and layout. For a notarisation product that is a
			// summary, not a conversion — and it is worse than not converting, because it
			// succeeds (`WN-173`).
			expect(service).toContain("/forms/libreoffice/convert")
			// The *import*, not the word: the doc comment names the rejected approach on
			// purpose, so that a later reader knows it was tried and why it was wrong.
			expect(service).not.toContain(
				'from "@/modules/v1/legal-templates/docx-buffer-to-pdf"'
			)
		})

		it("no converter means the original is stored, not a flattened one", () => {
			expect(service).toContain("if (!converter) return file")
		})

		it("the wait for a conversion is bounded", () => {
			expect(service).toContain("AbortSignal.timeout(CONVERT_TIMEOUT_MS)")
		})

		it("image conversion is explicit, not delegated to the compression image path", () => {
			// The converter allow-list decides which images become PDFs. This keeps HEIC/HEIF
			// out of the conversion path instead of handing every image MIME to Gotenberg.
			expect(service).not.toContain("isImageMime(file.mimetype)")
			expect(buckets).toContain("isImageMime")
		})

		it("a failed conversion stores the original rather than refusing the upload", () => {
			// A valid document reaching the notary as a .docx — which the bucket accepts —
			// beats refusing a file that is perfectly good.
			expect(service).toMatch(/} catch \(error: unknown\) \{[\s\S]*?return file\s*\}/)
		})

		it("it says so, whichever way it goes", () => {
			// A conversion that succeeds silently and one that fails silently look identical
			// from outside, and "why is the notary looking at a .docx?" then has no answer
			// anywhere (`WN-177`).
			expect(service).toContain("Converted ${file.mimetype} to application/pdf")
			expect(service).toContain("Storing ${file.mimetype} unconverted")
			expect(service).toContain("DOCUMENT_CONVERTER_URL is not set")
		})
	})

	describe("the temporary file is not left behind", () => {
		it("the original is unlinked once the PDF replaces it", () => {
			// uploadMultipart unlinks the path it is handed, which after conversion is the
			// PDF — so the source .docx would accumulate in the temp directory.
			expect(service).toContain("await unlink(file.path).catch(() => undefined)")
		})
	})
})
