import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm"

import type {
	AdminListRecordingAccessExtensionsInput,
	AdminListRecordingAccessExtensionsResult,
	AdminRecordingAccessExtension,
	CreateRecordingAccessExtensionInput,
	ListMyRecordingAccessExtensionsResult,
	RecordingAccessExtension,
	RecordingAccessExtensionProofUrl,
} from "@repo/contracts"
import { RECORDING_EXTENSION_PRICE_PHP } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	fileObjects,
	paymentIntents,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { FilesService } from "@/modules/v1/files/files.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { dateToIsoOrEpoch } from "@/utils/safe-timestamp"

import {
	applyRecordingAccessExtensionProofRejection,
	applyRecordingAccessExtensionProofSubmission,
	assertCanCancelRecordingAccessExtension,
	assertCanConfirmRecordingAccessExtension,
	computeExtendedAccessUntil,
	RECORDING_ACCESS_EXTENSION_BRAND_LABEL,
	recordingAccessExtensionMetadata,
	recordingAccessExtensionSummary,
	resolveRecordingAccessUntil,
} from "./lib/recording-access-extension-state"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

const PROOF_URL_TTL_SECONDS = 300

const recordingExtensionWhere = and(
	eq(paymentIntents.purpose, "recording_access_extension"),
	eq(paymentIntents.provider, "external")
)

function requireUser(ctx: QlegalSessionContext | null): QlegalSessionContext {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return ctx
}

function adminStatusWhere(
	status: AdminListRecordingAccessExtensionsInput["status"]
): SQL | undefined {
	switch (status) {
		case "submitted":
			return eq(paymentIntents.status, "processing")
		case "confirmed":
			return eq(paymentIntents.status, "succeeded")
		case "rejected":
			return and(
				eq(paymentIntents.status, "pending"),
				sql`coalesce(${paymentIntents.metadata}->>'rejectionReason', '') <> ''`
			)
		case "awaiting_proof":
			return and(
				eq(paymentIntents.status, "pending"),
				sql`coalesce(${paymentIntents.metadata}->>'rejectionReason', '') = ''`
			)
		default:
			return inArray(paymentIntents.status, ["pending", "processing", "succeeded"])
	}
}

function fileNameFromS3Key(key: string): string {
	const parts = key.split("/")
	return parts[parts.length - 1] || "recording.webm"
}

@Injectable()
export class RecordingAccessExtensionService {
	constructor(private readonly files: FilesService) {}

	async create(
		ctx: QlegalSessionContext | null,
		input: CreateRecordingAccessExtensionInput
	): Promise<RecordingAccessExtension> {
		const user = requireUser(ctx)
		const recording = await this.loadAccessibleRecording(
			user,
			input.appointmentId,
			input.fileObjectId
		)

		const open = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					recordingExtensionWhere,
					eq(paymentIntents.userId, user.userId),
					inArray(paymentIntents.status, ["pending", "processing"]),
					sql`${paymentIntents.metadata}->>'fileObjectId' = ${input.fileObjectId}`,
					sql`${paymentIntents.metadata}->>'appointmentId' = ${input.appointmentId}`
				)
			)
			.limit(1)
		if (open[0]) {
			return this.toUserRow(open[0], recording)
		}

		const [row] = await db
			.insert(paymentIntents)
			.values({
				userId: user.userId,
				amount: RECORDING_EXTENSION_PRICE_PHP,
				currency: "PHP",
				status: "pending",
				description: `Recording access extension (1 year) — ${recording.fileName}`,
				purpose: "recording_access_extension",
				provider: "external",
				appointmentId: input.appointmentId,
				metadata: {
					appointmentId: input.appointmentId,
					fileObjectId: input.fileObjectId,
					paymentBrandLabel: RECORDING_ACCESS_EXTENSION_BRAND_LABEL,
				},
			})
			.returning()
		if (!row) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not create the extension request",
			})
		}
		return this.toUserRow(row, recording)
	}

	async submitProof(
		ctx: QlegalSessionContext | null,
		input: { paymentIntentId: string; proofFileObjectId: string; referenceNo: string }
	): Promise<RecordingAccessExtension> {
		const user = requireUser(ctx)
		const [file] = await db
			.select({ id: fileObjects.id })
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, input.proofFileObjectId),
					eq(fileObjects.ownerUserId, user.userId),
					eq(fileObjects.purpose, "recording_extension_proof"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) {
			throw new ORPCError("BAD_REQUEST", { message: "Upload your proof of payment first" })
		}

		const updated = await db.transaction(async tx => {
			const current = await this.lockOwnIntent(tx, input.paymentIntentId, user.userId)
			const next = applyRecordingAccessExtensionProofSubmission(current, input, new Date())
			const [row] = await tx
				.update(paymentIntents)
				.set({ status: next.status, metadata: next.metadata, updatedAt: new Date() })
				.where(eq(paymentIntents.id, input.paymentIntentId))
				.returning()
			return row ?? current
		})
		return this.toUserRow(updated)
	}

	async cancel(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string
	): Promise<RecordingAccessExtension> {
		const user = requireUser(ctx)
		const updated = await db.transaction(async tx => {
			const current = await this.lockOwnIntent(tx, paymentIntentId, user.userId)
			assertCanCancelRecordingAccessExtension(current)
			const [row] = await tx
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: new Date() })
				.where(eq(paymentIntents.id, paymentIntentId))
				.returning()
			return row ?? current
		})
		return this.toUserRow(updated)
	}

	async listMine(ctx: QlegalSessionContext | null): Promise<ListMyRecordingAccessExtensionsResult> {
		const user = requireUser(ctx)
		const rows = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					recordingExtensionWhere,
					eq(paymentIntents.userId, user.userId),
					inArray(paymentIntents.status, ["pending", "processing", "succeeded", "cancelled"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(100)
		const items = await Promise.all(rows.map(row => this.toUserRow(row)))
		return { items }
	}

	async getProofUrl(
		ctx: QlegalSessionContext | null,
		paymentIntentId: string
	): Promise<RecordingAccessExtensionProofUrl> {
		const user = requireUser(ctx)
		const isAdmin = user.role === "super_admin" || user.role === "admin"
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(and(eq(paymentIntents.id, paymentIntentId), recordingExtensionWhere))
			.limit(1)
		if (!row || (row.userId !== user.userId && !isAdmin)) {
			throw new ORPCError("NOT_FOUND", { message: "Extension request not found" })
		}
		const proofFileObjectId = recordingAccessExtensionMetadata(row).proofFileObjectId
		if (!proofFileObjectId) {
			throw new ORPCError("NOT_FOUND", { message: "No proof of payment has been submitted" })
		}
		const [file] = await db
			.select({ mime: fileObjects.mime })
			.from(fileObjects)
			.where(eq(fileObjects.id, proofFileObjectId))
			.limit(1)
		const { url } = await this.files.getSignedDownloadUrlById(
			proofFileObjectId,
			PROOF_URL_TTL_SECONDS
		)
		return { url, mimeType: file?.mime ?? null }
	}

	async adminList(
		input: AdminListRecordingAccessExtensionsInput
	): Promise<AdminListRecordingAccessExtensionsResult> {
		const page = input.page ?? 1
		const pageSize = input.pageSize ?? 20
		const where = and(recordingExtensionWhere, adminStatusWhere(input.status ?? "submitted"))
		const [rows, [totalRow]] = await Promise.all([
			db
				.select({
					intent: paymentIntents,
					name: users.name,
					email: users.email,
				})
				.from(paymentIntents)
				.leftJoin(users, eq(users.id, paymentIntents.userId))
				.where(where)
				.orderBy(desc(paymentIntents.updatedAt))
				.limit(pageSize)
				.offset((page - 1) * pageSize),
			db.select({ total: count() }).from(paymentIntents).where(where),
		])
		const items = await Promise.all(
			rows.map(r =>
				this.toAdminRow(r.intent, { name: r.name ?? null, email: r.email ?? null })
			)
		)
		return {
			items,
			total: Number(totalRow?.total ?? 0),
			page,
			pageSize,
		}
	}

	async adminConfirm(
		paymentIntentId: string,
		actorUserId: string
	): Promise<AdminRecordingAccessExtension> {
		const now = new Date()
		const confirmed = await db.transaction(async tx => {
			const current = assertCanConfirmRecordingAccessExtension(
				await this.lockIntent(tx, paymentIntentId)
			)
			const meta = recordingAccessExtensionMetadata(current)
			const appointmentId = meta.appointmentId
			const fileObjectId = meta.fileObjectId
			if (!appointmentId || !fileObjectId) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This extension request is missing recording details",
				})
			}

			const [doc] = await tx
				.select({
					linkedAt: appointmentDocuments.createdAt,
					accessUntil: appointmentDocuments.accessUntil,
				})
				.from(appointmentDocuments)
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, fileObjectId)
					)
				)
				.for("update")
				.limit(1)
			if (!doc) {
				throw new ORPCError("NOT_FOUND", { message: "Recording not found" })
			}

			const currentAccessUntil = resolveRecordingAccessUntil({
				linkedAt: doc.linkedAt,
				accessUntil: doc.accessUntil,
				now,
			})
			const nextAccessUntil = computeExtendedAccessUntil(currentAccessUntil, now)

			await tx
				.update(appointmentDocuments)
				.set({ accessUntil: nextAccessUntil })
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(appointmentDocuments.fileObjectId, fileObjectId)
					)
				)

			const [row] = await tx
				.update(paymentIntents)
				.set({
					...buildPaymentCaptureUpdate({ provider: current.provider, now }),
					metadata: {
						...meta,
						confirmedByUserId: actorUserId,
						confirmedAt: now.toISOString(),
					},
					adminActorId: actorUserId,
				})
				.where(eq(paymentIntents.id, paymentIntentId))
				.returning()
			return row ?? current
		})
		return this.toAdminRow(confirmed)
	}

	async adminReject(
		paymentIntentId: string,
		reason: string,
		actorUserId: string
	): Promise<AdminRecordingAccessExtension> {
		const rejected = await db.transaction(async tx => {
			const current = await this.lockIntent(tx, paymentIntentId)
			const next = applyRecordingAccessExtensionProofRejection(
				current,
				{ reason, rejectedByUserId: actorUserId },
				new Date()
			)
			const [row] = await tx
				.update(paymentIntents)
				.set({ status: next.status, metadata: next.metadata, updatedAt: new Date() })
				.where(eq(paymentIntents.id, paymentIntentId))
				.returning()
			return row ?? (current as PaymentIntentRow)
		})
		return this.toAdminRow(rejected)
	}

	/** Open extension proof status keyed by `${appointmentId}:${fileObjectId}`. */
	async openProofStatusByRecording(
		userId: string,
		keys: Array<{ appointmentId: string; fileObjectId: string }>
	): Promise<Map<string, "awaiting_proof" | "submitted" | "rejected">> {
		const map = new Map<string, "awaiting_proof" | "submitted" | "rejected">()
		if (keys.length === 0) return map
		const rows = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					recordingExtensionWhere,
					eq(paymentIntents.userId, userId),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
		for (const row of rows) {
			const meta = recordingAccessExtensionMetadata(row)
			if (!meta.appointmentId || !meta.fileObjectId) continue
			const key = `${meta.appointmentId}:${meta.fileObjectId}`
			if (!keys.some(k => k.appointmentId === meta.appointmentId && k.fileObjectId === meta.fileObjectId)) {
				continue
			}
			const summary = recordingAccessExtensionSummary(row)
			if (!summary || summary.proofStatus === "confirmed") continue
			map.set(key, summary.proofStatus)
		}
		return map
	}

	private async loadAccessibleRecording(
		ctx: QlegalSessionContext,
		appointmentId: string,
		fileObjectId: string
	): Promise<{
		appointmentId: string
		fileObjectId: string
		appointmentTitle: string
		fileName: string
		accessUntil: Date
	}> {
		const [apt] = await db
			.select({
				id: appointments.id,
				title: appointments.title,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || (apt.clientUserId !== ctx.userId && apt.enpUserId !== ctx.userId)) {
			throw new ORPCError("NOT_FOUND", { message: "Recording not found" })
		}

		const [link] = await db
			.select({
				fileObjectId: appointmentDocuments.fileObjectId,
				linkedAt: appointmentDocuments.createdAt,
				accessUntil: appointmentDocuments.accessUntil,
				displayName: appointmentDocuments.displayName,
				s3Key: fileObjects.s3Key,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId),
					eq(fileObjects.purpose, "session_recording"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!link) {
			throw new ORPCError("NOT_FOUND", { message: "Recording not found" })
		}
		const displayName =
			typeof link.displayName === "string" && link.displayName.trim().length > 0
				? link.displayName.trim()
				: undefined
		const key = typeof link.s3Key === "string" ? link.s3Key.trim() : ""
		return {
			appointmentId,
			fileObjectId,
			appointmentTitle: apt.title,
			fileName: displayName ?? (key ? fileNameFromS3Key(key) : "recording.webm"),
			accessUntil: resolveRecordingAccessUntil({
				linkedAt: link.linkedAt,
				accessUntil: link.accessUntil,
			}),
		}
	}

	private async lockIntent(
		tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
		paymentIntentId: string
	): Promise<PaymentIntentRow | null> {
		const [row] = await tx
			.select()
			.from(paymentIntents)
			.where(and(eq(paymentIntents.id, paymentIntentId), recordingExtensionWhere))
			.for("update")
			.limit(1)
		return row ?? null
	}

	private async lockOwnIntent(
		tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
		paymentIntentId: string,
		userId: string
	): Promise<PaymentIntentRow> {
		const row = await this.lockIntent(tx, paymentIntentId)
		if (!row || row.userId !== userId) {
			throw new ORPCError("NOT_FOUND", { message: "Extension request not found" })
		}
		return row
	}

	private async toUserRow(
		row: PaymentIntentRow,
		recording?: {
			appointmentId: string
			fileObjectId: string
			appointmentTitle: string
			fileName: string
			accessUntil?: Date
		}
	): Promise<RecordingAccessExtension> {
		const meta = recordingAccessExtensionMetadata(row)
		const summary = recordingAccessExtensionSummary(row)
		const appointmentId = recording?.appointmentId ?? meta.appointmentId ?? ""
		const fileObjectId = recording?.fileObjectId ?? meta.fileObjectId ?? ""
		let appointmentTitle = recording?.appointmentTitle ?? "Appointment"
		let fileName = recording?.fileName ?? "recording.webm"
		let accessUntilIso: string | null = recording?.accessUntil
			? dateToIsoOrEpoch(recording.accessUntil)
			: null

		if (!recording && appointmentId && fileObjectId) {
			const loaded = await this.loadRecordingLabels(appointmentId, fileObjectId)
			if (loaded) {
				appointmentTitle = loaded.appointmentTitle
				fileName = loaded.fileName
				accessUntilIso = dateToIsoOrEpoch(loaded.accessUntil)
			}
		}

		return {
			paymentIntentId: row.id,
			appointmentId,
			fileObjectId,
			appointmentTitle,
			fileName,
			amountPhp: Math.max(0, Math.floor(Number(row.amount) || 0)),
			status: row.status,
			externalPayment: summary ?? {
				proofStatus: "awaiting_proof",
				referenceNo: null,
				proofSubmittedAt: null,
				rejectionReason: null,
				hasProof: false,
			},
			accessUntil: accessUntilIso,
			createdAt: dateToIsoOrEpoch(row.createdAt),
			confirmedAt: meta.confirmedAt ?? row.paidAt?.toISOString() ?? null,
		}
	}

	private async toAdminRow(
		row: PaymentIntentRow,
		user?: { name: string | null; email: string | null }
	): Promise<AdminRecordingAccessExtension> {
		const meta = recordingAccessExtensionMetadata(row)
		const summary = recordingAccessExtensionSummary(row)
		const appointmentId = meta.appointmentId ?? ""
		const fileObjectId = meta.fileObjectId ?? ""
		let appointmentTitle = "Appointment"
		let fileName = "recording.webm"
		if (appointmentId && fileObjectId) {
			const loaded = await this.loadRecordingLabels(appointmentId, fileObjectId)
			if (loaded) {
				appointmentTitle = loaded.appointmentTitle
				fileName = loaded.fileName
			}
		}
		let name = user?.name ?? null
		let email = user?.email ?? null
		if (!user) {
			const [enp] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, row.userId))
				.limit(1)
			name = enp?.name ?? null
			email = enp?.email ?? null
		}
		return {
			paymentIntentId: row.id,
			userId: row.userId,
			userName: name,
			userEmail: email,
			appointmentId,
			fileObjectId,
			appointmentTitle,
			fileName,
			amountPhp: Math.max(0, Math.floor(Number(row.amount) || 0)),
			status: row.status,
			proofStatus: summary?.proofStatus ?? "awaiting_proof",
			referenceNo: summary?.referenceNo ?? null,
			proofSubmittedAt: summary?.proofSubmittedAt ?? null,
			rejectionReason: summary?.rejectionReason ?? null,
			hasProof: summary?.hasProof ?? false,
			createdAt: dateToIsoOrEpoch(row.createdAt),
			confirmedAt: meta.confirmedAt ?? row.paidAt?.toISOString() ?? null,
		}
	}

	private async loadRecordingLabels(
		appointmentId: string,
		fileObjectId: string
	): Promise<{
		appointmentTitle: string
		fileName: string
		accessUntil: Date
	} | null> {
		const [link] = await db
			.select({
				title: appointments.title,
				linkedAt: appointmentDocuments.createdAt,
				accessUntil: appointmentDocuments.accessUntil,
				displayName: appointmentDocuments.displayName,
				s3Key: fileObjects.s3Key,
			})
			.from(appointmentDocuments)
			.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
			.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
			.where(
				and(
					eq(appointmentDocuments.appointmentId, appointmentId),
					eq(appointmentDocuments.fileObjectId, fileObjectId)
				)
			)
			.limit(1)
		if (!link) return null
		const displayName =
			typeof link.displayName === "string" && link.displayName.trim().length > 0
				? link.displayName.trim()
				: undefined
		const key = typeof link.s3Key === "string" ? link.s3Key.trim() : ""
		return {
			appointmentTitle: link.title,
			fileName: displayName ?? (key ? fileNameFromS3Key(key) : "recording.webm"),
			accessUntil: resolveRecordingAccessUntil({
				linkedAt: link.linkedAt,
				accessUntil: link.accessUntil,
			}),
		}
	}
}

export { resolveRecordingAccessUntil }
