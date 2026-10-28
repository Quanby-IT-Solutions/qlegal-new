import { ORPCError } from "@orpc/server"
import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm"

import {
	normalizeEdstAtcCode,
	normalizeEdstCount,
	type AppointmentEdstDocument,
	type AppointmentEdstDocumentsResponse,
	type UpdateAppointmentDocumentEdst,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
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

/** Quote paid and the certificate not yet sealed. */
const EDST_EDITABLE_APPOINTMENT_STATUSES = new Set(["confirmed", "in_session"])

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
	edstEntryNumber: string | null
}

type EdstWrite = {
	edstTransactionNo?: string
	edstPaidAt?: Date
	edstAmountCentavos?: number
	edstAtcCode?: string | null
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
	edstEntryNumber: appointmentDocuments.edstEntryNumber,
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
	edstEntryNumber: documentReviewRequestFiles.edstEntryNumber,
}

function toEdstDocument(
	row: EdstDocumentRow,
	entry?: { entryNumber: string | null; entryNumberLocked: boolean }
): AppointmentEdstDocument {
	const edstCount = normalizeEdstCount(row.edstCount)
	const stored = row.edstEntryNumber?.trim() || null
	return {
		fileObjectId: row.fileObjectId,
		displayName: row.displayName,
		documentType: row.documentType,
		edstCount,
		quotedAmountPhp:
			row.edstAmountCentavos === null ? 0 : Math.floor(row.edstAmountCentavos / 100),
		amountPhp: row.edstAmountCentavos === null ? null : row.edstAmountCentavos / 100,
		atcCode: normalizeEdstAtcCode(row.edstAtcCode),
		transactionNo: row.edstTransactionNo,
		paidAt: row.edstPaidAt?.toISOString() ?? null,
		entryNumber: entry?.entryNumber ?? stored,
		entryNumberLocked: entry?.entryNumberLocked ?? Boolean(stored),
	}
}

function receiptValues(input: UpdateAppointmentDocumentEdst): EdstWrite {
	return {
		edstTransactionNo: input.transactionNo.trim(),
		edstPaidAt: new Date(input.paidAt),
		edstAmountCentavos: Math.round(input.amountPhp * 100),
		edstAtcCode: normalizeEdstAtcCode(input.atcCode),
	}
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

	const appointmentRows = await executor
		.select({ id: appointments.id })
		.from(appointmentDocuments)
		.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
		.where(
			and(
				eq(appointmentDocuments.fileObjectId, fileObjectId),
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
				eq(documentReviewRequestFiles.fileObjectId, fileObjectId),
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
					eq(appointmentDocuments.fileObjectId, fileObjectId)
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
					eq(documentReviewRequestFiles.fileObjectId, fileObjectId)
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
 * The document being saved keeps its entry number. When it does not have one yet,
 * every stamped document on this set that is still unlocked gets the next book entry,
 * in list order, so the numbers on the card stay stable after the first save.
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

/** Split REN children share the parent's instruments; edit them from the parent. */
async function loadManagedAppointment(actorUserId: string, appointmentId: string) {
	const [row] = await db
		.select({
			id: appointments.id,
			enpUserId: appointments.enpUserId,
			status: appointments.status,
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

export async function listAppointmentEdstDocuments(
	actorUserId: string,
	appointmentId: string
): Promise<AppointmentEdstDocumentsResponse> {
	const appointment = await loadManagedAppointment(actorUserId, appointmentId)
	const enpUserId = appointment.enpUserId
	const rows = await db
		.select(appointmentEdstColumns)
		.from(appointmentDocuments)
		.where(
			and(
				eq(appointmentDocuments.appointmentId, appointment.parentAppointmentId ?? appointment.id),
				gt(appointmentDocuments.edstCount, 0)
			)
		)
		.orderBy(asc(appointmentDocuments.createdAt))
	const cursor = await loadAllocationCursor(enpUserId, appointment.scheduledAt)

	return {
		editable: EDST_EDITABLE_APPOINTMENT_STATUSES.has(appointment.status),
		documents: withPreviews(rows, cursor, appointment.scheduledAt),
	}
}

export async function updateAppointmentDocumentEdst(
	actorUserId: string,
	input: UpdateAppointmentDocumentEdst
): Promise<AppointmentEdstDocument> {
	const appointment = await loadManagedAppointment(actorUserId, input.id)
	if (!EDST_EDITABLE_APPOINTMENT_STATUSES.has(appointment.status)) {
		throw new ORPCError("BAD_REQUEST", {
			message:
				"eDST details can only be entered after the quote is paid and before the session ends",
		})
	}

	const enpUserId = appointment.enpUserId
	const rootId = appointment.parentAppointmentId ?? appointment.id
	return db.transaction(async tx => {
		await lockEnpEntryAllocation(tx, enpUserId)
		const rows = await tx
			.select(appointmentEdstColumns)
			.from(appointmentDocuments)
			.where(
				and(eq(appointmentDocuments.appointmentId, rootId), gt(appointmentDocuments.edstCount, 0))
			)
			.orderBy(asc(appointmentDocuments.createdAt))
		let target = rows.find(row => row.fileObjectId === input.fileObjectId) ?? null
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
		if (!target) {
			throw new ORPCError("NOT_FOUND", {
				message: "This document has no eDST stamps attached on this appointment",
			})
		}

		const documents = rows.some(row => row.fileObjectId === target.fileObjectId) ? rows : [target]
		const assigned = await lockMissingEntryNumbers(
			enpUserId,
			documents,
			target.fileObjectId,
			appointment.scheduledAt,
			tx
		)
		const entryNumber = target.edstEntryNumber?.trim() || assigned.get(target.fileObjectId) || null
		const values: EdstWrite = {
			...receiptValues(input),
			...(entryNumber ? { edstEntryNumber: entryNumber } : {}),
		}
		await syncEdstColumns(enpUserId, target.fileObjectId, values, tx)
		return toEdstDocument(
			{ ...target, ...values, edstEntryNumber: entryNumber },
			{ entryNumber, entryNumberLocked: Boolean(entryNumber) }
		)
	})
}

async function loadManagedReviewRequest(actorUserId: string, reviewRequestId: string) {
	const [row] = await db
		.select({
			enpUserId: documentReviewRequests.enpUserId,
			status: documentReviewRequests.status,
			approvedAppointmentId: documentReviewRequests.approvedAppointmentId,
			quoteAppointmentId: documentReviewRequests.quoteAppointmentId,
		})
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.id, reviewRequestId))
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: `Upload ${reviewRequestId} not found` })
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

export async function listReviewRequestEdstDocuments(
	actorUserId: string,
	reviewRequestId: string
): Promise<AppointmentEdstDocumentsResponse> {
	const review = await loadManagedReviewRequest(actorUserId, reviewRequestId)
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

	return {
		editable: review.status === "approved",
		documents: withPreviews(rows, cursor, referenceDate),
	}
}

export async function updateReviewRequestDocumentEdst(
	actorUserId: string,
	input: UpdateAppointmentDocumentEdst
): Promise<AppointmentEdstDocument> {
	const review = await loadManagedReviewRequest(actorUserId, input.id)
	if (review.status !== "approved") {
		throw new ORPCError("BAD_REQUEST", {
			message: "eDST details can only be entered after the client pays the quote",
		})
	}
	const enpUserId = review.enpUserId
	const referenceDate = await referenceDateForReview(review)

	return db.transaction(async tx => {
		await lockEnpEntryAllocation(tx, enpUserId)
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

		const assigned = await lockMissingEntryNumbers(
			enpUserId,
			rows,
			target.fileObjectId,
			referenceDate,
			tx
		)
		const entryNumber = target.edstEntryNumber?.trim() || assigned.get(target.fileObjectId) || null
		const values: EdstWrite = {
			...receiptValues(input),
			...(entryNumber ? { edstEntryNumber: entryNumber } : {}),
		}
		await syncEdstColumns(enpUserId, target.fileObjectId, values, tx)
		return toEdstDocument(
			{ ...target, ...values, edstEntryNumber: entryNumber },
			{ entryNumber, entryNumberLocked: Boolean(entryNumber) }
		)
	})
}
