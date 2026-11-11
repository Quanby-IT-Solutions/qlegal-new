import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import type { SigningScope } from "@repo/contracts"
import { appointments, quicksignProjects } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

export type SigningTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export type SigningLockOptions = {
	/**
	 * Test-only. Production callers omit this. A skipped lock is how the
	 * concurrency spec shows a replace can wipe a signature written in the
	 * gap after the signed check and before the delete.
	 */
	skipScopeLock?: boolean
}

function assertTestOnly(enabled: boolean, message: string) {
	if (enabled && process.env.NODE_ENV !== "test") throw new Error(message)
}

function assertTestLockOption(options?: SigningLockOptions) {
	assertTestOnly(
		Boolean(options?.skipScopeLock),
		"skipScopeLock is only available when NODE_ENV is test"
	)
}

type Gap = (() => Promise<void>) | null

let replaceGap: Gap = null
let writeGap: Gap = null
let declineGap: Gap = null

/** Test-only delays. Production leaves these unset, so the awaits are no-ops. */
export function setSigningGapsForTest(gaps: { replace?: Gap; write?: Gap; decline?: Gap }) {
	assertTestOnly(true, "Signing gaps are only available when NODE_ENV is test")
	if ("replace" in gaps) replaceGap = gaps.replace ?? null
	if ("write" in gaps) writeGap = gaps.write ?? null
	if ("decline" in gaps) declineGap = gaps.decline ?? null
}

export async function waitSigningReplaceGap() {
	if (replaceGap) await replaceGap()
}

export async function waitSigningWriteGap() {
	if (writeGap) await writeGap()
}

/** Test-only. Held while decline still owns the parent-row lock, before commit. */
export async function waitSigningDeclineGap() {
	if (declineGap) await declineGap()
}

/**
 * Same parent-row lock `replaceSigningFields` takes before it deletes field
 * rows. FEAT-005 takes it before any write of `signature_value` or `signed_at`,
 * in the same transaction, and before the signed check.
 *
 * `quicksign_projects` for a QuickSign project. `appointments` for a meeting
 * document (the row ON DELETE CASCADE locks first).
 */
export async function lockSigningScope(
	tx: SigningTx,
	scope: SigningScope,
	options?: SigningLockOptions
) {
	assertTestLockOption(options)
	if (options?.skipScopeLock) return
	if (scope.kind === "quicksign") {
		const [row] = await tx
			.select({ id: quicksignProjects.id })
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, scope.quicksignProjectId))
			.for("update")
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
		return
	}
	const [row] = await tx
		.select({ id: appointments.id })
		.from(appointments)
		.where(eq(appointments.id, scope.appointmentId))
		.for("update")
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: "Signing document not found." })
}
