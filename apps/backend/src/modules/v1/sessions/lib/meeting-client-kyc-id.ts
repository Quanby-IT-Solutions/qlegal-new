import { BadGatewayException, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import type { MeetingClientKycId, MeetingClientKycImage } from "@repo/contracts"
import { appointments, clientProfiles, fileObjects, hypervergeTransactions } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { FilesService } from "@/modules/v1/files/files.service"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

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
	clientUserId: string,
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

	if (!file || file.purpose !== "kyc_id" || file.ownerUserId !== clientUserId) {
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

/**
 * Signed client KYC ID images for the ENP in-meeting document preview dialog.
 * Authorized for the appointment ENP (or their secretary) only.
 */
export async function getMeetingClientKycIdForEnp(input: {
	ctx: QlegalSessionContext
	meetingId: string
	files: FilesService
	clientDisplayName: string
}): Promise<MeetingClientKycId> {
	const { ctx, meetingId, files, clientDisplayName } = input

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

	const clientUserId = apt.clientUserId
	const clientName = clientDisplayName.trim() || "Client"
	const [profile] = await db
		.select({
			governmentIdType: clientProfiles.governmentIdType,
			latestHypervergeTxnId: clientProfiles.latestHypervergeTxnId,
		})
		.from(clientProfiles)
		.where(eq(clientProfiles.userId, clientUserId))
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

	if (!txn || txn.userId !== clientUserId) return empty

	const expiresInSeconds = 900
	const [front, back] = await Promise.all([
		signClientKycIdImage(files, txn.idImageFileId, clientUserId, expiresInSeconds),
		signClientKycIdImage(files, txn.idImageBackFileId, clientUserId, expiresInSeconds),
	])

	return { clientName, governmentIdType, front, back }
}

/**
 * Stream one client KYC image through the API after the same ENP/secretary check
 * used by {@link getMeetingClientKycIdForEnp}. Browsers must not load the signed
 * storage URL directly.
 */
export async function openMeetingClientKycImageForEnp(input: {
	ctx: QlegalSessionContext
	meetingId: string
	files: FilesService
	side: MeetingKycImageSide
}) {
	const kyc = await getMeetingClientKycIdForEnp({
		ctx: input.ctx,
		meetingId: input.meetingId,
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
