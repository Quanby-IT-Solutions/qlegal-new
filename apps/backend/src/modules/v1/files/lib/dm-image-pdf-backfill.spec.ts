import { Readable } from "node:stream"

import {
	BACKFILL_CANDIDATES_SQL,
	isBackfillCandidate,
	restorableSidecarMime,
	runDmImagePdfBackfill,
	sidecarKeyFor,
	type BackfillPlan,
	type BackfillRow,
} from "./dm-image-pdf-backfill"

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6])
const PDF = Buffer.from("%PDF-1.7 recompressed", "latin1")

const row = (over: Partial<BackfillRow> = {}): BackfillRow => ({
	id: "f1",
	bucket: "qlegal-documents",
	s3Key: "QuanbyLegal/Firm/Person/documents/sub/f1/photo.pdf",
	mime: "application/pdf",
	purpose: "dm_attachment",
	deletedAt: null,
	...over,
})

describe("dm image→PDF backfill selection (T-013)", () => {
	it("selects only live QChat rows stored as PDF that aren't already restored", () => {
		expect(isBackfillCandidate(row())).toBe(true)
		expect(isBackfillCandidate(row({ mime: " Application/PDF " }))).toBe(true)
		expect(isBackfillCandidate(row({ purpose: "appointment_attachment" }))).toBe(false)
		expect(isBackfillCandidate(row({ purpose: "qs_original" }))).toBe(false)
		expect(isBackfillCandidate(row({ mime: "image/png" }))).toBe(false)
		expect(isBackfillCandidate(row({ deletedAt: new Date() }))).toBe(false)
		expect(isBackfillCandidate(row({ s3Key: "a/b/photo.pdf.original" }))).toBe(false)
	})

	it("keeps the SQL in step with the predicate", () => {
		const sql = BACKFILL_CANDIDATES_SQL.replace(/\s+/g, " ")
		expect(sql).toContain("purpose = 'dm_attachment'")
		expect(sql).toContain("lower(trim(mime)) = 'application/pdf'")
		expect(sql).toContain("deleted_at IS NULL")
		expect(sql).toContain("s3_key NOT LIKE '%.original'")
	})

	it("restores only JPEG/PNG sidecars", () => {
		expect(sidecarKeyFor("a/photo.pdf")).toBe("a/photo.pdf.original")
		expect(restorableSidecarMime(PNG)).toBe("image/png")
		expect(restorableSidecarMime(JPEG)).toBe("image/jpeg")
		expect(restorableSidecarMime(PDF)).toBeNull()
		expect(restorableSidecarMime(Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1"))).toBeNull()
		expect(restorableSidecarMime(Buffer.from("<svg>", "latin1"))).toBeNull()
	})
})

describe("runDmImagePdfBackfill (T-013)", () => {
	function harness(objects: Record<string, Buffer>, rows: BackfillRow[], apply: boolean) {
		const applied: BackfillPlan[] = []
		const restored = new Set<string>()
		const lines: string[] = []
		const deps = {
			apply,
			log: (line: string) => lines.push(line),
			listCandidates: async () => rows.filter(r => !restored.has(r.id)),
			readObject: async (_bucket: string, key: string) =>
				objects[key] ? Readable.from([objects[key]]) : null,
			applyPlan: async (plan: BackfillPlan) => {
				if (restored.has(plan.id)) return false
				restored.add(plan.id)
				applied.push(plan)
				return true
			},
		}
		return { deps, applied, lines }
	}

	const base = "QuanbyLegal/Firm/Person/documents/sub"
	const rows = [
		row({ id: "png", s3Key: `${base}/png/photo.pdf` }),
		row({ id: "jpg", s3Key: `${base}/jpg/id.pdf` }),
		row({ id: "nosidecar", s3Key: `${base}/nosidecar/scan.pdf` }),
		row({ id: "realpdf", s3Key: `${base}/realpdf/brief.pdf` }),
		row({ id: "other", purpose: "appointment_attachment", s3Key: `${base}/other/x.pdf` }),
	]
	const objects = {
		[`${base}/png/photo.pdf.original`]: PNG,
		[`${base}/jpg/id.pdf.original`]: JPEG,
		[`${base}/realpdf/brief.pdf.original`]: PDF,
	}

	it("dry run counts and changes nothing", async () => {
		const { deps, applied, lines } = harness(objects, rows, false)
		const counts = await runDmImagePdfBackfill(deps)
		expect(counts).toEqual({
			scanned: 5,
			candidates: 4,
			restorable: 2,
			noSidecar: 1,
			sidecarNotImage: 1,
			applied: 0,
			failed: 0,
		})
		expect(applied).toEqual([])
		expect(lines).toContain(`would_restore id=png mime=image/png bytes=${PNG.length}`)
	})

	it("--apply points each row at its sidecar with the sniffed type, and is idempotent", async () => {
		const { deps, applied } = harness(objects, rows, true)
		const first = await runDmImagePdfBackfill(deps)
		expect(first.applied).toBe(2)
		expect(applied).toEqual([
			expect.objectContaining({
				id: "png",
				fromKey: `${base}/png/photo.pdf`,
				toKey: `${base}/png/photo.pdf.original`,
				mime: "image/png",
				sizeBytes: PNG.length,
				sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
			}),
			expect.objectContaining({
				id: "jpg",
				mime: "image/jpeg",
				toKey: `${base}/jpg/id.pdf.original`,
			}),
		])
		const second = await runDmImagePdfBackfill(deps)
		expect(second.applied).toBe(0)
		expect(second.restorable).toBe(0)
		expect(applied).toHaveLength(2)
	})

	it("counts a storage error as failed and carries on", async () => {
		const { deps } = harness(objects, rows, true)
		const readObject = deps.readObject
		deps.readObject = async (bucket, key) => {
			if (key.includes("/png/")) throw new Error("storage timeout")
			return readObject(bucket, key)
		}
		const counts = await runDmImagePdfBackfill(deps)
		expect(counts.failed).toBe(1)
		expect(counts.applied).toBe(1)
	})
})
