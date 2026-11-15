import { ORPCError } from "@orpc/server"
import { and, asc, eq, sql } from "drizzle-orm"

import type { SigningScope } from "@repo/contracts"
import { appointments, quicksignProjects } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { pdfLimits } from "@/common/signing/pdf-limits"

import { isLockTimeout, signingBusy } from "./qsign-lock-timeout"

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

const SIGNING_LOCK_ATTEMPTS = 3
const NOT_FOUND_MESSAGE = "Signing document not found."
const CLOSED_PROJECT_MESSAGE = "This signing was declined in Notario.PH by Qlegal."

/** Terminal project rows. `declined` is accepted; stored project rows use `cancelled`. */
export function closedProjectStatus(status: string | null | undefined) {
	return status === "cancelled" || status === "declined"
}

/** The link moved between the unlocked read and the locks. The transaction must roll back. */
export class SigningLinkChangedError extends Error {
	constructor() {
		super("Signing link changed")
		this.name = "SigningLinkChangedError"
	}
}

export type CeremonyLink = {
	appointmentId: string | null
	projectIds: string[]
}

/**
 * Parent-row locks for every ceremony write. Resolve the link with a plain
 * select, then lock the appointment `FOR UPDATE` and then each linked project
 * `FOR UPDATE` in ascending id order. An unlinked project locks only itself.
 * Callers retry the transaction when `SigningLinkChangedError` is thrown.
 */
export async function lockSigningScope(
	tx: SigningTx,
	scope: SigningScope,
	options?: SigningLockOptions
) {
	assertTestLockOption(options)
	if (options?.skipScopeLock) return
	const before = await readCeremonyLink(tx, scope)
	if (before.appointmentId) {
		const appointment = await lockAppointment(tx, before.appointmentId)
		if (!appointment) {
			if (scope.kind === "meeting") {
				throw new ORPCError("NOT_FOUND", { message: NOT_FOUND_MESSAGE })
			}
			throw new SigningLinkChangedError()
		}
		for (const projectId of before.projectIds) {
			const locked = await lockProject(tx, projectId)
			if (!locked) throw new SigningLinkChangedError()
			await assertProjectOpenAfterLock(tx, projectId)
		}
	} else if (scope.kind === "quicksign") {
		const locked = await lockProject(tx, scope.quicksignProjectId)
		if (!locked) throw new ORPCError("NOT_FOUND", { message: NOT_FOUND_MESSAGE })
		await assertProjectOpenAfterLock(tx, scope.quicksignProjectId)
	}
	const after = await readCeremonyLink(tx, scope)
	if (!sameLink(before, after)) throw new SigningLinkChangedError()
}

/**
 * Lock project rows the ceremony link did not already include. Call only after
 * `lockSigningScope` in the same transaction, so the appointment and the linked
 * projects are already locked. Extra ids are locked in ascending id order, and
 * each one is re-read after its `FOR UPDATE`. A closed row refuses the ceremony.
 */
export async function lockProjectsAfterCeremony(
	tx: SigningTx,
	scope: SigningScope,
	projectIds: readonly string[]
) {
	const link = await readCeremonyLink(tx, scope)
	const alreadyLocked = new Set(link.projectIds)
	const extras = [...new Set(projectIds.filter(id => !alreadyLocked.has(id)))].sort()
	for (const projectId of extras) {
		const locked = await lockProject(tx, projectId)
		if (!locked) throw new SigningLinkChangedError()
		await assertProjectOpenAfterLock(tx, projectId)
	}
}

/**
 * Projects that share the ceremony. QuickSign with no `appointment_id` is just
 * that project. Otherwise every project with that appointment and document,
 * ordered by id. `appointment_id` is not unique.
 */
export async function readCeremonyLink(
	tx: Pick<SigningTx, "select">,
	scope: SigningScope
): Promise<CeremonyLink> {
	if (scope.kind === "quicksign") {
		const [project] = await tx
			.select({
				id: quicksignProjects.id,
				appointmentId: quicksignProjects.appointmentId,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.id, scope.quicksignProjectId))
			.limit(1)
		if (!project) throw new ORPCError("NOT_FOUND", { message: NOT_FOUND_MESSAGE })
		if (!project.appointmentId) {
			return { appointmentId: null, projectIds: [project.id] }
		}
		const projectIds = await projectIdsForDocument(
			tx,
			project.appointmentId,
			project.documentFileObjectId
		)
		if (!projectIds.includes(project.id)) projectIds.push(project.id)
		projectIds.sort()
		return { appointmentId: project.appointmentId, projectIds }
	}
	return {
		appointmentId: scope.appointmentId,
		projectIds: await projectIdsForDocument(tx, scope.appointmentId, scope.documentFileObjectId),
	}
}

export async function runSigningTransaction<T>(
	scope: SigningScope,
	options: SigningLockOptions | undefined,
	work: (tx: SigningTx) => Promise<T>
): Promise<T> {
	for (let attempt = 1; attempt <= SIGNING_LOCK_ATTEMPTS; attempt++) {
		try {
			return await db.transaction(async tx => {
				// Waiting for a lock another document's seal holds is bounded: past the cap the
				// ceremony is refused with a friendly "try again", not left to hang. Local to this
				// transaction, so it never leaks to the pooled connection's next user.
				await tx.execute(
					sql`select set_config('lock_timeout', ${`${pdfLimits().lockWaitMs}ms`}, true)`
				)
				await lockSigningScope(tx, scope, options)
				return work(tx)
			})
		} catch (error) {
			if (error instanceof SigningLinkChangedError && attempt < SIGNING_LOCK_ATTEMPTS) continue
			if (isLockTimeout(error)) throw signingBusy()
			throw error
		}
	}
	throw new SigningLinkChangedError()
}

async function projectIdsForDocument(
	tx: Pick<SigningTx, "select">,
	appointmentId: string,
	documentFileObjectId: string
) {
	const rows = await tx
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				eq(quicksignProjects.documentFileObjectId, documentFileObjectId)
			)
		)
		.orderBy(asc(quicksignProjects.id))
	return rows.map(row => row.id).sort()
}

async function lockAppointment(tx: SigningTx, appointmentId: string) {
	const [row] = await tx
		.select({ id: appointments.id })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.for("update")
		.limit(1)
	return row ?? null
}

/** The row is already locked. A decline that committed first is visible here. */
async function assertProjectOpenAfterLock(tx: SigningTx, projectId: string) {
	const [project] = await tx
		.select({ status: quicksignProjects.status })
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.limit(1)
	if (!project) throw new SigningLinkChangedError()
	if (closedProjectStatus(project.status)) {
		throw new ORPCError("CONFLICT", { message: CLOSED_PROJECT_MESSAGE })
	}
}

async function lockProject(tx: SigningTx, projectId: string) {
	const [row] = await tx
		.select({ id: quicksignProjects.id })
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, projectId))
		.for("update")
		.limit(1)
	return row ?? null
}

function sameLink(left: CeremonyLink, right: CeremonyLink) {
	return (
		left.appointmentId === right.appointmentId &&
		left.projectIds.length === right.projectIds.length &&
		left.projectIds.every((id, index) => id === right.projectIds[index])
	)
}
