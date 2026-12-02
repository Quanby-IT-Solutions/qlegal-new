/**
 * T-015 §2.6: write a `qsign_render_snapshots` row (source = 'backfill') for every QSign version
 * sealed before seal-time snapshots existed, so the Super Admin editor can open it. Idempotent:
 * an existing snapshot is kept. The editor also backfills lazily on first open, so this is only
 * a warm-up.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/backfill-qsign-render-snapshots.ts --dry-run
 *   node --import tsx scripts/backfill-qsign-render-snapshots.ts
 */
import { and, asc, eq, gt, isNotNull, isNull } from "drizzle-orm"

import { qsignDocumentAccess, qsignRenderSnapshots } from "@repo/db/schema"

import { db, dbPool } from "../src/common/database/database.client"
import { backfillRenderSnapshot } from "../src/modules/v1/notarized-revisions/lib/snapshot-backfill"

const dryRun = process.argv.includes("--dry-run")
const BATCH = 100

async function main() {
	let cursor = ""
	let scanned = 0
	let inserted = 0
	let failed = 0
	for (;;) {
		const rows = await db
			.select({ access: qsignDocumentAccess })
			.from(qsignDocumentAccess)
			.leftJoin(qsignRenderSnapshots, eq(qsignRenderSnapshots.accessId, qsignDocumentAccess.id))
			.where(
				and(
					gt(qsignDocumentAccess.id, cursor),
					// Only sealed versions (sealed_at IS NOT NULL); the column is NOT NULL today, kept explicit.
					isNotNull(qsignDocumentAccess.sealedAt),
					isNull(qsignRenderSnapshots.id)
				)
			)
			.orderBy(asc(qsignDocumentAccess.id))
			.limit(BATCH)
		if (rows.length === 0) break
		for (const { access } of rows) {
			scanned += 1
			try {
				const result = await backfillRenderSnapshot(access, { dryRun })
				if (result.inserted) inserted += 1
			} catch (error) {
				failed += 1
				const message = error instanceof Error ? error.message : String(error)
				console.warn(`access ${access.id}: ${message.slice(0, 200)}`)
			}
		}
		cursor = rows[rows.length - 1]!.access.id
	}

	console.log(
		`${dryRun ? "[dry run] " : ""}scanned ${scanned}, inserted ${inserted}, failed ${failed}`
	)
}

main()
	.catch(error => {
		console.error(error)
		process.exitCode = 1
	})
	.finally(() => dbPool.end())
