import { BadGatewayException, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, eq, isNull, sql } from "drizzle-orm"

import type { MeetingClientKycId, MeetingClientKycImage } from "@repo/contracts"
import { documentSigningInputFromUnknown } from "@repo/contracts"
import {
	appointments,
	clientProfiles,
	fileObjects,
	hypervergeTransactions,
	meetingSignatureRequests,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { FilesService } from "@/modules/v1/files/files.service"
import { reviewFileSigningDetailsForAppointmentFile } from "@/modules/v1/quicksign/lib/review-file-signing-mode"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import { resolveDocumentKycSubject } from "./resolve-document-kyc-subject"

export type MeetingKycImageSide = "front" | "back"

const KYC_IMAGE_LOAD_ERROR = "Could not load the government ID."

async function assertEnpCanViewMeetingClientKyc(
	ctx: QlegalSessionContext,
	apt: { enpUserId: string }
): Promise<void> {
	if (ctx.userId === apt.enpUserId) return
	if (await secretaryCanActForEnp(ctx.userId, apt.enpUserId)) return
	throw new ORPCError("FORBIDDEN", { message: "You cannot access this meeting client ID" })
}

async function signClientKycIdImage(
	files: FilesService,
	fileId: string | null | undefined,
	ownerUserId: string,
	expiresInSeconds: number
): Promise<MeetingClientKycImage | null> {
	if (!fileId) return null

	const [file] = await db
		.select({
			id: fileObjects.id,
			mime: fileObjects.mime,
			purpose: fileObjects.purpose,
			ownerUserId: fileObjects.ownerUserId,
		})
		.from(fileObjects)
		.where(and(eq(fileObjects.id, fileId), isNull(fileObjects.deletedAt)))
		.limit(1)

	if (!file || file.purpose !== "kyc_id" || file.ownerUserId !== ownerUserId) {
		return null
	}

	const signed = await files.getSignedDownloadUrlById(file.id, expiresInSeconds)
	return {
		fileObjectId: file.id,
		contentType:
			typeof file.mime === "string" && file.mime.trim() ? file.mime.trim() : "image/jpeg",
		url: signed.url,
		expiresInSeconds: signed.expiresInSeconds,
	}
}

async function loadKycPayloadForUser(input: {
	files: FilesService
	userId: string
	displayName: string
}): Promise<MeetingClientKycId> {
	const clientName = input.displayName.trim() || "Client"
	const [profile] = await db
		.select({
			governmentIdType: clientProfiles.governmentIdType,
			latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
		})
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, input.userId))
		.limit(1)

	const governmentIdType = profile?.governmentIdType?.trim() || null
	const empty: MeetingClientKycId = {
		clientName,
		governmentIdType,
		front: null,
		back: null,
	}

	const txnId = profile?.latestHypervergeTxnId
	if (!txnId) return empty

	const [txn] = await db
		.select({
			userId: hypervergeTransactions.userId,
			idImageFileId: hypervergeTransactions.idImageFileId,
			idImageBackFileId: hypervergeTransactions.idImageBackFileId,
		})
		.from(hypervergeTransactions)
		.where(
			and(
				eq(hypervergeTransactions.id, txnId),
				eq(hypervergeTransactions.status, "success"),
				isNull(hypervergeTransactions.deletedAt)
			)
		)
		.limit(1)

	if (!txn || txn.userId !== input.userId) return empty

	const expiresInSeconds = 900
	const [front, back] = await Promise.all([
		signClientKycIdImage(input.files, txn.idImageFileId, input.userId, expiresInSeconds),
		signClientKycIdImage(input.files, txn.idImageBackFileId, input.userId, expiresInSeconds),
	])

	return { clientName, governmentIdType, front, back }
}

async function resolveSubjectForMeetingDocument(input: {
	meetingId: string
	documentId: string
	bookingClientUserId: string
	bookingClientDisplayName: string
}): Promise<{ userId: string | null; displayName: string }> {
	const details = await reviewFileSigningDetailsForAppointmentFile(
		input.meetingId,
		input.documentId
	)
	const parsed = documentSigningInputFromUnknown(details)

	const msrRows = await db
		.select({
			signerUserId: meetingSignatureRequests.signerUserId,
			signingOrder: meetingSignatureRequests.signingOrder,
		})
		.from(meetingSignatureRequests)
		.where(
			and(
				eq(meetingSignatureRequests.appointmentId, input.meetingId),
				eq(meetingSignatureRequests.documentFileObjectId, input.documentId),
				eq(meetingSignatureRequests.signerRole, "principal")
			)
		)
		.orderBy(asc(meetingSignatureRequests.signingOrder))

	let subject = resolveDocumentKycSubject({
		bookingClientUserId: input.bookingClientUserId,
		bookingClientDisplayName: input.bookingClientDisplayName,
		parties: parsed?.parties ?? null,
		msrPrincipals: msrRows,
	})

	if (subject.source === "party_principal" && !subject.userId && subject.partyEmail) {
		const [matched] = await db
			.select({ id: users.id, name: users.name })
			.from(users)
			.where(
				and(sql`lower(${users.email}) = ${subject.partyEmail}`, isNull(users.deletedAt))
			)
			.limit(1)
		if (matched) {
			subject = {
				...subject,
				userId: matched.id,
				displayName: matched.name?.trim() || subject.displayName,
			}
		}
	}

	if (subject.userId && subject.source === "msr_principal") {
		const [u] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, subject.userId))
			.limit(1)
		const name = u?.name?.trim()
		if (name) subject = { ...subject, displayName: name }
	}

	return { userId: subject.userId, displayName: subject.displayName }
}

/**
 * Signed client KYC ID images for the ENP in-meeting document preview dialog.
 * Authorized for the appointment ENP (or their secretary) only.
 * When the opened document marks the uploader requester-only, returns the first
 * principal signer's KYC instead of the booking client's.
 */
export async function getMeetingClientKycIdForEnp(input: {
	ctx: QlegalSessionContext
	meetingId: string
	documentId: string
	files: FilesService
	clientDisplayName: string
}): Promise<MeetingClientKycId> {
	const { ctx, meetingId, documentId, files, clientDisplayName } = input

	const [apt] = await db
		.select({
			id: appointments.id,
			enpUserId: appointments.enpUserId,
			clientUserId: appointments.clientUserId,
		})
		.from(appointments)
		.where(eq(appointments.id, meetingId))
		.limit(1)

	if (!apt) throw new ORPCError("NOT_FOUND", { message: `Meeting ${meetingId} not found` })

	await assertEnpCanViewMeetingClientKyc(ctx, apt)

	const subject = await resolveSubjectForMeetingDocument({
		meetingId,
		documentId,
		bookingClientUserId: apt.clientUserId,
		bookingClientDisplayName: clientDisplayName,
	})

	if (!subject.userId) {
		return {
			clientName: subject.displayName,
			governmentIdType: null,
			front: null,
			back: null,
		}
	}

	return loadKycPayloadForUser({
		files,
		userId: subject.userId,
		displayName: subject.displayName,
	})
}

/**
 * Stream one client KYC image through the API after the same ENP/secretary check
 * used by {@link getMeetingClientKycIdForEnp}. Browsers must not load the signed
 * storage URL directly.
 */
export async function openMeetingClientKycImageForEnp(input: {
	ctx: QlegalSessionContext
	meetingId: string
	documentId: string
	files: FilesService
	side: MeetingKycImageSide
}) {
	const kyc = await getMeetingClientKycIdForEnp({
		ctx: input.ctx,
		meetingId: input.meetingId,
		documentId: input.documentId,
		files: input.files,
		clientDisplayName: "",
	})
	const image = input.side === "front" ? kyc.front : kyc.back
	if (!image) {
		throw new ORPCError("NOT_FOUND", { message: KYC_IMAGE_LOAD_ERROR })
	}

	try {
		const opened = await input.files.openDownloadStreamById(image.fileObjectId)
		const contentType = image.contentType.startsWith("image/")
			? image.contentType
			: opened.contentType
		return { ...opened, contentType }
	} catch (error) {
		if (error instanceof NotFoundException || error instanceof BadGatewayException) {
			throw new ORPCError("NOT_FOUND", { message: KYC_IMAGE_LOAD_ERROR })
		}
		throw error
	}
}
