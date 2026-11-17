import { Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, count, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm"

import {
	RECORDING_EXTENSION_PRICE_PHP,
	type AdminListRecordingAccessExtensionsInput,
	type AdminListRecordingAccessExtensionsResult,
	type AdminRecordingAccessExtension,
	type CreateRecordingAccessExtensionInput,
	type ListMyRecordingAccessExtensionsResult,
	type RecordingAccessExtension,
	type RecordingAccessExtensionProofUrl,
} from "@repo/contracts"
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
	applyRecordingAccessExtensionRefundResolution,
	assertCanCancelRecordingAccessExtension,
	assertCanConfirmRecordingAccessExtension,
	computeExtendedAccessUntil,
	isRecordingExtensionStillActive,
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

const notFlaggedForRefund = sql`coalesce(${paymentIntents.metadata}->>'needsRefund', 'false') <> 'true'`

function adminStatusWhere(
	status: AdminListRecordingAccessExtensionsInput["status"]
): SQL | undefined {
	switch (status) {
		case "submitted":
			// A flagged request is waiting for a refund, not for a review: it has its own list.
			return and(eq(paymentIntents.status, "processing"), notFlaggedForRefund)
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
		case "needs_refund":
			return and(
				eq(paymentIntents.status, "processing"),
				sql`coalesce(${paymentIntents.metadata}->>'needsRefund', 'false') = 'true'`
			)
		case "refunded":
			return eq(paymentIntents.status, "refunded")
		default:
			return inArray(paymentIntents.status, ["pending", "processing", "succeeded", "refunded"])
	}
}

function fileNameFromS3Key(key: string): string {
	const parts = key.split("/")
	return parts[parts.length - 1] || "recording.webm"
}

@Injectable()
export class RecordingAccessExtensionService {
	private readonly log = new Logger(RecordingAccessExtensionService.name)

	constructor(private readonly files: FilesService) {}

	/**
	 * One extension covers every recording of the appointment (all segments of a meeting and all
	 * reschedule runs), so the price is per appointment, never per part:
	 * - an extension that was already confirmed and is still active blocks a new charge: the payer
	 *   gets that extension back; the other party of the appointment gets a CONFLICT;
	 * - a repeat request while one is still open returns the same request.
	 * Any recording of the appointment, or none, may be named; the result is the same.
	 */
	async create(
		ctx: QlegalSessionContext | null,
		input: CreateRecordingAccessExtensionInput
	): Promise<RecordingAccessExtension> {
		const user = requireUser(ctx)
		const scope = await this.loadAccessibleAppointmentRecordings(
			user,
			input.appointmentId,
			input.fileObjectId
		)

		return db.transaction(async tx => {
			// Serialise every request for the same appointment (either party, any recording), so two
			// taps cannot each see "nothing active or open" and create two charges.
			await tx.execute(
				sql`select pg_advisory_xact_lock(hashtext(${`recording_access_extension:${input.appointmentId}`}))`
			)
			const now = new Date()
			const confirmed = await tx
				.select()
				.from(paymentIntents)
				.where(
					and(
						recordingExtensionWhere,
						eq(paymentIntents.status, "succeeded"),
						sql`${paymentIntents.metadata}->>'appointmentId' = ${input.appointmentId}`
					)
				)
				.orderBy(desc(paymentIntents.updatedAt))
				.limit(10)
			const active = confirmed.find(row =>
				isRecordingExtensionStillActive(row, { earliestAccessUntil: scope.accessUntil, now })
			)
			if (active) {
				if (active.userId === user.userId) return this.toUserRow(active, scope)
				throw new ORPCError("CONFLICT", {
					message: "The recordings of this appointment are already extended",
				})
			}
			const open = await tx
				.select()
				.from(paymentIntents)
				.where(
					and(
						recordingExtensionWhere,
						eq(paymentIntents.userId, user.userId),
						inArray(paymentIntents.status, ["pending", "processing"]),
						sql`${paymentIntents.metadata}->>'appointmentId' = ${input.appointmentId}`
					)
				)
				.limit(1)
			if (open[0]) {
				return this.toUserRow(open[0], scope)
			}

			const [row] = await tx
				.insert(paymentIntents)
				.values({
					userId: user.userId,
					amount: RECORDING_EXTENSION_PRICE_PHP,
					currency: "PHP",
					status: "pending",
					description: `Recording access extension (1 year, all recordings) — ${scope.appointmentTitle}`,
					purpose: "recording_access_extension",
					provider: "external",
					appointmentId: input.appointmentId,
					metadata: {
						appointmentId: input.appointmentId,
						// Informational only: the recording the user chose it from. The extension
						// applies to every recording of the appointment.
						fileObjectId: scope.fileObjectId,
						scope: "appointment",
						paymentBrandLabel: RECORDING_ACCESS_EXTENSION_BRAND_LABEL,
					},
				})
				.returning()
			if (!row) {
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Could not create the extension request",
				})
			}
			return this.toUserRow(row, scope)
		})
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
			PROOF_URL_TTL_SECONDS,
			{ viewerUserId: user.userId }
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
			rows.map(r => this.toAdminRow(r.intent, { name: r.name ?? null, email: r.email ?? null }))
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
		const outcome = await db.transaction(async tx => {
			const current = assertCanConfirmRecordingAccessExtension(
				await this.lockIntent(tx, paymentIntentId)
			)
			const meta = recordingAccessExtensionMetadata(current)
			const appointmentId = meta.appointmentId
			if (!appointmentId) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This extension request is missing appointment details",
				})
			}

			// The extension covers every recording of the appointment: all segments of a meeting
			// and all reschedule runs. Each keeps its own current expiry as the starting point.
			const docs = await tx
				.select({
					fileObjectId: appointmentDocuments.fileObjectId,
					linkedAt: appointmentDocuments.createdAt,
					accessUntil: appointmentDocuments.accessUntil,
				})
				.from(appointmentDocuments)
				.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
				.where(
					and(
						eq(appointmentDocuments.appointmentId, appointmentId),
						eq(fileObjects.purpose, "session_recording"),
						isNull(fileObjects.deletedAt)
					)
				)
				.for("update", { of: appointmentDocuments })
			if (docs.length === 0) {
				throw new ORPCError("NOT_FOUND", { message: "Recording not found" })
			}

			// Older requests were one per recording. Confirming several of them must not stack +365
			// days on every recording of the appointment: a recording that an earlier confirmed
			// extension of this appointment already covers for the full year is left as it is.
			const priorConfirmed = (
				await tx
					.select()
					.from(paymentIntents)
					.where(
						and(
							recordingExtensionWhere,
							eq(paymentIntents.status, "succeeded"),
							sql`${paymentIntents.metadata}->>'appointmentId' = ${appointmentId}`
						)
					)
					.limit(50)
			).filter(row => row.id !== current.id)

			let alreadyCovered = 0
			for (const doc of docs) {
				const currentAccessUntil = resolveRecordingAccessUntil({
					linkedAt: doc.linkedAt,
					accessUntil: doc.accessUntil,
					now,
				})
				if (
					priorConfirmed.some(prior =>
						isRecordingExtensionStillActive(prior, { earliestAccessUntil: currentAccessUntil, now })
					)
				) {
					alreadyCovered += 1
					continue
				}
				await tx
					.update(appointmentDocuments)
					.set({ accessUntil: computeExtendedAccessUntil(currentAccessUntil, now) })
					.where(
						and(
							eq(appointmentDocuments.appointmentId, appointmentId),
							eq(appointmentDocuments.fileObjectId, doc.fileObjectId)
						)
					)
			}

			if (alreadyCovered === docs.length) {
				// Nothing was extended, so marking this request paid-and-done would take the client's
				// money for no access. Keep it open (processing) and flag it for a manual refund.
				// The flag is written, so the error is thrown after the transaction commits.
				this.log.warn(
					`Recording extension ${paymentIntentId}: all ${docs.length} recordings of appointment ${appointmentId} are already covered by an earlier confirmed extension; flagged for a manual refund`
				)
				await tx
					.update(paymentIntents)
					.set({
						metadata: {
							...meta,
							needsRefund: true,
							needsRefundReason: "all_recordings_already_covered",
							needsRefundFlaggedAt: now.toISOString(),
							needsRefundFlaggedByUserId: actorUserId,
						},
						updatedAt: now,
					})
					.where(eq(paymentIntents.id, paymentIntentId))
				return "flagged_for_refund" as const
			}
			if (alreadyCovered > 0) {
				this.log.warn(
					`Recording extension ${paymentIntentId}: ${alreadyCovered} of ${docs.length} recordings of appointment ${appointmentId} were already covered by an earlier confirmed extension and were not extended again`
				)
			}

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
		if (outcome === "flagged_for_refund") {
			throw new ORPCError("CONFLICT", {
				message:
					"All recordings are already covered; this request was flagged for a manual refund.",
			})
		}
		return this.toAdminRow(outcome)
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

	/**
	 * An admin refunded a request flagged for a manual refund (the client's money went back by
	 * hand, outside the app). The request ends as "refunded", so the client no longer sees it
	 * waiting for confirmation. Only flagged, still-processing requests qualify.
	 */
	async adminMarkRefunded(
		paymentIntentId: string,
		actorUserId: string
	): Promise<AdminRecordingAccessExtension> {
		const resolved = await db.transaction(async tx => {
			const current = await this.lockIntent(tx, paymentIntentId)
			const now = new Date()
			const next = applyRecordingAccessExtensionRefundResolution(
				current,
				{ resolvedByUserId: actorUserId },
				now
			)
			const [row] = await tx
				.update(paymentIntents)
				.set({
					status: next.status,
					metadata: next.metadata,
					refundedAt: next.refundedAt,
					refundReason: next.refundReason,
					adminActorId: actorUserId,
					updatedAt: now,
				})
				.where(eq(paymentIntents.id, paymentIntentId))
				.returning()
			return row ?? (current as PaymentIntentRow)
		})
		return this.toAdminRow(resolved)
	}

	/**
	 * Open extension proof status keyed by `${appointmentId}:${fileObjectId}`. An extension covers
	 * the whole appointment, so every requested recording of an appointment with an open request
	 * gets that request's status.
	 */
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
		const statusByAppointment = new Map<string, "awaiting_proof" | "submitted" | "rejected">()
		for (const row of rows) {
			const meta = recordingAccessExtensionMetadata(row)
			if (!meta.appointmentId) continue
			const summary = recordingAccessExtensionSummary(row)
			if (!summary || summary.proofStatus === "confirmed") continue
			statusByAppointment.set(meta.appointmentId, summary.proofStatus)
		}
		for (const key of keys) {
			const status = statusByAppointment.get(key.appointmentId)
			if (status) map.set(`${key.appointmentId}:${key.fileObjectId}`, status)
		}
		return map
	}

	/**
	 * The appointment (the caller must be its client or ENP) with all of its saved session
	 * recordings. `fileObjectId`, when given, must be one of them; it only names which recording
	 * the request was started from.
	 */
	private async loadAccessibleAppointmentRecordings(
		ctx: QlegalSessionContext,
		appointmentId: string,
		fileObjectId?: string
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

		const links = await db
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
					eq(fileObjects.purpose, "session_recording"),
					isNull(fileObjects.deletedAt)
				)
			)
			// Deterministic: "the first recording" is the earliest linked, ties by file id.
			.orderBy(asc(appointmentDocuments.createdAt), asc(appointmentDocuments.fileObjectId))
		if (links.length === 0) {
			throw new ORPCError("NOT_FOUND", { message: "Recording not found" })
		}
		if (fileObjectId && !links.some(link => link.fileObjectId === fileObjectId)) {
			throw new ORPCError("NOT_FOUND", { message: "Recording not found" })
		}
		return {
			appointmentId,
			fileObjectId: fileObjectId ?? links[0]!.fileObjectId,
			appointmentTitle: apt.title,
			...summarizeAppointmentRecordings(links),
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

		if (!recording && appointmentId) {
			const loaded = await this.loadRecordingLabels(appointmentId)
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
		if (appointmentId) {
			const loaded = await this.loadRecordingLabels(appointmentId)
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
			proofStatus:
				row.status === "refunded" ? "refunded" : (summary?.proofStatus ?? "awaiting_proof"),
			referenceNo: summary?.referenceNo ?? null,
			proofSubmittedAt: summary?.proofSubmittedAt ?? null,
			rejectionReason: summary?.rejectionReason ?? null,
			hasProof: summary?.hasProof ?? false,
			needsRefund: meta.needsRefund === true,
			needsRefundReason: meta.needsRefundReason ?? null,
			needsRefundFlaggedAt: meta.needsRefundFlaggedAt ?? null,
			refundResolvedAt: meta.refundResolvedAt ?? null,
			createdAt: dateToIsoOrEpoch(row.createdAt),
			confirmedAt: meta.confirmedAt ?? row.paidAt?.toISOString() ?? null,
		}
	}

	/** Title and recording label for an appointment's extension (covers all its recordings). */
	private async loadRecordingLabels(appointmentId: string): Promise<{
		appointmentTitle: string
		fileName: string
		accessUntil: Date
	} | null> {
		const links = await db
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
					eq(fileObjects.purpose, "session_recording"),
					isNull(fileObjects.deletedAt)
				)
			)
			.orderBy(asc(appointmentDocuments.createdAt), asc(appointmentDocuments.fileObjectId))
		const first = links[0]
		if (!first) return null
		return {
			appointmentTitle: first.title,
			...summarizeAppointmentRecordings(links),
		}
	}
}

/**
 * One label and one expiry for all of an appointment's recordings: the file name when there is
 * just one, otherwise "All N recordings"; the expiry is the earliest, i.e. the next to lapse.
 */
function summarizeAppointmentRecordings(
	links: Array<{
		linkedAt: Date
		accessUntil: Date | null
		displayName: string | null
		s3Key: string | null
	}>
): { fileName: string; accessUntil: Date } {
	const accessUntil = links
		.map(link =>
			resolveRecordingAccessUntil({ linkedAt: link.linkedAt, accessUntil: link.accessUntil })
		)
		.reduce((earliest, next) => (next.getTime() < earliest.getTime() ? next : earliest))
	if (links.length > 1) return { fileName: `All ${links.length} recordings`, accessUntil }
	const only = links[0]!
	const displayName =
		typeof only.displayName === "string" && only.displayName.trim().length > 0
			? only.displayName.trim()
			: undefined
	const key = typeof only.s3Key === "string" ? only.s3Key.trim() : ""
	return {
		fileName: displayName ?? (key ? fileNameFromS3Key(key) : "recording.webm"),
		accessUntil,
	}
}

export { resolveRecordingAccessUntil }
