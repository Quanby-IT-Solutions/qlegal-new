import { Logger } from "@nestjs/common"
import { and, asc, eq, inArray, isNull, like, or } from "drizzle-orm"

import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
	registryActs,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { isSessionRecordingDocumentType } from "@/modules/v1/appointments/lib/resolve-instrument-document-type"
import { computeInitialStorageExpiresAt } from "@/modules/v1/registry/lib/registry-storage-validation"

import {
	parseDocumentFileObjectId,
	rewriteRegistryActFileMarker,
} from "../select-registry-act-for-meeting-document"
import { allocateEnbEntries, registryFieldsFromEntryNumber } from "./enb-entry-allocation"
import { loadAllocationCursor, lockEnpEntryAllocation } from "./enb-entry-allocation.db"

/** Reserved at quote payment; stays off the book until the session ends or is cancelled. */
export const AWAITING_NOTARIZATION_REASON = "Awaiting notarization session"

/**
 * Terminal incomplete reason after a meeting ends without notarization (e.g. time-limit auto-end).
 * Replaces pre-session / mid-session placeholders so the book does not keep saying the session is pending.
 */
export const SESSION_ENDED_WITHOUT_NOTARIZATION_REASON = "Session ended without notarization"

const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"
const log = new Logger("ReserveEnbOnQuotePaid")

type EntryExecutor = Pick<typeof db, "select" | "execute" | "update" | "insert">

/** Meeting copies when present; IEN payment shells fall back to linked review files. */
export type NotarizationDocForEnb = {
	fileObjectId: string
	displayName: string | null
	documentType: string | null
	notarizationType: string | null
	edstEntryNumber: string | null
	createdAt: Date
}

/**
 * Paid IEN quote shells intentionally have no appointment_documents rows — eDST / Doc Nos
 * live on document_review_request_files. REN meetings use appointment_documents copies.
 */
export async function loadNotarizationDocsForAppointment(
	appointmentId: string,
	executor: EntryExecutor = db
): Promise<NotarizationDocForEnb[]> {
	const meetingDocs = await executor
		.select({
			fileObjectId: appointmentDocuments.fileObjectId,
			displayName: appointmentDocuments.displayName,
			documentType: appointmentDocuments.documentType,
			notarizationType: appointmentDocuments.notarizationType,
			edstEntryNumber: appointmentDocuments.edstEntryNumber,
			createdAt: appointmentDocuments.createdAt,
		})
		.from(appointmentDocuments)
		.where(eq(appointmentDocuments.appointmentId, appointmentId))
		.orderBy(asc(appointmentDocuments.createdAt))
	// Session recordings are linked as appointment_documents but are not notarization instruments.
	// If the meeting already has document rows, do not fall through to IEN review files.
	const notarizationDocs = meetingDocs.filter(doc => !isSessionRecordingDocumentType(doc.documentType))
	if (meetingDocs.length) return notarizationDocs

	return executor
		.select({
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			displayName: documentReviewRequestFiles.displayName,
			documentType: documentReviewRequestFiles.documentType,
			notarizationType: documentReviewRequestFiles.notarizationType,
			edstEntryNumber: documentReviewRequestFiles.edstEntryNumber,
			createdAt: documentReviewRequestFiles.createdAt,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				or(
					eq(documentReviewRequests.approvedAppointmentId, appointmentId),
					eq(documentReviewRequests.quoteAppointmentId, appointmentId)
				),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
		.orderBy(asc(documentReviewRequestFiles.sortOrder), asc(documentReviewRequestFiles.createdAt))
}

type LinkedEntryAct = {
	description: string | null
	entryNumber: string | null
	completionStatus: string | null
}

type LinkedReviewEntry = { fileObjectId: string | null; edstEntryNumber: string | null }

/**
 * BC-14: the entry already locked for each meeting document whose own row has none.
 *
 * On IEN the QuickSign document is a different file object from the review upload.
 * The paid quote reserved the Doc No on the review file (its act carries the review
 * file's marker), so the meeting copy of the QuickSign document arrived with a null
 * entry and was allocated a SECOND number: the book and the certificate then named
 * different entries, and the meeting page found no act for the document at all.
 *
 * Per document, in order:
 * 1. an act already marked for this file (a sealed or retargeted document keeps its number);
 * 2. the entry on the review file linked through the QuickSign project, unless an act for
 *    another live document of this appointment already holds that entry.
 */
export function pickLinkedEntryNumbers(
	fileObjectIds: readonly string[],
	liveFileObjectIds: readonly string[],
	acts: readonly LinkedEntryAct[],
	linked: readonly LinkedReviewEntry[]
): Map<string, string> {
	const wanted = new Set(fileObjectIds.map(id => id.trim()).filter(Boolean))
	const liveIds = new Set(liveFileObjectIds.map(id => id.trim()).filter(Boolean))
	const result = new Map<string, string>()
	const liveActs = acts.filter(act => act.completionStatus !== "void" && act.entryNumber?.trim())
	const ranked = [...liveActs].sort(
		(a, b) => Number(a.completionStatus !== "completed") - Number(b.completionStatus !== "completed")
	)
	for (const act of ranked) {
		const file = parseDocumentFileObjectId(act.description)
		const entry = act.entryNumber?.trim()
		if (!file || !entry || !wanted.has(file) || result.has(file)) continue
		result.set(file, entry)
	}
	for (const row of linked) {
		const file = row.fileObjectId?.trim()
		const entry = row.edstEntryNumber?.trim()
		if (!file || !entry || !wanted.has(file) || result.has(file)) continue
		const heldElsewhere = liveActs.some(act => {
			if (act.entryNumber?.trim() !== entry) return false
			const marked = parseDocumentFileObjectId(act.description)
			return Boolean(marked && marked !== file && liveIds.has(marked))
		})
		if (heldElsewhere) continue
		result.set(file, entry)
	}
	return result
}

/** Reads for {@link pickLinkedEntryNumbers}: the appointment's acts and the linked review files. */
export async function loadLinkedEntryNumbers(
	enpUserId: string,
	appointmentId: string,
	fileObjectIds: readonly string[],
	liveFileObjectIds: readonly string[],
	executor: EntryExecutor = db
): Promise<Map<string, string>> {
	const ids = [...new Set(fileObjectIds.map(id => id.trim()).filter(Boolean))]
	if (!ids.length) return new Map()
	const acts = await executor
		.select({
			description: registryActs.description,
			entryNumber: registryActs.entryNumber,
			completionStatus: registryActs.completionStatus,
		})
		.from(registryActs)
		.where(
			and(eq(registryActs.enpUserId, enpUserId), eq(registryActs.appointmentId, appointmentId))
		)
	const linked = await executor
		.select({
			fileObjectId: quicksignProjects.documentFileObjectId,
			edstEntryNumber: documentReviewRequestFiles.edstEntryNumber,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			quicksignProjects,
			eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
		)
		.where(
			and(
				eq(quicksignProjects.appointmentId, appointmentId),
				inArray(quicksignProjects.documentFileObjectId, ids),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
		.orderBy(asc(documentReviewRequestFiles.sortOrder))
	return pickLinkedEntryNumbers(ids, liveFileObjectIds, acts, linked)
}

function actTypeFromNotarization(
	notarizationType: string | null | undefined
): (typeof registryActs.$inferInsert)["actType"] {
	switch (notarizationType) {
		case "acknowledgment":
		case "jurat":
			return notarizationType
		case "oath_affirmation":
			return "oath"
		case "copy_certification":
			return "certification"
		default:
			return "other"
	}
}

async function syncEntryNumber(
	enpUserId: string,
	fileObjectId: string,
	entryNumber: string,
	executor: EntryExecutor
): Promise<void> {
	const appointmentIds = (
		await executor
			.select({ id: appointments.id })
			.from(appointmentDocuments)
			.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
			.where(
				and(
					eq(appointmentDocuments.fileObjectId, fileObjectId),
					eq(appointments.enpUserId, enpUserId)
				)
			)
	).map(row => row.id)
	const reviewIds = (
		await executor
			.select({ id: documentReviewRequests.id })
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(
				and(
					eq(documentReviewRequestFiles.fileObjectId, fileObjectId),
					eq(documentReviewRequests.enpUserId, enpUserId)
				)
			)
	).map(row => row.id)

	for (const appointmentId of appointmentIds) {
		await executor
			.update(appointmentDocuments)
			.set({ edstEntryNumber: entryNumber })
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId)
				)
			)
	}
	for (const reviewId of reviewIds) {
		await executor
			.update(documentReviewRequestFiles)
			.set({ edstEntryNumber: entryNumber })
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, reviewId),
					eq(documentReviewRequestFiles.fileObjectId, fileObjectId)
				)
			)
	}
}

async function findExistingDraft(
	enpUserId: string,
	appointmentId: string,
	fileObjectId: string,
	executor: EntryExecutor,
	entryNumber?: string | null
) {
	const marker = `${MEETING_FILE_DEDUPE_PREFIX}${fileObjectId}`
	const draftCols = {
		id: registryActs.id,
		entryNumber: registryActs.entryNumber,
		description: registryActs.description,
	}
	const [byFile] = await executor
		.select(draftCols)
		.from(registryActs)
		.where(
			and(
				eq(registryActs.enpUserId, enpUserId),
				eq(registryActs.appointmentId, appointmentId),
				or(eq(registryActs.description, marker), like(registryActs.description, `%${marker}%`))
			)
		)
		.limit(1)
	if (byFile) return byFile

	const lockedEntry = entryNumber?.trim()
	if (!lockedEntry) return null

	const [byEntry] = await executor
		.select(draftCols)
		.from(registryActs)
		.where(
			and(
				eq(registryActs.enpUserId, enpUserId),
				eq(registryActs.appointmentId, appointmentId),
				eq(registryActs.entryNumber, lockedEntry),
				eq(registryActs.completionStatus, "incomplete")
			)
		)
		.limit(1)
	return byEntry ?? null
}

/**
 * When a booking quote is paid/confirmed, reserve one ENB entry per notarization document.
 * Idempotent: existing locks and draft acts are reused.
 */
export async function reserveEnbEntriesForPaidQuote(
	appointmentId: string,
	/**
	 * Run on the caller's open transaction instead of a new pool connection. The QSIGN seal passes
	 * its signing transaction: that transaction holds `FOR UPDATE` on the appointment row, and the
	 * registry_acts insert below needs `FOR KEY SHARE` on it, so a second connection would wait on
	 * the seal while the seal waits on it.
	 */
	tx?: EntryExecutor
): Promise<number> {
	const exec: EntryExecutor = tx ?? db
	const [apt] = await exec
		.select({
			id: appointments.id,
			enpUserId: appointments.enpUserId,
			status: appointments.status,
			appointmentPurpose: appointments.appointmentPurpose,
			notarizationType: appointments.notarizationType,
			title: appointments.title,
			scheduledAt: appointments.scheduledAt,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!apt) return 0
	if (apt.status !== "confirmed" && apt.status !== "in_session") return 0
	if ((apt.appointmentPurpose ?? "notarization") === "consultation") return 0

	const docs = await loadNotarizationDocsForAppointment(appointmentId, exec)
	if (!docs.length) return 0

	const referenceDate = apt.scheduledAt ?? new Date()
	let reserved = 0

	const reserve = async (tx: EntryExecutor) => {
		await lockEnpEntryAllocation(tx, apt.enpUserId)
		const assigned = new Map<string, string>()
		for (const doc of docs) {
			const locked = doc.edstEntryNumber?.trim()
			if (locked) assigned.set(doc.fileObjectId, locked)
		}

		// BC-14: a document with no entry on its own row may already own one (its act, or the
		// IEN review file it was copied from). Lock that instead of allocating a second number,
		// and write it onto the row so every later reader agrees.
		const unlocked = docs.filter(doc => !assigned.has(doc.fileObjectId))
		if (unlocked.length) {
			const linked = await loadLinkedEntryNumbers(
				apt.enpUserId,
				appointmentId,
				unlocked.map(doc => doc.fileObjectId),
				docs.map(doc => doc.fileObjectId),
				tx
			)
			for (const doc of unlocked) {
				const entry = linked.get(doc.fileObjectId)
				if (!entry) continue
				assigned.set(doc.fileObjectId, entry)
				await syncEntryNumber(apt.enpUserId, doc.fileObjectId, entry, tx)
			}
		}
		const missing = docs.filter(doc => !assigned.has(doc.fileObjectId))

		if (missing.length) {
			const cursor = await loadAllocationCursor(apt.enpUserId, referenceDate, tx)
			const slots = allocateEnbEntries(cursor, missing.length, referenceDate)
			for (let i = 0; i < missing.length; i++) {
				const slot = slots[i]
				const doc = missing[i]
				if (!slot || !doc) continue
				assigned.set(doc.fileObjectId, slot.entryNumber)
				await syncEntryNumber(apt.enpUserId, doc.fileObjectId, slot.entryNumber, tx)
				reserved += 1
			}
		}

		const now = new Date()
		for (const doc of docs) {
			const entryNumber = assigned.get(doc.fileObjectId)?.trim()
			if (!entryNumber) continue
			const fields = registryFieldsFromEntryNumber(entryNumber)
			if (!fields) continue

			const existing = await findExistingDraft(
				apt.enpUserId,
				appointmentId,
				doc.fileObjectId,
				tx,
				entryNumber
			)
			if (existing) {
				const markedFile = parseDocumentFileObjectId(existing.description)
				const needsFileRetarget = markedFile !== doc.fileObjectId
				const needsEntryBackfill = !existing.entryNumber?.trim()
				if (needsEntryBackfill || needsFileRetarget) {
					await tx
						.update(registryActs)
						.set({
							...(needsEntryBackfill ? fields : {}),
							...(needsFileRetarget
								? {
										description: markedFile
											? rewriteRegistryActFileMarker(
													existing.description,
													markedFile,
													doc.fileObjectId
												)
											: `${MEETING_FILE_DEDUPE_PREFIX}${doc.fileObjectId}`,
										title:
											doc.displayName?.trim() ||
											doc.documentType?.trim() ||
											apt.title?.trim() ||
											"Document awaiting notarization",
									}
								: {}),
							updatedAt: now,
						})
						.where(eq(registryActs.id, existing.id))
				}
				continue
			}

			const title =
				doc.displayName?.trim() ||
				doc.documentType?.trim() ||
				apt.title?.trim() ||
				"Document awaiting notarization"
			await tx.insert(registryActs).values({
				enpUserId: apt.enpUserId,
				appointmentId,
				actNumber: fields.actNumber,
				actType: actTypeFromNotarization(doc.notarizationType ?? apt.notarizationType),
				title,
				parties: [],
				executedAt: referenceDate,
				documentUrl: null,
				bookNo: fields.bookNo,
				pageNo: fields.pageNo,
				feePhp: null,
				description: `${MEETING_FILE_DEDUPE_PREFIX}${doc.fileObjectId}`,
				scStatus: "draft",
				scSubmittedAt: null,
				scSyncedAt: null,
				scRejectionReason: null,
				scExternalRef: null,
				scEnvironment: null,
				entryNumber: fields.entryNumber,
				completionStatus: "incomplete",
				incompleteReason: AWAITING_NOTARIZATION_REASON,
				incompleteCircumstances: null,
				storageExpiresAt: computeInitialStorageExpiresAt(referenceDate),
				createdAt: now,
				updatedAt: now,
			})
			reserved += 1
		}
	}
	if (tx) await reserve(tx)
	else await db.transaction(reserve)

	if (reserved > 0) {
		log.log(
			`Reserved ${reserved} ENB slot(s) for paid quote appointment ${appointmentId.slice(0, 8)}…`
		)
	}
	return reserved
}

/** Best-effort wrapper so payment confirmation never fails on ENB reservation errors. */
export async function tryReserveEnbEntriesForPaidQuote(appointmentId: string): Promise<void> {
	try {
		await reserveEnbEntriesForPaidQuote(appointmentId)
	} catch (error) {
		log.warn(
			`ENB reservation after quote payment failed for ${appointmentId}: ${
				error instanceof Error ? error.message : String(error)
			}`
		)
	}
}
