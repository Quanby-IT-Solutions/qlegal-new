import { ORPCError } from "@orpc/server"
import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm"

import {
	edstStampsToPersistedRows,
	normalizeEdstAtcCode,
	normalizeEdstCount,
	resolveEdstStampsFromRow,
	resolveUpdateEdstStamps,
	sumEdstStampsAmountPhp,
	type AppointmentEdstDocument,
	type AppointmentEdstDocumentsResponse,
	type EdstStampRow,
	type UpdateAppointmentDocumentEdst,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	quicksignProjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	allocateEnbEntries,
	previewEntryNumbers,
} from "@/modules/v1/registry/lib/enb-entry-allocation"
import {
	loadAllocationCursor,
	lockEnpEntryAllocation,
} from "@/modules/v1/registry/lib/enb-entry-allocation.db"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import { loadEdstAppointmentScope, loadEdstFinalizedRecords } from "./edst-finalized-load"
import {
	EDST_FINALIZED_READONLY_MESSAGE,
	edstDocumentFinalized,
	edstSetFinalized,
	type EdstFinalizedFile,
} from "./edst-finalized-state"

/** Quote paid and the certificate not yet sealed. */
const EDST_EDITABLE_APPOINTMENT_STATUSES = new Set(["confirmed", "in_session"])

const EDST_APPOINTMENT_CLOSED_MESSAGE =
	"eDST details can only be entered after the quote is paid and before the session ends"

const EDST_REVIEW_UNPAID_MESSAGE =
	"eDST details can only be entered after the client pays the quote"

function guardFiles(
	rows: EdstDocumentRow[],
	fallbackNotarizationType: string | null
): EdstFinalizedFile[] {
	return rows.map(row => ({
		fileObjectId: row.fileObjectId,
		documentType: row.documentType,
		notarizationType: row.notarizationType ?? fallbackNotarizationType,
		quicksignProjectId: row.quicksignProjectId ?? null,
	}))
}

function assertEdstNotFinalized(finalized: boolean) {
	if (!finalized) return
	throw new ORPCError("CONFLICT", { message: EDST_FINALIZED_READONLY_MESSAGE })
}

type EntryExecutor = Pick<typeof db, "select" | "execute" | "update">

type EdstDocumentRow = {
	fileObjectId: string
	displayName: string | null
	documentType: string | null
	edstCount: number
	edstTransactionNo: string | null
	edstPaidAt: Date | null
	edstAmountCentavos: number | null
	edstAtcCode: string | null
	edstStamps: EdstStampRow[] | null
	edstEntryNumber: string | null
	notarizationType: string | null
	quicksignProjectId?: string | null
}

type EdstWrite = {
	edstTransactionNo?: string
	edstPaidAt?: Date
	edstAmountCentavos?: number
	edstAtcCode?: string | null
	edstStamps?: EdstStampRow[]
	edstEntryNumber?: string
}

const appointmentEdstColumns = {
	fileObjectId: appointmentDocuments.fileObjectId,
	displayName: appointmentDocuments.displayName,
	documentType: appointmentDocuments.documentType,
	edstCount: appointmentDocuments.edstCount,
	edstTransactionNo: appointmentDocuments.edstTransactionNo,
	edstPaidAt: appointmentDocuments.edstPaidAt,
	edstAmountCentavos: appointmentDocuments.edstAmountCentavos,
	edstAtcCode: appointmentDocuments.edstAtcCode,
	edstStamps: appointmentDocuments.edstStamps,
	edstEntryNumber: appointmentDocuments.edstEntryNumber,
	notarizationType: appointmentDocuments.notarizationType,
}

const reviewFileEdstColumns = {
	fileObjectId: documentReviewRequestFiles.fileObjectId,
	displayName: documentReviewRequestFiles.displayName,
	documentType: documentReviewRequestFiles.documentType,
	edstCount: documentReviewRequestFiles.edstCount,
	edstTransactionNo: documentReviewRequestFiles.edstTransactionNo,
	edstPaidAt: documentReviewRequestFiles.edstPaidAt,
	edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
	edstAtcCode: documentReviewRequestFiles.edstAtcCode,
	edstStamps: documentReviewRequestFiles.edstStamps,
	edstEntryNumber: documentReviewRequestFiles.edstEntryNumber,
	notarizationType: documentReviewRequestFiles.notarizationType,
	quicksignProjectId: documentReviewRequestFiles.quicksignProjectId,
}

function toEdstDocument(
	row: EdstDocumentRow,
	entry?: { entryNumber: string | null; entryNumberLocked: boolean }
): AppointmentEdstDocument {
	const edstCount = normalizeEdstCount(row.edstCount)
	const stamps = resolveEdstStampsFromRow(row)
	const sumPhp = stamps.length > 0 ? sumEdstStampsAmountPhp(stamps) : null
	const stored = row.edstEntryNumber?.trim() || null
	const legacyPhp =
		row.edstAmountCentavos === null ? null : Math.floor(row.edstAmountCentavos / 100)
	return {
		fileObjectId: row.fileObjectId,
		displayName: row.displayName,
		documentType: row.documentType,
		edstCount,
		stamps,
		quotedAmountPhp: sumPhp ?? legacyPhp ?? 0,
		amountPhp: sumPhp ?? legacyPhp,
		atcCode: stamps[0]?.atcCode ?? normalizeEdstAtcCode(row.edstAtcCode),
		transactionNo: row.edstTransactionNo,
		paidAt: row.edstPaidAt?.toISOString() ?? null,
		entryNumber: entry?.entryNumber ?? stored,
		entryNumberLocked: entry?.entryNumberLocked ?? Boolean(stored),
	}
}

function receiptValues(
	input: UpdateAppointmentDocumentEdst,
	expectedCount: number
): EdstWrite {
	const stamps = resolveUpdateEdstStamps(input, expectedCount)
	if (stamps.length === 0) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Enter the eDST amount and ATC code.",
		})
	}
	// Stamp quantity (`edstCount`) is metadata from the quote. BIR details are one shared
	// transaction (amount + ATC + txn + paidAt) for the instrument — not one row per stamp.
	// A single stamp is already the document DST total (do not multiply by edstCount).
	const amountPhp = sumEdstStampsAmountPhp(stamps)
	const shared = stamps[0]!
	return {
		edstTransactionNo: input.transactionNo.trim(),
		edstPaidAt: new Date(input.paidAt),
		edstAmountCentavos: amountPhp * 100,
		edstAtcCode: shared.atcCode ?? null,
		edstStamps: edstStampsToPersistedRows([{ amountPhp, atcCode: shared.atcCode }]),
	}
}

/**
 * IEN QuickSign / meeting bootstrap copies the PDF to a new fileObjectId while the receipt is
 * saved on the original upload. Keep both IDs in the sync set so appointment rows and the
 * certificate stamp resolver see the same BIR details.
 */
async function linkedEdstFileObjectIds(
	enpUserId: string,
	fileObjectId: string,
	executor: EntryExecutor
): Promise<string[]> {
	const ids = new Set<string>([fileObjectId])

	const fromReview = await executor
		.select({ qsFileId: quicksignProjects.documentFileObjectId })
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.innerJoin(
			quicksignProjects,
			eq(quicksignProjects.id, documentReviewRequestFiles.quicksignProjectId)
		)
		.where(
			and(
				eq(documentReviewRequestFiles.fileObjectId, fileObjectId),
				eq(documentReviewRequests.enpUserId, enpUserId),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
	for (const row of fromReview) {
		const qsFileId = row.qsFileId?.trim()
		if (qsFileId) ids.add(qsFileId)
	}

	const fromSigningCopy = await executor
		.select({ reviewFileId: documentReviewRequestFiles.fileObjectId })
		.from(quicksignProjects)
		.innerJoin(
			documentReviewRequestFiles,
			eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjects.id)
		)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				eq(quicksignProjects.documentFileObjectId, fileObjectId),
				eq(documentReviewRequests.enpUserId, enpUserId),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
	for (const row of fromSigningCopy) {
		const reviewFileId = row.reviewFileId?.trim()
		if (reviewFileId) ids.add(reviewFileId)
	}

	return [...ids]
}

/**
 * The same uploaded file can sit on a review request and on the appointment created from it;
 * write the receipt to every row for this file so both pages and the certificate agree.
 * Queries run one at a time so this is safe inside a transaction client.
 */
async function syncEdstColumns(
	enpUserId: string,
	fileObjectId: string,
	values: EdstWrite,
	executor: EntryExecutor = db
) {
	if (Object.keys(values).length === 0) return

	const fileIds = await linkedEdstFileObjectIds(enpUserId, fileObjectId, executor)

	for (const linkedFileId of fileIds) {
		const appointmentRows = await executor
			.select({ id: appointments.id })
			.from(appointmentDocuments)
			.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
			.where(
				and(
					eq(appointmentDocuments.fileObjectId, linkedFileId),
					eq(appointments.enpUserId, enpUserId)
				)
			)
		const reviewRows = await executor
			.select({ id: documentReviewRequests.id })
			.from(documentReviewRequestFiles)
			.innerJoin(
				documentReviewRequests,
				eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
			)
			.where(
				and(
					eq(documentReviewRequestFiles.fileObjectId, linkedFileId),
					eq(documentReviewRequests.enpUserId, enpUserId)
				)
			)

		const appointmentIds = appointmentRows.map(row => row.id)
		const reviewIds = reviewRows.map(row => row.id)
		if (appointmentIds.length) {
			await executor
				.update(appointmentDocuments)
				.set(values)
				.where(
					and(
						inArray(appointmentDocuments.appointmentId, appointmentIds),
						eq(appointmentDocuments.fileObjectId, linkedFileId)
					)
				)
		}
		if (reviewIds.length) {
			await executor
				.update(documentReviewRequestFiles)
				.set(values)
				.where(
					and(
						inArray(documentReviewRequestFiles.reviewRequestId, reviewIds),
						eq(documentReviewRequestFiles.fileObjectId, linkedFileId)
					)
				)
		}
	}

	// Receipt saves only — not entry-number locks. Unplotted drafts may hold a stamp baked
	// before this receipt existed; drop the UUID so the next create/plot fills eDST.
	if (values.edstTransactionNo || values.edstPaidAt) {
		await executor
			.update(quicksignProjects)
			.set({
				doconchainProjectUuid: null,
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(quicksignProjects.enpUserId, enpUserId),
					inArray(quicksignProjects.documentFileObjectId, fileIds),
					isNull(quicksignProjects.plotCompletedAt),
					eq(quicksignProjects.status, "draft")
				)
			)
	}
}

function withPreviews(
	rows: EdstDocumentRow[],
	cursor: Awaited<ReturnType<typeof loadAllocationCursor>>,
	referenceDate: Date
) {
	const previewed = previewEntryNumbers(
		rows.map(row => ({ ...row, entryNumber: row.edstEntryNumber?.trim() || null })),
		cursor,
		referenceDate
	)
	return previewed.map(row =>
		toEdstDocument(row, {
			entryNumber: row.entryNumber,
			entryNumberLocked: row.entryNumberLocked,
		})
	)
}

/**
 * The document being saved keeps its entry number. Quote payment already locks numbers;
 * this only allocates for legacy unlocked rows so the card stays stable after the first save.
 */
async function lockMissingEntryNumbers(
	enpUserId: string,
	rows: EdstDocumentRow[],
	targetFileObjectId: string,
	referenceDate: Date,
	executor: EntryExecutor
): Promise<Map<string, string>> {
	const assigned = new Map<string, string>()
	const target = rows.find(row => row.fileObjectId === targetFileObjectId)
	if (!target || target.edstEntryNumber?.trim()) return assigned

	const missing = rows.filter(row => !row.edstEntryNumber?.trim())
	if (!missing.length) return assigned

	const cursor = await loadAllocationCursor(enpUserId, referenceDate, executor)
	const slots = allocateEnbEntries(cursor, missing.length, referenceDate)
	for (let index = 0; index < missing.length; index++) {
		const entryNumber = slots[index]?.entryNumber
		const fileObjectId = missing[index]?.fileObjectId
		if (!entryNumber || !fileObjectId) continue
		assigned.set(fileObjectId, entryNumber)
		if (fileObjectId === targetFileObjectId) continue
		await syncEdstColumns(enpUserId, fileObjectId, { edstEntryNumber: entryNumber }, executor)
	}
	return assigned
}

/** The client may read receipt status so Start REN stays disabled until it is saved. */
async function loadReadableAppointment(actorUserId: string, appointmentId: string) {
	const [row] = await db
		.select({
			id: appointments.id,
			enpUserId: appointments.enpUserId,
			clientUserId: appointments.clientUserId,
			status: appointments.status,
			kind: appointments.kind,
			sessionMode: appointments.sessionMode,
			enbSigningStatus: appointments.enbSigningStatus,
			notarizationType: appointments.notarizationType,
			parentAppointmentId: appointments.parentAppointmentId,
			scheduledAt: appointments.scheduledAt,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
	const canEdit =
		row.enpUserId === actorUserId || (await secretaryCanActForEnp(actorUserId, row.enpUserId))
	if (!canEdit && row.clientUserId !== actorUserId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Only the session ENP or an assigned secretary can manage eDST details",
		})
	}
	return { ...row, canEdit }
}

/** Split REN children share the parent's instruments; edit them from the parent. */
async function loadManagedAppointment(actorUserId: string, appointmentId: string) {
	const [row] = await db
		.select({
			id: appointments.id,
			enpUserId: appointments.enpUserId,
			status: appointments.status,
			kind: appointments.kind,
			sessionMode: appointments.sessionMode,
			enbSigningStatus: appointments.enbSigningStatus,
			notarizationType: appointments.notarizationType,
			parentAppointmentId: appointments.parentAppointmentId,
			scheduledAt: appointments.scheduledAt,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
	if (row.enpUserId !== actorUserId && !(await secretaryCanActForEnp(actorUserId, row.enpUserId))) {
		throw new ORPCError("FORBIDDEN", {
			message: "Only the session ENP or an assigned secretary can manage eDST details",
		})
	}
	return row
}

async function referenceDateForReview(review: {
	approvedAppointmentId: string | null
	quoteAppointmentId: string | null
}): Promise<Date> {
	const appointmentId = review.approvedAppointmentId ?? review.quoteAppointmentId
	if (!appointmentId) return new Date()
	const [appointment] = await db
		.select({ scheduledAt: appointments.scheduledAt })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	return appointment?.scheduledAt ?? new Date()
}

/**
 * IEN quote appointments are payment shells with no copied instruments.
 * The stamps stay on the upload that created the shell.
 */
async function loadLinkedReviewEdst(
	appointmentId: string,
	executor: EntryExecutor = db
): Promise<{ reviewId: string | null; rows: EdstDocumentRow[] }> {
	const [review] = await executor
		.select({ id: documentReviewRequests.id })
		.from(documentReviewRequests)
		.where(
			or(
				eq(documentReviewRequests.approvedAppointmentId, appointmentId),
				eq(documentReviewRequests.quoteAppointmentId, appointmentId)
			)
		)
		.limit(1)
	if (!review) return { reviewId: null, rows: [] }

	const rows = await executor
		.select(reviewFileEdstColumns)
		.from(documentReviewRequestFiles)
		.where(
			and(
				eq(documentReviewRequestFiles.reviewRequestId, review.id),
				gt(documentReviewRequestFiles.edstCount, 0),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
		.orderBy(asc(documentReviewRequestFiles.sortOrder))
	return { reviewId: review.id, rows }
}

export async function listAppointmentEdstDocuments(
	actorUserId: string,
	appointmentId: string
): Promise<AppointmentEdstDocumentsResponse> {
	const appointment = await loadReadableAppointment(actorUserId, appointmentId)
	const enpUserId = appointment.enpUserId
	const rootId = appointment.parentAppointmentId ?? appointment.id
	const appointmentRows = await db
		.select(appointmentEdstColumns)
		.from(appointmentDocuments)
		.where(
			and(eq(appointmentDocuments.appointmentId, rootId), gt(appointmentDocuments.edstCount, 0))
		)
		.orderBy(asc(appointmentDocuments.createdAt))
	const rows = appointmentRows.length ? appointmentRows : (await loadLinkedReviewEdst(rootId)).rows
	const cursor = await loadAllocationCursor(enpUserId, appointment.scheduledAt)
	const baseEditable =
		appointment.canEdit && EDST_EDITABLE_APPOINTMENT_STATUSES.has(appointment.status)
	const finalized = baseEditable
		? edstSetFinalized({
				...(await loadEdstFinalizedRecords(db, {
					enpUserId,
					appointmentIds: await loadEdstAppointmentScope(db, {
						rootId,
						appointmentId: appointment.id,
					}),
					files: rows,
				})),
				files: guardFiles(rows, appointment.notarizationType),
			})
		: false

	return {
		editable: baseEditable && !finalized,
		documents: withPreviews(rows, cursor, appointment.scheduledAt),
	}
}

export async function updateAppointmentDocumentEdst(
	actorUserId: string,
	input: UpdateAppointmentDocumentEdst
): Promise<AppointmentEdstDocument> {
	const appointment = await loadManagedAppointment(actorUserId, input.id)
	if (!EDST_EDITABLE_APPOINTMENT_STATUSES.has(appointment.status)) {
		throw new ORPCError("BAD_REQUEST", { message: EDST_APPOINTMENT_CLOSED_MESSAGE })
	}

	const enpUserId = appointment.enpUserId
	const rootId = appointment.parentAppointmentId ?? appointment.id
	return db.transaction(async tx => {
		await lockEnpEntryAllocation(tx, enpUserId)
		let rows: EdstDocumentRow[] = await tx
			.select(appointmentEdstColumns)
			.from(appointmentDocuments)
			.where(
				and(eq(appointmentDocuments.appointmentId, rootId), gt(appointmentDocuments.edstCount, 0))
			)
			.orderBy(asc(appointmentDocuments.createdAt))
		let target: EdstDocumentRow | null =
			rows.find(row => row.fileObjectId === input.fileObjectId) ?? null
		if (!target) {
			const [fallback] = await tx
				.select(appointmentEdstColumns)
				.from(appointmentDocuments)
				.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
				.where(
					and(
						or(eq(appointments.id, rootId), eq(appointments.parentAppointmentId, rootId)),
						eq(appointmentDocuments.fileObjectId, input.fileObjectId),
						gt(appointmentDocuments.edstCount, 0)
					)
				)
				.limit(1)
			target = fallback ?? null
		}
		let linkedReviewId: string | null = null
		if (!target) {
			const linked = await loadLinkedReviewEdst(rootId, tx)
			target = linked.rows.find(row => row.fileObjectId === input.fileObjectId) ?? null
			if (target) {
				rows = linked.rows
				linkedReviewId = linked.reviewId
			}
		}
		if (!target) {
			throw new ORPCError("NOT_FOUND", {
				message: "This document has no eDST stamps attached on this appointment",
			})
		}

		const documents = rows.some(row => row.fileObjectId === target.fileObjectId) ? rows : [target]
		const records = await loadEdstFinalizedRecords(tx, {
			enpUserId,
			appointmentIds: await loadEdstAppointmentScope(tx, { rootId, appointmentId: appointment.id }),
			files: documents,
		})
		const fresh = records.appointments.find(row => row.id === appointment.id)
		if (!fresh) {
			throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointment.id} not found` })
		}
		if (!EDST_EDITABLE_APPOINTMENT_STATUSES.has(fresh.status)) {
			throw new ORPCError("BAD_REQUEST", { message: EDST_APPOINTMENT_CLOSED_MESSAGE })
		}
		assertEdstNotFinalized(
			edstDocumentFinalized({
				appointments: records.appointments,
				projects: records.projects,
				scopeAppointmentIds: records.scopeAppointmentIds,
				file: guardFiles([target], appointment.notarizationType)[0]!,
			})
		)
		const assigned = await lockMissingEntryNumbers(
			enpUserId,
			documents,
			target.fileObjectId,
			appointment.scheduledAt,
			tx
		)
		const entryNumber = target.edstEntryNumber?.trim() || assigned.get(target.fileObjectId) || null
		const values: EdstWrite = {
			...receiptValues(input, normalizeEdstCount(target.edstCount)),
			...(entryNumber ? { edstEntryNumber: entryNumber } : {}),
		}
		await syncEdstColumns(enpUserId, target.fileObjectId, values, tx)
		// Saving View Details stamps the review so session start can require it (SE-1).
		// IEN payment shells keep their stamps on the upload, so stamp that review too.
		await tx
			.update(appointments)
			.set({ detailsReviewedAt: new Date() })
			.where(eq(appointments.id, rootId))
		if (linkedReviewId) {
			await tx
				.update(documentReviewRequests)
				.set({ detailsReviewedAt: new Date() })
				.where(eq(documentReviewRequests.id, linkedReviewId))
		}
		return toEdstDocument(
			{ ...target, ...values, edstEntryNumber: entryNumber },
			{ entryNumber, entryNumberLocked: Boolean(entryNumber) }
		)
	})
}

async function loadReviewRequestEdstRow(reviewRequestId: string) {
	const [row] = await db
		.select({
			enpUserId: documentReviewRequests.enpUserId,
			clientUserId: documentReviewRequests.clientUserId,
			status: documentReviewRequests.status,
			notarizationType: documentReviewRequests.notarizationType,
			approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
			quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
		})
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.id, reviewRequestId))
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: `Upload ${reviewRequestId} not found` })
	return row
}

async function loadManagedReviewRequest(actorUserId: string, reviewRequestId: string) {
	const row = await loadReviewRequestEdstRow(reviewRequestId)
	const enpUserId = row.enpUserId
	if (
		!enpUserId ||
		(enpUserId !== actorUserId && !(await secretaryCanActForEnp(actorUserId, enpUserId)))
	) {
		throw new ORPCError("FORBIDDEN", {
			message: "Only the assigned ENP or secretary can manage eDST details",
		})
	}
	return { ...row, enpUserId }
}

/** The client may read receipt status so Open IEN session stays disabled until it is saved. */
async function loadReadableReviewRequest(actorUserId: string, reviewRequestId: string) {
	const row = await loadReviewRequestEdstRow(reviewRequestId)
	const enpUserId = row.enpUserId
	const canEdit = Boolean(
		enpUserId &&
		(enpUserId === actorUserId || (await secretaryCanActForEnp(actorUserId, enpUserId)))
	)
	if (!canEdit && row.clientUserId !== actorUserId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Only the assigned ENP or secretary can manage eDST details",
		})
	}
	if (!enpUserId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Only the assigned ENP or secretary can manage eDST details",
		})
	}
	return { ...row, enpUserId, canEdit }
}

export async function listReviewRequestEdstDocuments(
	actorUserId: string,
	reviewRequestId: string
): Promise<AppointmentEdstDocumentsResponse> {
	const review = await loadReadableReviewRequest(actorUserId, reviewRequestId)
	const referenceDate = await referenceDateForReview(review)
	const rows = await db
		.select(reviewFileEdstColumns)
		.from(documentReviewRequestFiles)
		.where(
			and(
				eq(documentReviewRequestFiles.reviewRequestId, reviewRequestId),
				gt(documentReviewRequestFiles.edstCount, 0),
				isNull(documentReviewRequestFiles.removedAt)
			)
		)
		.orderBy(asc(documentReviewRequestFiles.sortOrder))
	const cursor = await loadAllocationCursor(review.enpUserId, referenceDate)
	const baseEditable = review.canEdit && review.status === "approved"
	const finalized = baseEditable
		? edstSetFinalized({
				...(await loadEdstFinalizedRecords(db, {
					enpUserId: review.enpUserId,
					appointmentIds: [review.approvedAppointmentId, review.quoteAppointmentId],
					files: rows,
				})),
				files: guardFiles(rows, review.notarizationType),
			})
		: false

	return {
		editable: baseEditable && !finalized,
		documents: withPreviews(rows, cursor, referenceDate),
	}
}

export async function updateReviewRequestDocumentEdst(
	actorUserId: string,
	input: UpdateAppointmentDocumentEdst
): Promise<AppointmentEdstDocument> {
	const review = await loadManagedReviewRequest(actorUserId, input.id)
	if (review.status !== "approved") {
		throw new ORPCError("BAD_REQUEST", { message: EDST_REVIEW_UNPAID_MESSAGE })
	}
	const enpUserId = review.enpUserId
	const referenceDate = await referenceDateForReview(review)

	return db.transaction(async tx => {
		await lockEnpEntryAllocation(tx, enpUserId)
		const [freshReview] = await tx
			.select({ status: documentReviewRequests.status })
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, input.id))
			.limit(1)
		if (!freshReview) {
			throw new ORPCError("NOT_FOUND", { message: `Upload ${input.id} not found` })
		}
		if (freshReview.status !== "approved") {
			throw new ORPCError("BAD_REQUEST", { message: EDST_REVIEW_UNPAID_MESSAGE })
		}
		const rows = await tx
			.select(reviewFileEdstColumns)
			.from(documentReviewRequestFiles)
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, input.id),
					gt(documentReviewRequestFiles.edstCount, 0),
					isNull(documentReviewRequestFiles.removedAt)
				)
			)
			.orderBy(asc(documentReviewRequestFiles.sortOrder))
		const target = rows.find(row => row.fileObjectId === input.fileObjectId) ?? null
		if (!target) {
			throw new ORPCError("NOT_FOUND", {
				message: "This document has no eDST stamps attached on this upload",
			})
		}

		const records = await loadEdstFinalizedRecords(tx, {
			enpUserId,
			appointmentIds: [review.approvedAppointmentId, review.quoteAppointmentId],
			files: rows,
		})
		assertEdstNotFinalized(
			edstDocumentFinalized({
				appointments: records.appointments,
				projects: records.projects,
				scopeAppointmentIds: records.scopeAppointmentIds,
				file: guardFiles([target], review.notarizationType)[0]!,
			})
		)

		const assigned = await lockMissingEntryNumbers(
			enpUserId,
			rows,
			target.fileObjectId,
			referenceDate,
			tx
		)
		const entryNumber = target.edstEntryNumber?.trim() || assigned.get(target.fileObjectId) || null
		const values: EdstWrite = {
			...receiptValues(input, normalizeEdstCount(target.edstCount)),
			...(entryNumber ? { edstEntryNumber: entryNumber } : {}),
		}
		await syncEdstColumns(enpUserId, target.fileObjectId, values, tx)
		// Saving View Details stamps the upload so Open IEN session can require it (SE-1).
		await tx
			.update(documentReviewRequests)
			.set({ detailsReviewedAt: new Date() })
			.where(eq(documentReviewRequests.id, input.id))
		return toEdstDocument(
			{ ...target, ...values, edstEntryNumber: entryNumber },
			{ entryNumber, entryNumberLocked: Boolean(entryNumber) }
		)
	})
}
