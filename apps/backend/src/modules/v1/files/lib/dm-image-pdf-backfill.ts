/**
 * T-013 backfill: QChat photos the compression agent turned into PDFs.
 *
 * Before T-013, a `dm_attachment` JPEG/PNG of 100KB or more was stored as a single-page PDF
 * (`mime = application/pdf`) and the untouched upload was kept beside it at `${s3Key}.original`.
 * This finds those rows and points them back at the original.
 *
 * Restore choice: the row's `s3_key` is switched to the sidecar key (`…/photo.pdf.original`).
 * Nothing in storage is written, copied or deleted, so a run can't lose bytes, and undoing it is
 * one UPDATE (drop the `.original` suffix and set `mime` back to `application/pdf`). Copying the
 * sidecar over the PDF would also work but overwrites the only copy of the converted file.
 * The download name follows the key and type (`downloadFileName`: `.original` is dropped and the
 * extension comes from the MIME, so `photo.pdf.original` + `image/png` downloads as `photo.png`).
 *
 * The restored bytes were never virus-scanned (the scan ran on the PDF), so the row goes back to
 * `virus_scan_status = 'pending'` and its scan job is queued again.
 *
 * Idempotent: a restored row is no longer `application/pdf`, and the UPDATE is guarded on the old
 * key and MIME, so a second run (or two at once) changes nothing.
 */
import { createHash } from "node:crypto"
import type { Readable } from "node:stream"

import type { QlegalFileBucket } from "../file-buckets"
import { sniffDocumentMime } from "../sniff-upload-mime"

export const SIDECAR_SUFFIX = ".original"

export type BackfillRow = {
	id: string
	bucket: string
	s3Key: string
	mime: string
	purpose: string
	deletedAt: Date | null
}

export type BackfillPlan = {
	id: string
	bucket: string
	fromKey: string
	toKey: string
	mime: "image/png" | "image/jpeg"
	sizeBytes: number
	sha256: string
}

export type BackfillCounts = {
	scanned: number
	candidates: number
	restorable: number
	noSidecar: number
	sidecarNotImage: number
	applied: number
	failed: number
}

/** The rows a run looks at; the SQL in the script selects the same thing. */
export function isBackfillCandidate(row: BackfillRow): boolean {
	return (
		row.purpose === "dm_attachment" &&
		row.mime.trim().toLowerCase() === "application/pdf" &&
		row.deletedAt === null &&
		!row.s3Key.endsWith(SIDECAR_SUFFIX)
	)
}

export function sidecarKeyFor(s3Key: string): string {
	return `${s3Key}${SIDECAR_SUFFIX}`
}

/**
 * The agent only ever converted JPEG and PNG, so only those are restored. A PDF sidecar (a real
 * PDF the agent recompressed) or anything else is left alone.
 */
export function restorableSidecarMime(head: Uint8Array): BackfillPlan["mime"] | null {
	const sniffed = sniffDocumentMime(head)
	return sniffed === "image/png" || sniffed === "image/jpeg" ? sniffed : null
}

async function readAll(stream: Readable): Promise<Buffer> {
	const chunks: Buffer[] = []
	for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
	return Buffer.concat(chunks)
}

export type BackfillDeps = {
	listCandidates: () => Promise<BackfillRow[]>
	/** Null when the object is missing (the adapter's not-found error). */
	readObject: (bucket: QlegalFileBucket, key: string) => Promise<Readable | null>
	/** Applies one plan; resolves false when the guarded UPDATE matched nothing. */
	applyPlan: (plan: BackfillPlan) => Promise<boolean>
	apply: boolean
	log: (line: string) => void
}

export async function runDmImagePdfBackfill(deps: BackfillDeps): Promise<BackfillCounts> {
	const counts: BackfillCounts = {
		scanned: 0,
		candidates: 0,
		restorable: 0,
		noSidecar: 0,
		sidecarNotImage: 0,
		applied: 0,
		failed: 0,
	}
	const rows = await deps.listCandidates()
	for (const row of rows) {
		counts.scanned++
		if (!isBackfillCandidate(row)) continue
		counts.candidates++
		const toKey = sidecarKeyFor(row.s3Key)
		try {
			const stream = await deps.readObject(row.bucket as QlegalFileBucket, toKey)
			if (!stream) {
				counts.noSidecar++
				deps.log(`skip no_sidecar id=${row.id}`)
				continue
			}
			const bytes = await readAll(stream)
			const mime = restorableSidecarMime(bytes.subarray(0, 16))
			if (!mime) {
				counts.sidecarNotImage++
				deps.log(`skip sidecar_not_image id=${row.id}`)
				continue
			}
			counts.restorable++
			const plan: BackfillPlan = {
				id: row.id,
				bucket: row.bucket,
				fromKey: row.s3Key,
				toKey,
				mime,
				sizeBytes: bytes.length,
				sha256: createHash("sha256").update(bytes).digest("hex"),
			}
			if (!deps.apply) {
				deps.log(`would_restore id=${row.id} mime=${mime} bytes=${plan.sizeBytes}`)
				continue
			}
			if (await deps.applyPlan(plan)) {
				counts.applied++
				deps.log(`restored id=${row.id} mime=${mime} bytes=${plan.sizeBytes}`)
			} else {
				deps.log(`skip changed_since_read id=${row.id}`)
			}
		} catch (error) {
			counts.failed++
			deps.log(`failed id=${row.id}: ${error instanceof Error ? error.message : String(error)}`)
		}
	}
	return counts
}

/** Candidate rows (keep in step with `isBackfillCandidate`). */
export const BACKFILL_CANDIDATES_SQL = `
	SELECT id, bucket, s3_key AS "s3Key", mime, purpose, deleted_at AS "deletedAt"
	FROM file_objects
	WHERE purpose = 'dm_attachment'
	  AND lower(trim(mime)) = 'application/pdf'
	  AND deleted_at IS NULL
	  AND s3_key NOT LIKE '%.original'
	ORDER BY created_at ASC
	LIMIT $1
`

/** Guarded on the old key and MIME, so a re-run or a concurrent run updates nothing. */
export const BACKFILL_UPDATE_SQL = `
	UPDATE file_objects
	SET s3_key = $2, mime = $3, size_bytes = $4, sha256 = $5, virus_scan_status = 'pending'
	WHERE id = $1 AND s3_key = $6 AND lower(trim(mime)) = 'application/pdf' AND deleted_at IS NULL
`

/** The restored bytes were never scanned: queue the row's scan job again. */
export const BACKFILL_REQUEUE_SCAN_SQL = `
	INSERT INTO file_scan_jobs (file_object_id, status, attempts, available_at)
	VALUES ($1, 'queued', 0, now())
	ON CONFLICT (file_object_id) DO UPDATE
	SET status = 'queued', attempts = 0, available_at = now(), locked_at = NULL,
	    last_error = NULL, completed_at = NULL, updated_at = now()
`
