import { BadGatewayException, NotFoundException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, eq, isNull } from "drizzle-orm"

import type { MeetingEnpKycId, MeetingEnpKycImage } from "@repo/contracts"
import {
	appointments,
	enpProfiles,
	fileObjects,
	hypervergeTransactions,
	sessionRoomGuests,
	sessionRooms,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { FilesService } from "@/modules/v1/files/files.service"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import type { MeetingKycImageSide } from "./meeting-client-kyc-id"

const KYC_IMAGE_LOAD_ERROR = "Could not load the government ID."

async function assertCanViewMeetingEnpKyc(
	ctx: QlegalSessionContext,
	apt: { id: string; enpUserId: string; clientUserId: string }
): Promise<void> {
	if (ctx.userId === apt.enpUserId || ctx.userId === apt.clientUserId) return
	if (await secretaryCanActForEnp(ctx.userId, apt.enpUserId)) return

	const [room] = await db
		.select({ id: sessionRooms.id })
		.from(sessionRooms)
		.where(eq(sessionRooms.appointmentId, apt.id))
		.limit(1)

	if (!room?.id) {
		throw new ORPCError("FORBIDDEN", { message: "You cannot access this meeting" })
	}

	const [guest] = await db
		.select({ userId: sessionRoomGuests.userId })
		.from(sessionRoomGuests)
		.where(
			and(eq(sessionRoomGuests.sessionRoomId, room.id), eq(sessionRoomGuests.userId, ctx.userId))
		)
		.limit(1)

	if (!guest) {
		throw new ORPCError("FORBIDDEN", { message: "You cannot access this meeting" })
	}
}

async function signEnpKycIdImage(
	files: FilesService,
	fileId: string | null | undefined,
	enpUserId: string,
	expiresInSeconds: number
): Promise<MeetingEnpKycImage | null> {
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

	if (!file || file.purpose !== "kyc_id" || file.ownerUserId !== enpUserId) {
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
 * Signed ENP KYC ID images for the in-meeting document preview dialog.
 * Authorized for meeting participants only — not a general ENP ID browse API.
 */
export async function getMeetingEnpKycIdForParticipant(input: {
	ctx: QlegalSessionContext
	meetingId: string
	files: FilesService
	enpDisplayName: string
}): Promise<MeetingEnpKycId> {
	const { ctx, meetingId, files, enpDisplayName } = input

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

	await assertCanViewMeetingEnpKyc(ctx, apt)

	const enpUserId = apt.enpUserId
	const enpName = enpDisplayName.trim() || "Notary"
	const [profile] = await db
		.select({
			governmentIdType: enpProfiles.governmentIdType,
			latestHypervergeTxnId: enpProfiles.latestHypervergeTxnId,
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)

	const governmentIdType = profile?.governmentIdType?.trim() || null
	const empty: MeetingEnpKycId = {
		enpName,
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

	if (!txn || txn.userId !== enpUserId) return empty

	const expiresInSeconds = 900
	const [front, back] = await Promise.all([
		signEnpKycIdImage(files, txn.idImageFileId, enpUserId, expiresInSeconds),
		signEnpKycIdImage(files, txn.idImageBackFileId, enpUserId, expiresInSeconds),
	])

	return { enpName, governmentIdType, front, back }
}

/**
 * Stream one ENP KYC image through the API after the same participant check
 * used by {@link getMeetingEnpKycIdForParticipant}.
 */
export async function openMeetingEnpKycImageForParticipant(input: {
	ctx: QlegalSessionContext
	meetingId: string
	files: FilesService
	side: MeetingKycImageSide
}) {
	const kyc = await getMeetingEnpKycIdForParticipant({
		ctx: input.ctx,
		meetingId: input.meetingId,
		files: input.files,
		enpDisplayName: "",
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
