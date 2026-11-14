import { and, asc, desc, eq, isNull, like, ne, sql } from "drizzle-orm"

import { notarialRegisterRoleLabel } from "@repo/contracts"
import {
	appointmentDocuments,
	documentReviewRequestFiles,
	enpProfiles,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	users,
	type RegistryActParty,
} from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

import { resolveRegistryFeePhp, resolveRegistryFeeRemarks } from "../resolve-registry-fee-php"
import {
	AWAITING_NOTARIZATION_REASON,
	MID_SESSION_INCOMPLETE_REASON,
	SESSION_ENDED_WITHOUT_NOTARIZATION_REASON,
} from "./registry-act-populate-guard"

/**
 * QUA-609. A QSIGN seal is the completion event for its ENB act.
 *
 * The act is reserved as `incomplete` / "Awaiting notarization session" when the quote is paid.
 * The seal used to set only `documentUrl`, so a sealed act kept that reason forever. This module
 * completes the act at seal time (inside the signing transaction) and repairs acts that were left
 * behind, using the same function, so both paths agree and either can run twice.
 */

type Executor = Pick<typeof db, "select" | "update">

type RegistryActRow = typeof registryActs.$inferSelect

export type SealedQsignProjectRef = {
	id: string
	enpUserId: string
	documentFileObjectId: string
	appointmentId: string | null
}

/**
 * Incomplete reasons that mean "the notarization is still to come". A repair only completes acts
 * stuck on one of these, so an incomplete reason a notary recorded by hand is never overwritten.
 * The seal itself is authoritative and completes whatever incomplete reason the act carries.
 */
export const SEAL_REPAIRABLE_INCOMPLETE_REASONS: readonly string[] = [
	AWAITING_NOTARIZATION_REASON,
	MID_SESSION_INCOMPLETE_REASON,
	SESSION_ENDED_WITHOUT_NOTARIZATION_REASON,
]

const FILE_MARKER = "qlegal-file:"
const PLACEHOLDER_TITLE = /^document awaiting notarization$/i

export type SealDerivedFields = {
	parties: RegistryActParty[]
	feePhp: number | null
	feeRemarks: string | null
	title: string
}

export type SealCompletionPatch = {
	completionStatus?: "completed"
	incompleteReason?: null
	incompleteCircumstances?: null
	parties?: RegistryActParty[]
	feePhp?: number
	feeRemarks?: string
	title?: string
	updatedAt: Date
}

/** File object id an act was reserved/synced for (`qlegal-file:<id>` segment of its description). */
export function documentFileObjectIdOfAct(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	const segments = description.includes("|") ? description.split("|") : [description]
	for (const part of segments) {
		const segment = part.trim()
		if (segment.startsWith(FILE_MARKER)) return segment.slice(FILE_MARKER.length).trim() || null
	}
	return null
}

function hasRealParty(parties: unknown): boolean {
	if (!Array.isArray(parties)) return false
	return parties.some(party => {
		const name =
			party && typeof party === "object" && "name" in party && typeof party.name === "string"
				? party.name.trim()
				: ""
		return name.length > 0 && name !== "Pending"
	})
}

/**
 * What the seal changes on one act. Pure.
 *
 * - A void act is final: no patch.
 * - `incomplete` becomes `completed` with reason and circumstances cleared. `completed` stays
 *   completed. Nothing here ever writes `incomplete`, so a retry cannot regress state.
 * - Parties, fee and title are only filled where they are missing, so a second run, or a row a
 *   meeting sync already filled, is left alone. Returns null when there is nothing to change,
 *   which is how a re-seal or retry stays a no-op.
 * - `repair` mode only touches acts it is allowed to complete (see
 *   {@link SEAL_REPAIRABLE_INCOMPLETE_REASONS}) and fills fields only on those.
 */
export function sealCompletionPatch(
	existing: Pick<
		RegistryActRow,
		| "completionStatus"
		| "incompleteReason"
		| "incompleteCircumstances"
		| "parties"
		| "feePhp"
		| "feeRemarks"
		| "title"
	>,
	derived: SealDerivedFields,
	completedAt: Date,
	mode: "seal" | "repair"
): SealCompletionPatch | null {
	if (existing.completionStatus === "void") return null

	const reason = existing.incompleteReason?.trim() ?? ""
	const incomplete = existing.completionStatus === "incomplete"
	if (mode === "repair") {
		const stuck =
			incomplete && (reason === "" || SEAL_REPAIRABLE_INCOMPLETE_REASONS.includes(reason))
		if (!stuck) return null
	}

	const patch: Omit<SealCompletionPatch, "updatedAt"> = {}
	if (incomplete) {
		patch.completionStatus = "completed"
		patch.incompleteReason = null
		patch.incompleteCircumstances = null
	} else if (existing.incompleteReason !== null || existing.incompleteCircumstances !== null) {
		// Completed rows must not carry a reason either.
		if (existing.completionStatus === "completed") {
			patch.incompleteReason = null
			patch.incompleteCircumstances = null
		}
	}
	if (!hasRealParty(existing.parties) && derived.parties.length > 0) patch.parties = derived.parties
	if ((existing.feePhp === null || existing.feePhp === undefined) && derived.feePhp !== null) {
		patch.feePhp = derived.feePhp
	}
	if (!existing.feeRemarks?.trim() && derived.feeRemarks) patch.feeRemarks = derived.feeRemarks
	const title = existing.title?.trim() ?? ""
	if ((!title || PLACEHOLDER_TITLE.test(title)) && derived.title) patch.title = derived.title

	if (Object.keys(patch).length === 0) return null
	return { ...patch, updatedAt: completedAt }
}

/** Parties, fee and title for the sealed project, from its signers and quote. */
export async function loadSealDerivedFields(
	executor: Executor,
	ref: SealedQsignProjectRef
): Promise<SealDerivedFields> {
	const [project] = await executor
		.select({ title: quicksignProjects.title, description: quicksignProjects.description })
		.from(quicksignProjects)
		.where(eq(quicksignProjects.id, ref.id))
		.limit(1)

	const signers = await executor
		.select()
		.from(quicksignSigners)
		.where(eq(quicksignSigners.projectId, ref.id))
		.orderBy(asc(quicksignSigners.sequenceOrder), asc(quicksignSigners.createdAt))

	const [enp] = await executor
		.select({
			email: users.email,
			prefix: enpProfiles.prefix,
			firstName: enpProfiles.firstName,
			lastName: enpProfiles.lastName,
			suffix: enpProfiles.suffix,
			directoryBaseFeePhp: enpProfiles.directoryBaseFeePhp,
		})
		.from(users)
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(eq(users.id, ref.enpUserId))
		.limit(1)
	const enpEmail = enp?.email?.trim().toLowerCase() ?? ""
	const enpName =
		[enp?.prefix, enp?.firstName, enp?.lastName, enp?.suffix].filter(Boolean).join(" ").trim() ||
		"Notary"

	const emails = [...new Set(signers.map(s => s.email.trim().toLowerCase()).filter(Boolean))]
	const accounts = emails.length
		? await executor
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(
					sql`lower(${users.email}) in (${sql.join(
						emails.map(e => sql`${e}`),
						sql`, `
					)})`
				)
		: []
	const userIdByEmail = new Map(accounts.map(a => [a.email.trim().toLowerCase(), a.id]))

	const parties: RegistryActParty[] = []
	for (const signer of signers) {
		const name = `${signer.firstName} ${signer.lastName}`.trim()
		if (!name) continue
		const email = signer.email.trim().toLowerCase()
		const isEnp = Boolean(enpEmail) && email === enpEmail
		parties.push({
			name,
			role: isEnp ? "Notary" : notarialRegisterRoleLabel(signer.role),
			userId: userIdByEmail.get(email) ?? null,
			email: email || null,
		})
	}
	if (parties.length > 0 && !parties.some(p => p.role === "Notary")) {
		parties.push({ name: enpName, role: "Notary", userId: ref.enpUserId })
	}

	const [link] = ref.appointmentId
		? await executor
				.select()
				.from(appointmentDocuments)
				.where(
					and(
						eq(appointmentDocuments.appointmentId, ref.appointmentId),
						eq(appointmentDocuments.fileObjectId, ref.documentFileObjectId)
					)
				)
				.limit(1)
		: []
	const [review] = await executor
		.select({
			feePhp: documentReviewRequestFiles.feePhp,
			edstCount: documentReviewRequestFiles.edstCount,
			edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
			feeRemarks: documentReviewRequestFiles.feeRemarks,
			displayName: documentReviewRequestFiles.displayName,
			documentType: documentReviewRequestFiles.documentType,
		})
		.from(documentReviewRequestFiles)
		.where(
			and(
				eq(documentReviewRequestFiles.quicksignProjectId, ref.id),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
		.orderBy(desc(documentReviewRequestFiles.createdAt))
		.limit(1)

	const defaultFeePhp =
		typeof enp?.directoryBaseFeePhp === "number" && enp.directoryBaseFeePhp > 0
			? enp.directoryBaseFeePhp
			: 500
	const feePhp = resolveRegistryFeePhp({
		appointmentDocumentFeePhp: link?.feePhp,
		appointmentDocumentEdstCount: link?.edstCount,
		appointmentDocumentEdstAmountPhp:
			typeof link?.edstAmountCentavos === "number" ? link.edstAmountCentavos / 100 : null,
		reviewDocumentFeePhp: review?.feePhp,
		reviewDocumentEdstCount: review?.edstCount,
		reviewDocumentEdstAmountPhp:
			typeof review?.edstAmountCentavos === "number" ? review.edstAmountCentavos / 100 : null,
		projectDescription: project?.description ?? null,
		defaultFeePhp,
	})
	const feeRemarks = resolveRegistryFeeRemarks({
		appointmentDocumentFeeRemarks: link?.feeRemarks,
		reviewDocumentFeeRemarks: review?.feeRemarks,
	})
	const title =
		link?.displayName?.trim() ||
		link?.documentType?.trim() ||
		review?.displayName?.trim() ||
		review?.documentType?.trim() ||
		project?.title?.trim() ||
		""
	return { parties, feePhp, feeRemarks, title }
}

/**
 * Complete the ENB act(s) of one sealed QSIGN project. Idempotent: it matches acts by the
 * `qlegal-file:<id>` marker (and the appointment when the project has one), skips void acts, and
 * writes only what {@link sealCompletionPatch} says is still missing. Run it on the signing
 * transaction at seal time, or on the pool from the repair.
 *
 * Callers must pass a project that is actually sealed; the seal service does so by construction
 * and the repair selects only sealed projects.
 */
export async function completeRegistryActsForSealedQsignProject(
	executor: Executor,
	ref: SealedQsignProjectRef,
	completedAt: Date,
	mode: "seal" | "repair" = "seal"
): Promise<{ completed: number }> {
	const candidates = await executor
		.select()
		.from(registryActs)
		.where(
			and(
				eq(registryActs.enpUserId, ref.enpUserId),
				ne(registryActs.completionStatus, "void"),
				like(registryActs.description, `%${FILE_MARKER}${ref.documentFileObjectId}%`),
				ref.appointmentId ? eq(registryActs.appointmentId, ref.appointmentId) : undefined
			)
		)
		.orderBy(asc(registryActs.createdAt), asc(registryActs.id))
	const acts = candidates.filter(
		act => documentFileObjectIdOfAct(act.description) === ref.documentFileObjectId
	)
	if (acts.length === 0) return { completed: 0 }

	const derived = await loadSealDerivedFields(executor, ref)
	let completed = 0
	for (const act of acts) {
		const patch = sealCompletionPatch(act, derived, completedAt, mode)
		if (!patch) continue
		const rows = await executor
			.update(registryActs)
			.set(patch)
			.where(and(eq(registryActs.id, act.id), ne(registryActs.completionStatus, "void")))
			.returning({ id: registryActs.id })
		completed += rows.length
	}
	return { completed }
}
