import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * BEN-5 — FR-DOC-03, NFR-OFF-02.
 *
 * Source-contract tests, in the repo's established shape. Each property here is one a
 * later edit could quietly remove, and each of them is the difference between a resumed
 * upload and a corrupted document.
 */
describe("BEN-5 resumable uploads", () => {
	const service = readFileSync(path.join(__dirname, "resumable-uploads.service.ts"), "utf8")
	const controller = readFileSync(path.join(__dirname, "files.controller.ts"), "utf8")
	const appConfig = readFileSync(
		path.join(__dirname, "../../../config/app.config.ts"),
		"utf8"
	)
	const cron = readFileSync(path.join(__dirname, "abandoned-uploads.cron.ts"), "utf8")
	const dbSchema = readFileSync(
		path.join(__dirname, "../../../../../../packages/db/src/schema.ts"),
		"utf8"
	)

	describe("only the missing bytes are sent", () => {
		it("the server publishes the offset a client resumes from", () => {
			expect(controller).toContain('@Get("uploads/:id")')
			expect(service).toContain("receivedBytes: session.receivedBytes")
		})

		it("an offset that does not continue the upload is refused", () => {
			// A client that could assert its own offset could assert one past a gap, and the
			// assembled file would be quietly wrong — which for a notarised instrument is
			// the worst kind of wrong.
			expect(service).toContain("offset !== session.receivedBytes")
			expect(service).toContain("does not continue this upload")
		})

		it("the count comes from the file on disk, not from arithmetic", () => {
			// The number that matters is the one the next chunk will be appended after.
			expect(service).toContain("const written = await stat(session.tempPath)")
			expect(service).toContain("const receivedBytes = written.size")
		})

		it("a chunk that would exceed the declared total is refused, not truncated", () => {
			// Silently keeping the first part would produce a file nobody can account for.
			expect(service).toContain("would exceed the declared total")
		})
	})

	describe("the assembled file is identical to a single-shot upload", () => {
		it("completion goes through the same upload path", () => {
			// Same MIME checks, same size limits, same storage-key derivation, same
			// virus-scan job. Two upload paths with two sets of rules is how one of them
			// ends up accepting what the other rejects.
			expect(service).toContain("this.files.uploadOpenDocumentForClient")
			expect(service).toContain("as Express.Multer.File")
		})

		it("a short upload is refused rather than notarised", () => {
			expect(service).toContain("written.size !== session.totalBytes")
			expect(service).toContain("Upload is incomplete")
		})

		it("completing twice returns the same file object", () => {
			// A retried completion must not build a second file from a fragment that has
			// since been deleted.
			expect(service).toContain("if (session.completedFileObjectId)")
			expect(service).toContain("fileObjectId: session.completedFileObjectId")
		})

		it("the answer names the type the file was stored as", () => {
			// `WN-222` — a Word document is converted to PDF on the way in, so the type the
			// client sent and the type the notary opens are different files. Without this the
			// reply carried only an id and no client could tell the two apart.
			expect(service).toContain("mimeType")
		})

		it("a repeated completion reads the mime from the stored row, not the session", () => {
			// `session.mime` is what the client declared before sending; `fileObjects.mime` is
			// what was stored after conversion. For a converted document those disagree, and
			// answering with the declared one would tell a retrying client its `.docx` is
			// still a `.docx`.
			expect(service).toContain("select({ mime: fileObjects.mime })")
			expect(service).toContain("mimeType: stored?.mime ?? session.mime")
		})
	})

	describe("fragments do not outlive their usefulness", () => {
		it("abandoned sessions are purged on a schedule", () => {
			// A part-sent document is still the user's data sitting on a disk.
			expect(service).toContain("purgeAbandoned")
			expect(service).toContain("abandonedAfterMs")
			expect(cron).toContain("CronExpression.EVERY_HOUR")
			expect(cron).toContain("cron:abandoned-uploads")
		})

		it("the purge continues past a fragment it cannot delete", () => {
			// Stopping at the first would leave every later one behind too.
			expect(service).toContain("unlink(session.tempPath).catch(() => undefined)")
		})

		it("the sweep can find them by age", () => {
			expect(dbSchema).toContain('index("upload_sessions_updated_idx")')
		})
	})

	describe("a chunk is raw bytes, and only on this route", () => {
		it("the raw parser is scoped to the chunk path", () => {
			// express.raw on the whole app would break every other route.
			expect(appConfig).toContain("CHUNK_UPLOAD_PATTERN")
			expect(appConfig).toContain('req.method === "PATCH"')
			expect(appConfig).toContain("express.raw")
		})

		it("the chunk limit is far below the whole-file ceiling", () => {
			// The point of chunking is that no single request has to succeed in one go on a
			// bad connection.
			expect(appConfig).toContain('limit: "16mb"')
		})
	})

	describe("a session belongs to one user", () => {
		it("someone else's is not found, not forbidden", () => {
			// "Forbidden" would confirm the id exists.
			expect(service).toContain("eq(uploadSessions.userId, userId)")
			expect(service).toContain('NotFoundException("Upload session was not found")')
		})

		it("the whole-file ceiling is checked before any bytes are accepted", () => {
			// Rather than after a user has spent their data allowance on it.
			expect(controller).toContain("totalBytes > uploadLimitsBytes")
		})
	})
})
