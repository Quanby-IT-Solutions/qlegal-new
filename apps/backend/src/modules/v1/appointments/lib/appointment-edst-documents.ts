import { ORPCError } from "@orpc/server"
import { and, asc, eq, gt, inArray, or } from "drizzle-orm"

import {
	edstInclusiveFeePhp,
	normalizeEdstCount,
	type AppointmentEdstDocument,
	type AppointmentEdstDocumentsResponse,
	type UpdateAppointmentDocumentEdst,
} from "@repo/contracts"
import { appointmentDocuments, appointments } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/** Quote paid and the certificate not yet sealed. */
const EDST_EDITABLE_STATUSES = new Set(["confirmed", "in_session"])

type EdstDocumentRow = {
	fileObjectId: string
	displayName: string | null
	documentType: string | null
	edstCount: number
	edstTransactionNo: string | null
	edstPaidAt: Date | null
	edstAmountCentavos: number | null
}

const edstDocumentColumns = {
	fileObjectId: appointmentDocuments.fileObjectId,
	displayName: appointmentDocuments.displayName,
	documentType: appointmentDocuments.documentType,
	edstCount: appointmentDocuments.edstCount,
	edstTransactionNo: appointmentDocuments.edstTransactionNo,
	edstPaidAt: appointmentDocuments.edstPaidAt,
	edstAmountCentavos: appointmentDocuments.edstAmountCentavos,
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
		.select(edstDocumentColumns)
		.from(appointmentDocuments)
		.where(
			and(
				eq(appointmentDocuments.appointmentId, appointment.parentAppointmentId ?? appointment.id),
				gt(appointmentDocuments.edstCount, 0)
			)
		)
		.orderBy(asc(appointmentDocuments.createdAt))

	return {
		editable: EDST_EDITABLE_STATUSES.has(appointment.status),
		documents: rows.map(toEdstDocument),
	}
}

export async function updateAppointmentDocumentEdst(
	enpUserId: string,
	input: UpdateAppointmentDocumentEdst
): Promise<AppointmentEdstDocument> {
	const appointment = await loadEnpOwnedAppointment(enpUserId, input.id)
	if (!EDST_EDITABLE_STATUSES.has(appointment.status)) {
		throw new ORPCError("BAD_REQUEST", {
			message: "eDST details can only be entered after the quote is paid and before the session ends",
		})
	}

	const rootId = appointment.parentAppointmentId ?? appointment.id
	const familyIds = await db
		.select({ id: appointments.id })
		.from(appointments)
		.where(or(eq(appointments.id, rootId), eq(appointments.parentAppointmentId, rootId)))
		.then(rows => rows.map(row => row.id))

	const updated = await db
		.update(appointmentDocuments)
		.set({
			edstTransactionNo: input.transactionNo.trim(),
			edstPaidAt: new Date(input.paidAt),
			edstAmountCentavos: Math.round(input.amountPhp * 100),
		})
		.where(
			and(
				inArray(appointmentDocuments.appointmentId, familyIds),
				eq(appointmentDocuments.fileObjectId, input.fileObjectId),
				gt(appointmentDocuments.edstCount, 0)
			)
		)
		.returning(edstDocumentColumns)

	const row = updated.find(r => r.fileObjectId === input.fileObjectId)
	if (!row) {
		throw new ORPCError("NOT_FOUND", {
			message: "This document has no eDST stamps attached on this appointment",
		})
	}
	return toEdstDocument(row)
}
