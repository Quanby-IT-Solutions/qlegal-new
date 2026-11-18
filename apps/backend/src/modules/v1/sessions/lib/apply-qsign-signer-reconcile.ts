import { eq, inArray } from "drizzle-orm"

import { quicksignSigners } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { planQsignSignerReconcile, type DesiredQsignSignerRow } from "./qsign-signer-reconcile"

/**
 * T-012: update a live QSign project's quicksign_signers in place (see
 * {@link planQsignSignerReconcile}). Returns whether a signer was added or removed.
 */
export async function applyQsignSignerReconcile(
	projectId: string,
	desired: readonly DesiredQsignSignerRow[],
	now: Date
): Promise<{ rosterChanged: boolean }> {
	const existing = await db
		.select({
			id: quicksignSigners.id,
			role: quicksignSigners.role,
			email: quicksignSigners.email,
			userId: quicksignSigners.userId,
			sequenceOrder: quicksignSigners.sequenceOrder,
		})
		.from(quicksignSigners)
		.where(eq(quicksignSigners.projectId, projectId))
	const plan = planQsignSignerReconcile(existing, desired)
	if (plan.deleteIds.length) {
		await db.delete(quicksignSigners).where(inArray(quicksignSigners.id, plan.deleteIds))
	}
	for (const update of plan.updates) {
		await db
			.update(quicksignSigners)
			.set({
				firstName: update.row.firstName,
				lastName: update.row.lastName,
				email: update.row.email,
				sequenceOrder: update.sequenceOrder,
				signedAt: update.row.signedAt ?? null,
				userId: update.row.userId ?? null,
				updatedAt: now,
			})
			.where(eq(quicksignSigners.id, update.id))
	}
	for (const insert of plan.inserts) {
		await db.insert(quicksignSigners).values({
			projectId,
			firstName: insert.row.firstName,
			lastName: insert.row.lastName,
			email: insert.row.email,
			role: insert.row.role,
			sequenceOrder: insert.sequenceOrder,
			signedAt: insert.row.signedAt ?? null,
			userId: insert.row.userId ?? null,
			createdAt: now,
			updatedAt: now,
		})
	}
	return { rosterChanged: plan.rosterChanged }
}
