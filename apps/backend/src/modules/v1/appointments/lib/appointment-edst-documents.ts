import { ORPCError } from "@orpc/server"
import { and, asc, eq, gt, inArray, or } from "drizzle-orm"

import {
	edstInclusiveFeePhp,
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

/** Quote paid and the certificate not yet sealed. */
const EDST_EDITABLE_APPOINTMENT_STATUSES = new Set(["confirmed", "in_session"])

type EdstDocumentRow = {
	fileObjectId: string
	displayName: string | null
	documentType: string | null
	edstCount: number
	edstTransactionNo: string | null
	edstPaidAt: Date | null
	edstAmountCentavos: number | null
}

const appointmentEdstColumns = {
	fileObjectId: appointmentDocuments.fileObjectId,
	displayName: appointmentDocuments.displayName,
	documentType: appointmentDocuments.documentType,
	edstCount: appointmentDocuments.edstCount,
	edstTransactionNo: appointmentDocuments.edstTransactionNo,
	edstPaidAt: appointmentDocuments.edstPaidAt,
	edstAmountCentavos: appointmentDocuments.edstAmountCentavos,
}

const reviewFileEdstColumns = {
	fileObjectId: documentReviewRequestFiles.fileObjectId,
	displayName: documentReviewRequestFiles.displayName,
	documentType: documentReviewRequestFiles.documentType,
	edstCount: documentReviewRequestFiles.edstCount,
	edstTransactionNo: documentReviewRequestFiles.edstTransactionNo,
	edstPaidAt: documentReviewRequestFiles.edstPaidAt,
	edstAmountCentavos: documentReviewRequestFiles.edstAmountCentavos,
}

function toEdstDocument(row: EdstDocumentRow): AppointmentEdstDocument {
	const edstCount = normalizeEdstCount(row.edstCount)
	return {
		fileObjectId: row.fileObjectId,
		displayName: row.displayName,
		documentType: row.documentType,
		edstCount,
		quotedAmountPhp: edstInclusiveFeePhp(edstCount),
		amountPhp: row.edstAmountCentavos === null ? null : row.edstAmountCentavos / 100,
		transactionNo: row.edstTransactionNo,
		paidAt: row.edstPaidAt?.toISOString() ?? null,
	}
}

function receiptValues(input: UpdateAppointmentDocumentEdst) {
	return {
		edstTransactionNo: input.transactionNo.trim(),
		edstPaidAt: new Date(input.paidAt),
		edstAmountCentavos: Math.round(input.amountPhp * 100),
	}
}

/**
 * The same uploaded file can sit on a review request and on the appointment created from it;
 * write the receipt to every row for this file so both pages and the certificate agree.
 */
async function syncReceiptAcrossSources(
	enpUserId: string,
	fileObjectId: string,
	values: ReturnType<typeof receiptValues>
) {
	const [appointmentIds, reviewIds] = await Promise.all([
		db
			.select({ id: appointments.id })
			.from(appointmentDocuments)
			.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
			.where(
				and(
					eq(appointmentDocuments.fileObjectId, fileObjectId),
					eq(appointments.enpUserId, enpUserId)
				)
			)
			.then(rows => rows.map(row => row.id)),
		db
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
			.then(rows => rows.map(row => row.id)),
	])

	await Promise.all([
		appointmentIds.length
			? db
					.update(appointmentDocuments)
					.set(values)
					.where(
						and(
							inArray(appointmentDocuments.appointmentId, appointmentIds),
							eq(appointmentDocuments.fileObjectId, fileObjectId)
						)
					)
			: null,
		reviewIds.length
			? db
					.update(documentReviewRequestFiles)
					.set(values)
					.where(
						and(
							inArray(documentReviewRequestFiles.reviewRequestId, reviewIds),
							eq(documentReviewRequestFiles.fileObjectId, fileObjectId)
						)
					)
			: null,
	])
}

/** Split REN children share the parent's instruments; edit them from the parent. */
async function loadEnpOwnedAppointment(enpUserId: string, appointmentId: string) {
	const [row] = await db
		.select({
			id: appointments.id,
			enpUserId: appointments.enpUserId,
			status: appointments.status,
			parentAppointmentId: appointments.parentAppointmentId,
		})
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: `Appointment ${appointmentId} not found` })
	if (row.enpUserId !== enpUserId) {
		throw new ORPCError("FORBIDDEN", { message: "Only the session ENP can manage eDST details" })
	}
	return row
}

export async function listAppointmentEdstDocuments(
	enpUserId: string,
	appointmentId: string
): Promise<AppointmentEdstDocumentsResponse> {
	const appointment = await loadEnpOwnedAppointment(enpUserId, appointmentId)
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

	return {
		editable: EDST_EDITABLE_APPOINTMENT_STATUSES.has(appointment.status),
		documents: rows.map(toEdstDocument),
	}
}

export async function updateAppointmentDocumentEdst(
	enpUserId: string,
	input: UpdateAppointmentDocumentEdst
): Promise<AppointmentEdstDocument> {
	const appointment = await loadEnpOwnedAppointment(enpUserId, input.id)
	if (!EDST_EDITABLE_APPOINTMENT_STATUSES.has(appointment.status)) {
		throw new ORPCError("BAD_REQUEST", {
			message:
				"eDST details can only be entered after the quote is paid and before the session ends",
		})
	}

	const rootId = appointment.parentAppointmentId ?? appointment.id
	const [row] = await db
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
	if (!row) {
		throw new ORPCError("NOT_FOUND", {
			message: "This document has no eDST stamps attached on this appointment",
		})
	}

	const values = receiptValues(input)
	await syncReceiptAcrossSources(enpUserId, input.fileObjectId, values)
	return toEdstDocument({ ...row, ...values })
}

async function loadEnpOwnedReviewRequest(enpUserId: string, reviewRequestId: string) {
	const [row] = await db
		.select({ enpUserId: documentReviewRequests.enpUserId, status: documentReviewRequests.status })
		.from(documentReviewRequests)
		.where(eq(documentReviewRequests.id, reviewRequestId))
		.limit(1)
	if (!row) throw new ORPCError("NOT_FOUND", { message: `Upload ${reviewRequestId} not found` })
	if (row.enpUserId !== enpUserId) {
		throw new ORPCError("FORBIDDEN", { message: "Only the assigned ENP can manage eDST details" })
	}
	return row
}

export async function listReviewRequestEdstDocuments(
	enpUserId: string,
	reviewRequestId: string
): Promise<AppointmentEdstDocumentsResponse> {
	const review = await loadEnpOwnedReviewRequest(enpUserId, reviewRequestId)
	const rows = await db
		.select(reviewFileEdstColumns)
		.from(documentReviewRequestFiles)
		.where(
			and(
				eq(documentReviewRequestFiles.reviewRequestId, reviewRequestId),
				gt(documentReviewRequestFiles.edstCount, 0)
			)
		)
		.orderBy(asc(documentReviewRequestFiles.sortOrder))

	return {
		editable: review.status === "approved",
		documents: rows.map(toEdstDocument),
	}
}

export async function updateReviewRequestDocumentEdst(
	enpUserId: string,
	input: UpdateAppointmentDocumentEdst
): Promise<AppointmentEdstDocument> {
	const review = await loadEnpOwnedReviewRequest(enpUserId, input.id)
	if (review.status !== "approved") {
		throw new ORPCError("BAD_REQUEST", {
			message: "eDST details can only be entered after the client pays the quote",
		})
	}

	const [row] = await db
		.select(reviewFileEdstColumns)
		.from(documentReviewRequestFiles)
		.where(
			and(
				eq(documentReviewRequestFiles.reviewRequestId, input.id),
				eq(documentReviewRequestFiles.fileObjectId, input.fileObjectId),
				gt(documentReviewRequestFiles.edstCount, 0)
			)
		)
		.limit(1)
	if (!row) {
		throw new ORPCError("NOT_FOUND", {
			message: "This document has no eDST stamps attached on this upload",
		})
	}

	const values = receiptValues(input)
	await syncReceiptAcrossSources(enpUserId, input.fileObjectId, values)
	return toEdstDocument({ ...row, ...values })
}
