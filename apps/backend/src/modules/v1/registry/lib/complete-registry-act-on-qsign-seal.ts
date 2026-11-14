import { and, asc, desc, eq, inArray, isNull, like, ne, sql } from "drizzle-orm"

import { manilaYearMonth, notarialRegisterRoleLabel } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	documentReviewRequestFiles,
	enpProfiles,
	quicksignProjects,
	quicksignSigners,
	registryActs,
	users,
	type RegistryActParty,
	type RegistryActPartyAddress,
} from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

import { resolveRegistryFeePhp, resolveRegistryFeeRemarks } from "../resolve-registry-fee-php"
import {
	AWAITING_NOTARIZATION_REASON,
	MID_SESSION_INCOMPLETE_REASON,
	SESSION_ENDED_WITHOUT_NOTARIZATION_REASON,
} from "./registry-act-populate-guard"
import { computeInitialStorageExpiresAt } from "./registry-storage-validation"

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
	/** The seal time, when the caller has it (the repair reads it from the project row). */
	sealedAt?: Date | null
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
	/**
	 * The date the quote-paid reservation stamped on `executedAt` (the appointment's scheduled
	 * time). Only an `executedAt` that still equals it is a placeholder the seal may replace.
	 */
	reservedExecutedAt?: Date | null
}

export type SealCompletionPatch = {
	completionStatus?: "completed"
	incompleteReason?: null
	incompleteCircumstances?: null
	parties?: RegistryActParty[]
	feePhp?: number
	feeRemarks?: string
	title?: string
	executedAt?: Date
	storageExpiresAt?: Date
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

function hasAddress(address: RegistryActPartyAddress | null | undefined): boolean {
	return Boolean(
		address &&
		(address.homeStreet?.trim() || address.barangay?.trim() || address.cityProvince?.trim())
	)
}

function normalizeName(name: string): string {
	return name.trim().replace(/\s+/g, " ").toLowerCase()
}

/**
 * Fill a home address on parties that have none, from the derived (profile) address of the same
 * person: matched by account id, then email, then name. A party that already has an address, and
 * any other value a notary typed, is never touched. Returns null when nothing changes.
 */
export function fillPartyAddresses(
	existing: unknown,
	derived: readonly RegistryActParty[]
): RegistryActParty[] | null {
	if (!Array.isArray(existing)) return null
	const withAddress = derived.filter(d => d.role !== "Notary" && hasAddress(d.address))
	if (withAddress.length === 0) return null
	let changed = false
	const next = (existing as RegistryActParty[]).map(party => {
		if (!party || typeof party !== "object") return party
		if (party.role === "Notary" || hasAddress(party.address)) return party
		const email = party.email?.trim().toLowerCase()
		const name = typeof party.name === "string" ? normalizeName(party.name) : ""
		const match =
			(party.userId ? withAddress.find(d => d.userId && d.userId === party.userId) : undefined) ??
			(email ? withAddress.find(d => d.email?.trim().toLowerCase() === email) : undefined) ??
			(name ? withAddress.find(d => normalizeName(d.name) === name) : undefined)
		if (!match?.address) return party
		changed = true
		return { ...party, address: match.address }
	})
	return changed ? next : null
}

const RESERVED_DATE_TOLERANCE_MS = 60_000

/**
 * The seal time for `executedAt`, or null to leave it. It replaces only the date the reservation
 * stamped (the appointment's scheduled time, or, with no appointment time, the moment the row was
 * created), so a date a notary entered or changed is kept. It also stays inside the Manila month
 * the entry number was allocated in, as the meeting sync does, so a seal just after midnight on the
 * 1st cannot move an entry out of its monthly book.
 */
function sealedExecutedAt(
	existing: { executedAt?: Date; createdAt?: Date },
	reservedExecutedAt: Date | null | undefined,
	sealedAt: Date
): Date | null {
	const current = existing.executedAt
	if (!(current instanceof Date) || Number.isNaN(sealedAt.getTime())) return null
	if (current.getTime() === sealedAt.getTime()) return null
	const placeholder = reservedExecutedAt
		? current.getTime() === reservedExecutedAt.getTime()
		: existing.createdAt instanceof Date &&
			Math.abs(current.getTime() - existing.createdAt.getTime()) <= RESERVED_DATE_TOLERANCE_MS
	if (!placeholder) return null
	const was = manilaYearMonth(current)
	const now = manilaYearMonth(sealedAt)
	if (was.year !== now.year || was.month !== now.month) return null
	return sealedAt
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
	> & { executedAt?: Date; storageExpiresAt?: Date; createdAt?: Date },
	derived: SealDerivedFields,
	completedAt: Date,
	mode: "seal" | "repair",
	sealedAt: Date = completedAt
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
	if (!hasRealParty(existing.parties)) {
		if (derived.parties.length > 0) patch.parties = derived.parties
	} else {
		const withAddresses = fillPartyAddresses(existing.parties, derived.parties)
		if (withAddresses) patch.parties = withAddresses
	}
	if ((existing.feePhp === null || existing.feePhp === undefined) && derived.feePhp !== null) {
		patch.feePhp = derived.feePhp
	}
	if (!existing.feeRemarks?.trim() && derived.feeRemarks) patch.feeRemarks = derived.feeRemarks
	const title = existing.title?.trim() ?? ""
	if ((!title || PLACEHOLDER_TITLE.test(title)) && derived.title) patch.title = derived.title

	const executedAt = sealedExecutedAt(existing, derived.reservedExecutedAt, sealedAt)
	if (executedAt && existing.executedAt) {
		patch.executedAt = executedAt
		// The free-storage window follows the date; an extended or edited window is kept.
		if (
			existing.storageExpiresAt instanceof Date &&
			existing.storageExpiresAt.getTime() ===
				computeInitialStorageExpiresAt(existing.executedAt).getTime()
		) {
			patch.storageExpiresAt = computeInitialStorageExpiresAt(executedAt)
		}
	}

	if (Object.keys(patch).length === 0) return null
	return { ...patch, updatedAt: completedAt }
}

/**
 * Home address per account, as the meeting sync resolves it for DocOnChain acts: a complete
 * client-profile address first, then a complete ENP one, then whatever part of either is filled.
 */
async function loadProfileAddresses(
	executor: Executor,
	userIds: string[]
): Promise<Map<string, RegistryActPartyAddress>> {
	const ids = [...new Set(userIds.filter(Boolean))]
	const out = new Map<string, RegistryActPartyAddress>()
	if (ids.length === 0) return out
	const rows = await executor
		.select({
			userId: users.id,
			clientHomeStreet: clientProfiles.homeStreet,
			clientBarangay: clientProfiles.barangay,
			clientCityProvince: clientProfiles.cityProvince,
			enpHomeStreet: enpProfiles.homeStreet,
			enpBarangay: enpProfiles.barangay,
			enpCityProvince: enpProfiles.cityProvince,
		})
		.from(users)
		.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
		.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
		.where(inArray(users.id, ids))
	const pick = (street: string | null, barangay: string | null, city: string | null) => ({
		homeStreet: street?.trim() ?? "",
		barangay: barangay?.trim() ?? "",
		cityProvince: city?.trim() ?? "",
	})
	const complete = (a: RegistryActPartyAddress) =>
		Boolean(a.homeStreet && a.barangay && a.cityProvince)
	for (const row of rows) {
		const client = pick(row.clientHomeStreet, row.clientBarangay, row.clientCityProvince)
		const enp = pick(row.enpHomeStreet, row.enpBarangay, row.enpCityProvince)
		const address = [client, enp].find(complete) ?? [client, enp].find(hasAddress)
		if (address) out.set(row.userId, address)
	}
	return out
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
	const addresses = await loadProfileAddresses(executor, [...userIdByEmail.values()])

	const parties: RegistryActParty[] = []
	for (const signer of signers) {
		const name = `${signer.firstName} ${signer.lastName}`.trim()
		if (!name) continue
		const email = signer.email.trim().toLowerCase()
		const isEnp = Boolean(enpEmail) && email === enpEmail
		const userId = userIdByEmail.get(email) ?? null
		const role = isEnp ? "Notary" : notarialRegisterRoleLabel(signer.role)
		parties.push({
			name,
			role,
			userId,
			email: email || null,
			// Home address of a principal or witness, from their profile. Never the notary's office.
			...(role !== "Notary" && userId && addresses.has(userId)
				? { address: addresses.get(userId)! }
				: {}),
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
	const [appointment] = ref.appointmentId
		? await executor
				.select({ scheduledAt: appointments.scheduledAt })
				.from(appointments)
				.where(eq(appointments.id, ref.appointmentId))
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
	return {
		parties,
		feePhp,
		feeRemarks,
		title,
		reservedExecutedAt: appointment?.scheduledAt ?? null,
	}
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
		const patch = sealCompletionPatch(act, derived, completedAt, mode, ref.sealedAt ?? completedAt)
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
