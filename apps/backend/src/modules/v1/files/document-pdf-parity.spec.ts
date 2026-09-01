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
			expect(service).toContain("file: await this.asPdfIfWord(args.file)")
		})
	})

	describe("what is converted, and what is deliberately not", () => {
		it("only the DOCX mime is converted", () => {
			expect(service).toContain("if (file.mimetype !== DOCX_MIME) return file")
			expect(service).toContain(
				'"application/vnd.openxmlformats-officedocument.wordprocessingml.document"'
			)
		})

		it("images are left alone, because HEIC cannot be embedded", () => {
			// The browser converts JPEG and PNG, but never receives HEIC. Mobile's camera
			// produces it and pdf-lib cannot embed it, so converting only the formats that
			// convert would leave iOS captures as the single unconverted case.
			expect(service).not.toContain("isImageMime(file.mimetype)")
			expect(buckets).toContain("isImageMime")
		})

		it("a failed conversion stores the original rather than refusing the upload", () => {
			// A valid document reaching the notary as a .docx — which the bucket accepts —
			// beats refusing a file that is perfectly good.
			expect(service).toMatch(/} catch \{\s*return file\s*\}/)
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
