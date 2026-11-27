import { and, eq, inArray, isNotNull, lt, ne, or, sql, type SQL } from "drizzle-orm"

import { registryActs } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type Writer = Pick<typeof db, "update">

/**
 * T-015: "the Supreme Court already holds this act", the same rule publish uses to flag a
 * corrected copy for re-upload (`revision-publish.ts`): synced/approved, or a live external
 * reference outside the stub environment.
 */
export function scHoldsActCondition(): SQL {
	return or(
		inArray(registryActs.scStatus, ["synced", "approved"]),
		and(isNotNull(registryActs.scExternalRef), ne(registryActs.scEnvironment, "stub"))
	)!
}

/** Sweep candidates for a corrected-copy re-upload, aligned with the publish flag. */
export function scReuploadSweepCondition(settledBefore: Date, retryBefore: Date): SQL {
	return and(
		eq(registryActs.completionStatus, "completed"),
		scHoldsActCondition(),
		or(
			and(
				eq(registryActs.scUploadStatus, "reupload_pending"),
				lt(registryActs.updatedAt, settledBefore)
			),
			and(
				eq(registryActs.scUploadStatus, "reupload_failed"),
				lt(registryActs.updatedAt, retryBefore)
			)
		)
	)!
}

/**
 * Write an SC upload outcome. For a corrected-copy re-upload the write is a compare-and-swap
 * on the row's `updated_at` as read before the upload: if a newer revision (N+1) flagged the
 * act `reupload_pending` meanwhile, the stale outcome for revision N is dropped, so the sweep
 * still uploads the newest bytes. Returns whether the row was written.
 */
export async function writeScUploadOutcome(
	writer: Writer,
	row: { id: string; updatedAt: Date },
	values: Partial<typeof registryActs.$inferInsert>,
	options: { compareAndSwap: boolean }
): Promise<boolean> {
	const written = await writer
		.update(registryActs)
		.set(values)
		.where(
			and(
				eq(registryActs.id, row.id),
				options.compareAndSwap
					? sql`date_trunc('milliseconds', ${registryActs.updatedAt}) = ${row.updatedAt.toISOString()}::timestamp`
					: undefined
			)
		)
		.returning({ id: registryActs.id })
	return written.length > 0
}
