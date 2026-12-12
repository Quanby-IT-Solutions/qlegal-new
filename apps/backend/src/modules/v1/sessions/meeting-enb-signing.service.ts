import { forwardRef, Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm"

import {
	appointmentSupportsIenSigning,
	enbSignatureAckTextFor,
	formatEnbEntryNumber,
	requiresNotarialAttestation,
	type MeetingEnbSignatureRequest,
	type MeetingEnbSigningStatus,
	type NotarialAttestationActType,
	type SignMeetingEnbEntryInput,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	enpProfiles,
	ienNotarialAttestations,
	meetingEnbSignatureRequests,
	meetingSignatureRequests,
	quicksignProjects,
	registryActs,
	sessionRooms,
	signingDocumentFields,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { DocusignEsignService } from "@/services/docusign/docusign-esign.service"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { buildEnbSigningInviteEmail } from "@/services/email/enb-signing-invite-email"
import { NotarizedPdfDeliveryService } from "@/services/email/notarized-pdf-delivery.service"
import { NotarizedPdfArchiveService } from "@/services/notarized-pdf/notarized-pdf-archive.service"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl, usesDocusignForLiveSigning } from "@/config/env.config"
import { AppointmentsService } from "@/modules/v1/appointments/appointments.service"
import { assertMeetingParticipantAccess } from "@/modules/v1/appointments/lib/meeting-participation"
import { assertAppointmentNotarizationNotFrozen } from "@/modules/v1/auth-profile/lib/assert-notarization-not-frozen"
import { EventsService } from "@/modules/v1/events/events.service"
import { IenAttestationService } from "@/modules/v1/ien-attestation/ien-attestation.service"
import { MessagesService } from "@/modules/v1/messages/messages.service"
import { QsignSavedSignatureService } from "@/modules/v1/qsign-signing/qsign-saved-signature.service"
import { resolveEnpConfirmedPreSignedForSigner } from "@/modules/v1/quicksign/lib/enp-confirmed-pre-signed-for-signer"
import { hasUnfinishedIenReviewQueueDocuments } from "@/modules/v1/quicksign/lib/ien-review-queue-unfinished-docs"
import {
	ensurePreSignedMeetingQuicksignRow,
	isPreSignedMeetingDocument,
} from "@/modules/v1/quicksign/lib/pre-signed-meeting-document"
import { reviewFileSigningVerdictForAppointmentFile } from "@/modules/v1/quicksign/lib/review-file-signing-mode"
import {
	qsignSignatureImageDataUrl,
	savedQsignSignatureToImageData,
} from "@/modules/v1/sessions/lib/qsign-enb-signature-image"
import type { MeetingSignersService } from "@/modules/v1/sessions/meeting-signers.service"
import { isPresenceGateOpenForUser } from "@/modules/v1/sessions/session-presence.service"

// Lazy require breaks the circular value dependency with RegistryService at module load time.
const getRegistryService = () =>
	require("../registry/registry.service")
		.RegistryService as typeof import("../registry/registry.service").RegistryService

/** Breaks circular import with meeting-signers.service.ts at module load time. */
const lazyMeetingSignersService = () =>
	require("./meeting-signers.service")
		.MeetingSignersService as typeof import("./meeting-signers.service").MeetingSignersService

const MEETING_FILE_DEDUPE_PREFIX = "qlegal-file:"

/** Brief backoff while DocOnChain propagates signature image URLs after ENP seal. */
const ENB_AUTO_RECORD_RETRY_DELAYS_MS = [0, 2_000, 5_000, 10_000] as const

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms))
}

function parseFileObjectIdFromDescription(description: string | null | undefined): string | null {
	if (!description?.trim()) return null
	const segments = description.includes("|") ? description.split("|") : [description]
	for (const part of segments) {
		const segment = part.trim()
		if (segment.startsWith(MEETING_FILE_DEDUPE_PREFIX)) {
			return segment.slice(MEETING_FILE_DEDUPE_PREFIX.length).trim() || null
		}
	}
	return null
}

/** One ENB signing flow per document — ignore duplicate registry rows for the same file. */
function dedupeRegistryActsByDocumentFile<
	T extends { id: string; description: string | null; createdAt: Date },
>(acts: T[]): T[] {
	const byFile = new Map<string, T>()
	for (const act of acts) {
		const fileId = parseFileObjectIdFromDescription(act.description)
		const key = fileId ?? act.id
		const prev = byFile.get(key)
		if (!prev) {
			byFile.set(key, act)
			continue
		}
		const prevHasDc = prev.description?.includes("qlegal-dc:") ?? false
		const actHasDc = act.description?.includes("qlegal-dc:") ?? false
		if (actHasDc && !prevHasDc) {
			byFile.set(key, act)
			continue
		}
		if (!actHasDc && prevHasDc) continue
		if (act.createdAt >= prev.createdAt) byFile.set(key, act)
	}
	return [...byFile.values()]
}

@Injectable()
export class MeetingEnbSigningService {
	private readonly log = new Logger(MeetingEnbSigningService.name)
	/** One progressive ENB pass per appointment at a time (list polls must not stack 26s retries). */
	private readonly progressiveEnbInflight = new Set<string>()

	constructor(
		@Inject(forwardRef(() => getRegistryService()))
		private readonly registry: InstanceType<ReturnType<typeof getRegistryService>>,
		private readonly events: EventsService,
		private readonly ienAttestation: IenAttestationService,
		private readonly notarizedArchive: NotarizedPdfArchiveService,
		private readonly notarizedPdfDelivery: NotarizedPdfDeliveryService,
		private readonly dc: DoconchainAdapterService,
		private readonly docusign: DocusignEsignService,
		private readonly messages: MessagesService,
		@Inject(forwardRef(() => AppointmentsService))
		private readonly appointments: AppointmentsService,
		@Inject(forwardRef(lazyMeetingSignersService))
		private readonly meetingSigners: MeetingSignersService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		@Inject(forwardRef(() => QsignSavedSignatureService))
		private readonly qsignSavedSignatures: QsignSavedSignatureService
	) {}

	/**
	 * Apply a principal's opted-in QSign profile mark to ENP-confirmed pre-signed IEN entries.
	 * Keep the normal invite path for witnesses, missing marks, or principals who have not
	 * completed the required IEN attestation.
	 */
	async autoApplySavedQsignPrincipalEnbSignatures(appointmentId: string): Promise<number> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (
			!apt ||
			!this.isIenQuicksignAppointment(apt) ||
			(apt.status !== "confirmed" && apt.status !== "in_session" && apt.status !== "ended")
		) {
			return 0
		}

		const pending = (await this.loadAllRequests(appointmentId)).filter(
			request =>
				request.status === "pending" &&
				request.signerRole === "principal" &&
				request.preSignedForSigner
		)
		if (!pending.length) return 0
		const actRows = await db
			.select({ id: registryActs.id, description: registryActs.description })
			.from(registryActs)
			.where(inArray(registryActs.id, [...new Set(pending.map(request => request.registryActId))]))
		const fileIdByAct = new Map(
			actRows.map(act => [act.id, parseFileObjectIdFromDescription(act.description)])
		)

		let signedCount = 0
		const now = new Date()
		for (const request of pending) {
			if (await this.pendingEntriesRequirePresence(apt, request.signerUserId, [request])) continue

			const saved = (await this.qsignSavedSignatures.getSavedSignatures(request.signerUserId))
				.signature
			let signatureImageData = saved ? savedQsignSignatureToImageData(saved) : null
			const fileId = fileIdByAct.get(request.registryActId)
			if (!signatureImageData && fileId) {
				try {
					signatureImageData = await this.resolveQsignPrincipalSignatureDataUrl({
						apt,
						documentFileId: fileId,
						signerUserId: request.signerUserId,
					})
				} catch {
					// Keep the invite path when QSign has no usable raster mark yet.
				}
			}
			if (!signatureImageData) continue

			const updated = await db
				.update(meetingEnbSignatureRequests)
				.set({
					status: "signed",
					signatureAcknowledgment: enbSignatureAckTextFor({
						notarizationType: apt.notarizationType ?? "acknowledgment",
						role: "principal",
					}),
					signatureImageData,
					signedAt: now,
					updatedAt: now,
				})
				.where(
					and(
						eq(meetingEnbSignatureRequests.id, request.id),
						eq(meetingEnbSignatureRequests.status, "pending")
					)
				)
				.returning({ id: meetingEnbSignatureRequests.id })
			if (updated.length > 0) signedCount += 1
		}

		if (signedCount === 0) return 0
		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (freshApt) {
			await this.maybeCompleteSigning(freshApt)
			const [latestApt] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			const status = await this.buildStatus(latestApt ?? freshApt, apt.enpUserId)
			await this.emitSigningUpdate(appointmentId, status)
		}
		return signedCount
	}

	async getStatus(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnbSigningStatus> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		// Rescheduling can reopen the meeting without a new document-signing webhook.
		// Keep the status query in sync so the ENP's End session control can recover
		// instead of remaining disabled before assertReadyToEndSession is reached.
		await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(meetingId)
		const freshApt = await this.loadAppointmentForMeeting(ctx, meetingId)
		// The auto-record path may find no pending rows because an earlier attempt
		// already signed them. Still run the completion evaluator so an appointment
		// left active by a missed webhook transitions to completed.
		await this.maybeCompleteSigning(freshApt)
		const latestApt = await this.loadAppointmentForMeeting(ctx, meetingId)
		return this.buildStatus(latestApt, ctx!.userId)
	}

	async assertReadyToEndSession(appointmentId: string): Promise<void> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		// Rescheduling can close and reopen the LiveKit room without producing a new
		// document-signing webhook. Re-run the idempotent live ENB backfill before
		// evaluating the end gate so completed document signatures unlock the session.
		await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
		const [freshRow] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		// Re-open false "completed" when pre-signed pad rows are still pending (mixed meetings).
		const apt = await this.ensureEnbSigningStillOpen(freshRow ?? row)

		if (
			!(await this.isAllDocumentSigningComplete(appointmentId, apt.enpUserId, {
				includeNotary: true,
			}))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"All assigned signers — including the notary — must finish signing the document before ending the session",
			})
		}

		if (!(await this.isEnbSigningReadyToEndSession(apt))) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					apt.enbSigningStatus === "active"
						? "All signers must sign the notarial book before you can end the session"
						: "Complete notarization and collect notarial book signatures before ending the session",
			})
		}

		if (apt.enbSigningStatus !== "completed") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					apt.enbSigningStatus === "active"
						? "All signers must sign the notarial book before you can end the session"
						: "Complete notarization and collect ENB signatures before ending the session",
			})
		}

		if (!(await this.areSealedNotarizedPdfsStored(appointmentId))) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"The sealed notarized PDF is still being saved. Wait a moment, then end the session once View is available.",
			})
		}
	}

	async startEnbSigning(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnbSigningStatus> {
		let apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		if (ctx!.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned notary can start ENB signing",
			})
		}
		if ((apt.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Complete notarization is not available for consultation sessions.",
			})
		}
		// T-007: a revoked (or not re-approved) assigned ENP freezes notarial execution.
		await assertAppointmentNotarizationNotFrozen(apt)
		if (!this.enbOperationsAllowed(apt)) {
			throw new ORPCError("BAD_REQUEST", {
				message: this.isIenQuicksignAppointment(apt)
					? "ENB signing is not available for this notarization"
					: "ENB signing can only start during an active session",
			})
		}

		apt = await this.ensureEnbSigningStillOpen(apt)
		if (apt.enbSigningStatus === "completed") {
			return this.buildStatus(apt, ctx.userId)
		}

		const principalProgress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
		if (principalProgress.assignedPrincipalCount === 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Assign principals as signers on the document before completing notarization",
			})
		}

		const now = new Date()
		const openingEnb = apt.enbSigningStatus === "not_started"

		if (openingEnb) {
			if (principalProgress.documentSignedPrincipalCount === 0) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"At least one principal must finish signing the document before notarial book signing can begin",
				})
			}

			const retryDelaysMs = [0, 3_000, 8_000, 15_000]
			let created = 0
			let acts: { id: string }[] = []

			for (const delayMs of retryDelaysMs) {
				if (delayMs > 0) {
					await new Promise(resolve => setTimeout(resolve, delayMs))
				}
				const result = await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
				created = result.created
				acts = await db
					.select({ id: registryActs.id })
					.from(registryActs)
					.where(eq(registryActs.appointmentId, apt.id))
				if (acts.length > 0) break
			}

			this.log.log(`ENB signing: synced ${created} draft registry act(s) for appointment ${apt.id}`)

			if (!acts.length) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Could not prepare the notarial book entry yet. Wait a moment for DocOnChain to finalize the document, then try Complete notarization again.",
				})
			}
		} else {
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`ENB registry refresh appointment=${apt.id}: ${msg.slice(0, 200)}`)
			}
		}

		await this.createSignatureRequests(apt.id, apt.clientUserId)

		if (openingEnb) {
			const requests = await db
				.select({ id: meetingEnbSignatureRequests.id })
				.from(meetingEnbSignatureRequests)
				.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))

			if (!requests.length) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Notarial book signing could not be started. At least one principal must finish signing the document first.",
				})
			}
		}

		const [updated] = await db
			.update(appointments)
			.set({
				enbSigningStatus: "active",
				enbSigningStartedAt: apt.enbSigningStartedAt ?? now,
				updatedAt: now,
			})
			.where(eq(appointments.id, apt.id))
			.returning()

		const nextApt = updated ?? apt
		await this.maybeCompleteSigning(nextApt)
		await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(nextApt.id)
		const [afterAuto] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		const afterApt = afterAuto ?? nextApt
		const afterStatus = await this.buildStatus(afterApt, ctx.userId)
		if (afterStatus.status === "active" && afterStatus.pendingCount > 0) {
			try {
				await this.notifyEnbSignersForCurrentTurn(afterApt, {
					forceResend: apt.enbSigningStatus === "active",
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(`ENB signing invite email failed appointment=${apt.id}: ${msg.slice(0, 200)}`)
			}
		}
		const finalStatus = await this.buildStatus(
			(await db.select().from(appointments).where(eq(appointments.id, apt.id)).limit(1))[0] ??
				afterApt,
			ctx.userId
		)
		await this.emitSigningUpdate(apt.id, finalStatus)
		return finalStatus
	}

	async listRequests(
		ctx: QlegalSessionContext | null,
		meetingId: string
	): Promise<MeetingEnbSignatureRequest[]> {
		const apt = await this.loadAppointmentForMeeting(ctx, meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		return this.loadAllRequests(apt.id)
	}

	async signEntry(
		ctx: QlegalSessionContext | null,
		input: SignMeetingEnbEntryInput
	): Promise<{ ok: boolean; status: MeetingEnbSigningStatus }> {
		let apt = await this.loadAppointmentForMeeting(ctx, input.meetingId)
		this.assertAuthenticated(ctx)
		await this.assertCanParticipateInMeeting(ctx, apt)
		// T-007: a revoked (or not re-approved) assigned ENP freezes notarial execution.
		await assertAppointmentNotarizationNotFrozen(apt)
		if (!this.enbOperationsAllowed(apt)) {
			throw new ORPCError("BAD_REQUEST", { message: "Session is no longer active" })
		}
		apt = await this.ensureEnbSigningStillOpen(apt)
		if (apt.enbSigningStatus !== "active") {
			throw new ORPCError("BAD_REQUEST", { message: "ENB signing is not active for this session" })
		}

		const [row] = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.id, input.requestId),
					eq(meetingEnbSignatureRequests.appointmentId, apt.id)
				)
			)
			.limit(1)
		if (!row) throw new ORPCError("NOT_FOUND", { message: "Signature request not found" })

		const isOwnEntry = row.signerUserId === ctx!.userId
		if (!isOwnEntry) {
			throw new ORPCError("FORBIDDEN", { message: "You may only sign your own ENB entry" })
		}
		if (row.status === "signed") {
			const status = await this.buildStatus(apt, ctx.userId)
			return { ok: true, status }
		}

		const acknowledgment = input.signatureAcknowledgment.trim()

		const pendingForUser = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.appointmentId, apt.id),
					eq(meetingEnbSignatureRequests.signerUserId, row.signerUserId),
					eq(meetingEnbSignatureRequests.status, "pending")
				)
			)
			.orderBy(asc(meetingEnbSignatureRequests.createdAt))

		const toSign = pendingForUser.length > 0 ? pendingForUser : [row]
		const now = new Date()

		if (
			(await this.pendingEntriesRequirePresence(apt, ctx.userId, toSign)) &&
			!(await isPresenceGateOpenForUser(ctx.userId, apt.id))
		) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Complete today's liveness and your location check near the ENP before signing the notarial book.",
			})
		}

		for (const pending of toSign) {
			const [pendingAct] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, pending.registryActId))
				.limit(1)
			const pendingFileId = parseFileObjectIdFromDescription(pendingAct?.description)
			const useDoconchainForPending = await this.shouldRecordDoconchainPrincipalSignature(
				apt,
				pendingFileId,
				pending.signerRole
			)

			if (pendingFileId) {
				await this.ienAttestation.recordAppointmentAttestationIfRequired(
					ctx,
					apt.id,
					pendingFileId,
					pending.signerRole
				)
			}

			let signatureImageData = input.signatureImageData?.trim() ?? ""
			if (useDoconchainForPending) {
				if (!pendingFileId) {
					throw new ORPCError("BAD_REQUEST", {
						message: "Document reference is missing for this notarial book entry",
					})
				}
				signatureImageData = await this.resolveEsignPrincipalSignatureDataUrl({
					apt,
					documentFileId: pendingFileId,
					signerUserId: pending.signerUserId,
				})
			} else if (!signatureImageData.startsWith("data:image/")) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Signature image is required to sign the notarial book entry",
				})
			}

			await db
				.update(meetingEnbSignatureRequests)
				.set({
					status: "signed",
					signatureAcknowledgment: acknowledgment,
					signatureImageData,
					signedAt: now,
					updatedAt: now,
				})
				.where(eq(meetingEnbSignatureRequests.id, pending.id))
		}

		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		if (freshApt) await this.maybeCompleteSigning(freshApt)

		if (freshApt) {
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(freshApt.id)
		}
		// Always invite remaining pad-needed signers (pre-signed in mixed meetings). Live
		// DocOnChain rows are filtered out inside notifyEnbSignersForCurrentTurn.
		try {
			await this.notifyEnbSignersForCurrentTurn(freshApt ?? apt)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`ENB witness invite after sign appointment=${apt.id}: ${msg.slice(0, 200)}`)
		}

		const [finalApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		const status = await this.buildStatus(finalApt ?? apt, ctx.userId)
		await this.emitSigningUpdate(apt.id, status)
		return { ok: true, status }
	}

	/**
	 * When a principal finishes document signing, open or extend ENB signing for that principal
	 * without requiring them to return for a second session.
	 *
	 * Pre-signed uses the in-app pad prompt path. Live DocOnChain / DocuSign signatures are
	 * written to the ENB via autoRecord (no pad). Once every live document including the ENP
	 * seal is done, ENB auto-opens and completes so End session unlocks without a manual
	 * "Complete notarization" click.
	 */
	async syncProgressiveEnbAfterDocumentSigning(
		appointmentId: string,
		documentFileObjectId: string
	): Promise<void> {
		if (this.progressiveEnbInflight.has(appointmentId)) return
		this.progressiveEnbInflight.add(appointmentId)
		try {
			await this.runProgressiveEnbAfterDocumentSigning(appointmentId, documentFileObjectId)
		} finally {
			this.progressiveEnbInflight.delete(appointmentId)
		}
	}

	private async runProgressiveEnbAfterDocumentSigning(
		appointmentId: string,
		documentFileObjectId: string
	): Promise<void> {
		const [row] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!row || !this.enbOperationsAllowed(row)) return

		let apt = await this.ensureEnbSigningStillOpen(row)
		// Mixed meetings: a live doc may have completed ENB before the pre-signed act/row exists.
		// Re-check coverage after sync below rather than bailing on a stale "completed".
		if (
			apt.enbSigningStatus === "completed" &&
			!(await this.hasMissingEnbCoverageForSealedDocuments(apt))
		) {
			return
		}

		const liveDoconchainForThisDoc =
			(await this.shouldRecordDoconchainPrincipalSignature(
				apt,
				documentFileObjectId,
				"principal"
			)) ||
			(await this.shouldRecordDoconchainPrincipalSignature(apt, documentFileObjectId, "witness"))
		if (liveDoconchainForThisDoc) {
			// Live DocOnChain: never open the in-app ENB pad. When every document (including the
			// ENP seal) is signed, auto-open ENB, record DocOnChain signatures, and complete.
			if (apt.enbSigningStatus === "not_started") {
				await this.autoOpenAndCompleteLiveDoconchainEnbIfReady(appointmentId)
				return
			}
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: new Date(),
					onlyFileObjectId: documentFileObjectId,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Progressive ENB live-doc registry sync appointment=${appointmentId} doc=${documentFileObjectId}: ${msg.slice(0, 200)}`
				)
			}
			await this.createSignatureRequests(apt.id, apt.clientUserId)
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
			const [freshLiveApt] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (!freshLiveApt) return
			await this.maybeCompleteSigning(freshLiveApt)
			const liveStatus = await this.buildStatus(freshLiveApt, apt.enpUserId)
			await this.emitSigningUpdate(appointmentId, liveStatus)
			return
		}

		const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
		if (progress.documentSignedPrincipalCount === 0) return

		const now = new Date()
		if (apt.enbSigningStatus === "completed") {
			const [reopened] = await db
				.update(appointments)
				.set({
					enbSigningStatus: "active",
					enbSigningCompletedAt: null,
					enbWitnessInvitesSentAt: null,
					updatedAt: now,
				})
				.where(eq(appointments.id, apt.id))
				.returning()
			if (reopened) {
				this.log.warn(
					`ENB signing: reopened appointment ${apt.id} for missing sealed-document coverage`
				)
				apt = reopened
			}
		}
		const openingEnb = apt.enbSigningStatus === "not_started"

		if (openingEnb) {
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Progressive ENB registry bootstrap appointment=${appointmentId}: ${msg.slice(0, 200)}`
				)
				return
			}

			const acts = await db
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(eq(registryActs.appointmentId, apt.id))
			if (!acts.length) {
				this.log.warn(
					`Progressive ENB bootstrap appointment=${appointmentId}: no registry acts yet — ENP may retry Complete notarization`
				)
				return
			}

			await db
				.update(appointments)
				.set({
					enbSigningStatus: "active",
					enbSigningStartedAt: now,
					updatedAt: now,
				})
				.where(eq(appointments.id, apt.id))
		} else {
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					onlyFileObjectId: documentFileObjectId,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Progressive ENB registry sync appointment=${appointmentId} doc=${documentFileObjectId}: ${msg.slice(0, 200)}`
				)
			}
		}

		await this.createSignatureRequests(apt.id, apt.clientUserId)

		// Live DocOnChain rows auto-record; any remaining pending (e.g. pre-signed in a mixed
		// batch) still get pad invites.
		await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
		try {
			const [forInvite] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (forInvite) await this.notifyEnbSignersForCurrentTurn(forInvite)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Progressive ENB invite appointment=${appointmentId}: ${msg.slice(0, 200)}`)
		}

		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!freshApt) return

		await this.maybeCompleteSigning(freshApt)
		const status = await this.buildStatus(freshApt, apt.enpUserId)
		await this.emitSigningUpdate(appointmentId, status)
	}

	/**
	 * Live DocOnChain REN/IEN: after the last document seal, prepare registry acts (with the
	 * same retries as Complete notarization), auto-record ENB signatures, and emit status so
	 * End session unlocks without a manual Complete notarization click. No-ops until every
	 * document including the notary is signed, or when pre-signed pad coverage is still missing.
	 */
	private async autoOpenAndCompleteLiveDoconchainEnbIfReady(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || !this.enbOperationsAllowed(apt)) return
		if (apt.enbSigningStatus !== "not_started") return
		if (!(await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt))) return

		const docsComplete = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		if (!docsComplete) {
			this.log.debug(
				`Live DocOnChain ENB auto-open deferred appointment=${appointmentId}: waiting for all document signatures / ENP seal`
			)
			return
		}

		const now = new Date()
		const retryDelaysMs = [0, 3_000, 8_000, 15_000]
		let acts: { id: string }[] = []

		for (const delayMs of retryDelaysMs) {
			if (delayMs > 0) {
				await new Promise(resolve => setTimeout(resolve, delayMs))
			}
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: true,
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`Live DocOnChain ENB auto-open registry sync appointment=${appointmentId}: ${msg.slice(0, 200)}`
				)
			}
			acts = await db
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(eq(registryActs.appointmentId, apt.id))
			if (acts.length > 0) break
		}

		if (!acts.length) {
			this.log.warn(
				`Live DocOnChain ENB auto-open appointment=${appointmentId}: no registry acts yet — ENP may retry Complete notarization`
			)
			return
		}

		await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!freshApt) return

		await this.maybeCompleteSigning(freshApt)
		const status = await this.buildStatus(freshApt, apt.enpUserId)
		await this.emitSigningUpdate(appointmentId, status)
	}

	/**
	 * DocOnChain IEN/REN: once every document signer including the ENP has sealed,
	 * automatically record each principal/witness DocOnChain signature onto pending ENB
	 * rows. Pre-sign IEN attestation is the acknowledgment source — no post-sign checkbox.
	 *
	 * Also safe to call after the appointment ended / ENB was marked completed, to backfill
	 * signatures that a premature finalize previously skipped.
	 */
	async autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return
		if (apt.kind === "commission_hearing") return
		if (apt.status !== "in_session" && apt.status !== "ended") return
		if (!(await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt))) return

		const docsComplete = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		if (!docsComplete && apt.status !== "ended") {
			this.log.debug(
				`ENB auto-record deferred appointment=${appointmentId}: waiting for ENP seal / all DocOnChain signatures`
			)
			return
		}

		if (apt.enbSigningStatus === "not_started" || apt.enbSigningStatus === "completed") {
			const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
			if (progress.documentSignedPrincipalCount === 0 && apt.status !== "ended") return
			const now = new Date()
			try {
				await this.registry.syncActsFromEndedMeeting({
					appointmentId: apt.id,
					enpUserId: apt.enpUserId,
					meetingEndedAt: now,
					allowDuringActiveSession: apt.status === "in_session",
					allowWhenMeetingSignaturesComplete: true,
					allowPartialMeetingSignatures: true,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`ENB auto-record registry bootstrap appointment=${appointmentId}: ${msg.slice(0, 200)}`
				)
				if (apt.enbSigningStatus === "not_started") return
			}
			await this.createSignatureRequests(apt.id, apt.clientUserId)
			if (apt.enbSigningStatus === "not_started") {
				await db
					.update(appointments)
					.set({
						enbSigningStatus: "active",
						enbSigningStartedAt: apt.enbSigningStartedAt ?? now,
						updatedAt: now,
					})
					.where(eq(appointments.id, apt.id))
			}
		} else {
			await this.createSignatureRequests(apt.id, apt.clientUserId)
		}

		const pending = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(
				and(
					eq(meetingEnbSignatureRequests.appointmentId, apt.id),
					eq(meetingEnbSignatureRequests.status, "pending")
				)
			)
			.orderBy(asc(meetingEnbSignatureRequests.createdAt))

		if (!pending.length) {
			const [fresh] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, apt.id))
				.limit(1)
			if (fresh) await this.maybeCompleteSigning(fresh)
			return
		}

		const now = new Date()
		let recorded = 0
		for (const row of pending) {
			if (row.signerRole !== "principal" && row.signerRole !== "witness") continue

			const [pendingAct] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, row.registryActId))
				.limit(1)
			const fileId = parseFileObjectIdFromDescription(pendingAct?.description)
			const useDoconchain = await this.shouldRecordDoconchainPrincipalSignature(
				apt,
				fileId,
				row.signerRole
			)
			if (!useDoconchain || !fileId) continue

			let signatureImageData: string
			try {
				signatureImageData = await this.resolveEsignPrincipalSignatureDataUrl({
					apt,
					documentFileId: fileId,
					signerUserId: row.signerUserId,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`ENB auto-record e-sign signature missing appointment=${appointmentId} request=${row.id}: ${msg.slice(0, 200)}`
				)
				continue
			}

			const acknowledgment = await this.resolveEnbAcknowledgmentFromPreSignAttestation({
				appointmentId: apt.id,
				documentFileId: fileId,
				signerUserId: row.signerUserId,
				signerRole: row.signerRole,
				notarizationType: apt.notarizationType,
			})

			await db
				.update(meetingEnbSignatureRequests)
				.set({
					status: "signed",
					signatureAcknowledgment: acknowledgment,
					signatureImageData,
					signedAt: now,
					updatedAt: now,
				})
				.where(eq(meetingEnbSignatureRequests.id, row.id))
			recorded += 1
		}

		if (recorded > 0) {
			this.log.log(
				`ENB auto-recorded ${recorded} e-sign signature(s) onto notarial book appointment=${appointmentId}`
			)
		}

		const [freshApt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, apt.id))
			.limit(1)
		if (freshApt) {
			await this.maybeCompleteSigning(freshApt)
			const status = await this.buildStatus(freshApt, apt.enpUserId)
			await this.emitSigningUpdate(appointmentId, status)
		}
	}

	private async resolveEnbAcknowledgmentFromPreSignAttestation(args: {
		appointmentId: string
		documentFileId: string
		signerUserId: string
		signerRole: "principal" | "witness"
		notarizationType:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
			| "inspection_request"
			| "reproduction_request"
			| null
	}): Promise<string> {
		const [attestation] = await db
			.select({ acknowledgmentText: ienNotarialAttestations.acknowledgmentText })
			.from(ienNotarialAttestations)
			.where(
				and(
					eq(ienNotarialAttestations.appointmentId, args.appointmentId),
					eq(ienNotarialAttestations.documentFileObjectId, args.documentFileId),
					eq(ienNotarialAttestations.userId, args.signerUserId),
					eq(ienNotarialAttestations.role, args.signerRole)
				)
			)
			.orderBy(desc(ienNotarialAttestations.confirmedAt))
			.limit(1)

		const fromAttestation = attestation?.acknowledgmentText?.trim()
		if (fromAttestation) return fromAttestation

		const actType = (args.notarizationType ?? "acknowledgment") as NotarialAttestationActType
		return enbSignatureAckTextFor({
			notarizationType: actType,
			role: args.signerRole,
		})
	}

	private async createSignatureRequests(appointmentId: string, fallbackClientUserId: string) {
		const [aptRow] = await db
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!aptRow) return

		const acts = dedupeRegistryActsByDocumentFile(
			await db
				.select()
				.from(registryActs)
				.where(eq(registryActs.appointmentId, appointmentId))
				.orderBy(asc(registryActs.createdAt))
		)

		if (!acts.length) return

		const fileIds = acts
			.map(a => parseFileObjectIdFromDescription(a.description))
			.filter((id): id is string => Boolean(id))

		// Pre-signed invitees must be on MSR before ENB rows are created, or they never get a pad.
		for (const fileId of fileIds) {
			try {
				if (!(await isPreSignedMeetingDocument(appointmentId, fileId))) continue
				await this.meetingSigners.ensurePresignedInvitedPartiesAsMeetingSigners({
					appointmentId,
					documentId: fileId,
					enpUserId: aptRow.enpUserId,
				})
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`ENB: could not ensure invited pre-signed parties appointment=${appointmentId} file=${fileId}: ${msg.slice(0, 200)}`
				)
			}
		}

		const progress = await this.countPrincipalProgress(appointmentId, aptRow.enpUserId)
		const eligibleSignerIds = new Set(progress.fullyDocumentSignedUserIds)

		const signerRows =
			fileIds.length > 0
				? await db
						.select({
							documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
							signerUserId: meetingSignatureRequests.signerUserId,
							signerRole: meetingSignatureRequests.signerRole,
							status: meetingSignatureRequests.status,
						})
						.from(meetingSignatureRequests)
						.where(
							and(
								eq(meetingSignatureRequests.appointmentId, appointmentId),
								inArray(meetingSignatureRequests.documentFileObjectId, fileIds),
								inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
							)
						)
				: []

		const signersByFile = new Map<
			string,
			{ signerUserId: string; signerRole: "principal" | "witness"; status: string }[]
		>()
		for (const r of signerRows) {
			const role = r.signerRole === "witness" ? "witness" : "principal"
			const list = signersByFile.get(r.documentFileObjectId) ?? []
			if (!list.some(p => p.signerUserId === r.signerUserId)) {
				list.push({ signerUserId: r.signerUserId, signerRole: role, status: r.status })
			}
			signersByFile.set(r.documentFileObjectId, list)
		}

		const userIds = new Set<string>()
		for (const act of acts) {
			const fileId = parseFileObjectIdFromDescription(act.description)
			const allSigners = fileId ? (signersByFile.get(fileId) ?? []) : []
			for (const s of allSigners.filter(s => s.status === "signed")) {
				userIds.add(s.signerUserId)
			}
		}
		const names = await this.loadDisplayNames([...userIds])
		const now = new Date()

		for (const act of acts) {
			const fileId = parseFileObjectIdFromDescription(act.description)
			const allSigners = fileId
				? (signersByFile.get(fileId) ?? [
						{
							signerUserId: fallbackClientUserId,
							signerRole: "principal" as const,
							status: "pending",
						},
					])
				: [
						{
							signerUserId: fallbackClientUserId,
							signerRole: "principal" as const,
							status: "pending",
						},
					]
			const signers = allSigners.filter(
				s => s.status === "signed" && eligibleSignerIds.has(s.signerUserId)
			)
			if (!signers.length) continue
			const entryNumber =
				act.entryNumber?.trim() ||
				formatEnbEntryNumber({
					actNumber: act.actNumber,
					pageNo: act.pageNo,
					executedAt: act.executedAt,
				})

			for (const signer of this.orderEnbSigners(signers)) {
				const defaultName = signer.signerRole === "witness" ? "Witness" : "Principal"
				const signerName = names.get(signer.signerUserId) ?? defaultName
				await db
					.insert(meetingEnbSignatureRequests)
					.values({
						appointmentId,
						registryActId: act.id,
						signerUserId: signer.signerUserId,
						signerRole: signer.signerRole,
						signerName,
						entryNumber,
						documentTitle: act.title,
						status: "pending",
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoNothing({
						target: [
							meetingEnbSignatureRequests.registryActId,
							meetingEnbSignatureRequests.signerUserId,
						],
					})
			}
		}
	}

	private async maybeCompleteSigning(apt: typeof appointments.$inferSelect) {
		apt = await this.ensureEnbSigningStillOpen(apt)
		if (apt.enbSigningStatus === "completed") return

		const rows = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))

		const docsCompleteIncludingNotary = await this.isAllDocumentSigningComplete(
			apt.id,
			apt.enpUserId,
			{ includeNotary: true }
		)
		const usesDoconchainEnb = await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)
		/** Live DocOnChain image-lag may finish later; pre-signed pad rows must stay active. */
		const canEarlyCompleteDoconchainEnb = () =>
			this.canCompleteLiveDoconchainEnbWithoutPad(apt, rows)

		if (!rows.length) {
			if (apt.enbSigningStatus === "active") {
				if (usesDoconchainEnb && docsCompleteIncludingNotary) {
					// DocOnChain IEN/REN: parties already attested + signed the document; create ENB
					// rows if missing. Mixed batches may still need the in-app pad for pre-signed docs.
					await this.createSignatureRequests(apt.id, apt.clientUserId)
					await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(apt.id)
					const afterCreate = await db
						.select()
						.from(meetingEnbSignatureRequests)
						.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))
					const padNeeded = await this.filterPendingThatNeedEnbPad(
						apt,
						afterCreate.filter(r => r.status === "pending")
					)
					if (padNeeded.length > 0 || (await this.hasMissingEnbCoverageForSealedDocuments(apt))) {
						this.log.debug(
							`ENB signing: appointment ${apt.id} kept active — ${padNeeded.length} pre-signed pad row(s) pending or sealed-doc coverage missing`
						)
						return
					}
					const now = new Date()
					const [updated] = await db
						.update(appointments)
						.set({
							enbSigningStatus: "completed",
							enbSigningCompletedAt: now,
							updatedAt: now,
						})
						.where(eq(appointments.id, apt.id))
						.returning()
					return
				}
				// Premature "active" (status poll completed→reopened before MSRs/ENB rows existed).
				// Reset so End session / Complete notarization UX is not stuck on a fake ENB open.
				if (!docsCompleteIncludingNotary) {
					const now = new Date()
					const [healed] = await db
						.update(appointments)
						.set({
							enbSigningStatus: "not_started",
							enbSigningStartedAt: null,
							enbSigningCompletedAt: null,
							enbWitnessInvitesSentAt: null,
							updatedAt: now,
						})
						.where(eq(appointments.id, apt.id))
						.returning()
					if (healed) {
						this.log.warn(
							`ENB signing: reset premature active for appointment ${apt.id} (no signature requests; documents incomplete)`
						)
					}
					return
				}
				this.log.warn(
					`ENB signing: appointment ${apt.id} is active but has no signature requests — not auto-completing`
				)
				return
			}
			const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
			if (progress.assignedPrincipalCount > 0) return
			if (progress.documentSignedPrincipalCount > 0) return
			// Session start can race MSR creation while registry acts already exist from booking.
			// Empty principal progress then is not "nothing to notarize" — do not false-complete.
			const notarizableIds = await this.resolveNotarizableMeetingDocumentIds(apt, apt.enpUserId)
			if (notarizableIds.length > 0) return
			const [act] = await db
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(eq(registryActs.appointmentId, apt.id))
				.limit(1)
			if (act) return

			const now = new Date()
			const [updated] = await db
				.update(appointments)
				.set({
					enbSigningStatus: "completed",
					enbSigningCompletedAt: now,
					updatedAt: now,
				})
				.where(eq(appointments.id, apt.id))
				.returning()
			return
		}

		const allSigned = rows.every(r => r.status === "signed")
		if (!allSigned) {
			// Pure live DocOnChain: do not block publish on signature-image fetch lag.
			// Mixed meetings keep ENB active until pre-signed principals finish the pad.
			if (await canEarlyCompleteDoconchainEnb()) {
				const now = new Date()
				const [updated] = await db
					.update(appointments)
					.set({
						enbSigningStatus: "completed",
						enbSigningCompletedAt: now,
						updatedAt: now,
					})
					.where(eq(appointments.id, apt.id))
					.returning()
			}
			return
		}

		const fullyComplete = await this.isEnbSigningFullyComplete(apt.id, apt.enpUserId)
		if (!fullyComplete && !(await canEarlyCompleteDoconchainEnb())) return

		const now = new Date()
		const [updated] = await db
			.update(appointments)
			.set({
				enbSigningStatus: "completed",
				enbSigningCompletedAt: now,
				updatedAt: now,
			})
			.where(eq(appointments.id, apt.id))
			.returning()
	}

	/**
	 * IEN DocOnChain: after the last document signature (ENP seal), fill reserved stamp acts,
	 * end the appointment so acts appear in the notarial book, and best-effort record DocOnChain
	 * ENB signature images (from document signing — no separate ENB signing step).
	 */
	async finalizeDoconchainIenAfterEnpSeal(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return
		// Pure IEN QuickSign, or hybrid after the booking is linked as quicksign.
		if (!appointmentSupportsIenSigning(apt) || apt.kind !== "quicksign") return
		if (!(await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt))) return

		// Already in the notarial book — only backfill ENB signature images, skip heavy re-sync.
		if (apt.status === "ended") {
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
			return
		}

		const docsComplete = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		if (!docsComplete) return

		const now = new Date()
		try {
			await this.registry.syncActsFromEndedMeeting({
				appointmentId: apt.id,
				enpUserId: apt.enpUserId,
				meetingEndedAt: now,
				allowDuringActiveSession: true,
				allowWhenMeetingSignaturesComplete: true,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`IEN seal registry sync appointment=${appointmentId}: ${msg.slice(0, 200)}`)
		}

		await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)

		const [fresh] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!fresh) return

		if (fresh.enbSigningStatus !== "completed") {
			await db
				.update(appointments)
				.set({
					enbSigningStatus: "completed",
					enbSigningCompletedAt: fresh.enbSigningCompletedAt ?? now,
					updatedAt: now,
				})
				.where(eq(appointments.id, appointmentId))
		}

		// Appointment stays open until the ENP presses Done (publishIenToNotarialBook).
		void this.continueDoconchainEnbSignatureBackfill(appointmentId).catch(e => {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`IEN ENB signature backfill appointment=${appointmentId}: ${msg.slice(0, 200)}`)
		})
	}

	/**
	 * IEN QuickSign notarial-book gate. Live IEN publishes once every document is signed and
	 * ENP-sealed; pre-signed IEN also waits until every principal/witness signed the ENB.
	 */
	async resolveIenNotarialBookReadiness(
		appointmentId: string
	): Promise<{ ready: boolean; reason: string | null }> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return { ready: false, reason: "Appointment not found." }

		const docsSealed = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		if (!docsSealed) {
			return {
				ready: false,
				reason: "Waiting for every document signature and the ENP seal to be recorded.",
			}
		}

		// Multi-doc review queues link document 2+ only when Send sign links runs.
		// Do not end the shared appointment after document 1 seals.
		if (await hasUnfinishedIenReviewQueueDocuments(apt.id)) {
			return {
				ready: false,
				reason: "Waiting for remaining documents in this review queue to be sealed.",
			}
		}

		if (await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)) {
			return { ready: true, reason: null }
		}

		const enbRows = await db
			.select({ status: meetingEnbSignatureRequests.status })
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))
		const pending = enbRows.filter(r => r.status !== "signed").length
		if (enbRows.length === 0 || pending > 0) {
			return {
				ready: false,
				reason:
					enbRows.length === 0
						? "Waiting for principals and witnesses to sign the notarial book."
						: `Waiting for ${pending} notarial book ${pending === 1 ? "signature" : "signatures"} from principals/witnesses.`,
			}
		}
		return { ready: true, reason: null }
	}

	private async continueDoconchainEnbSignatureBackfill(appointmentId: string): Promise<void> {
		for (const delay of ENB_AUTO_RECORD_RETRY_DELAYS_MS) {
			if (delay > 0) await sleep(delay)
			await this.autoRecordDoconchainEnbSignaturesIfDocumentComplete(appointmentId)
			const [apt] = await db
				.select({ enpUserId: appointments.enpUserId })
				.from(appointments)
				.where(eq(appointments.id, appointmentId))
				.limit(1)
			if (!apt) return
			if (await this.isEnbSigningFullyComplete(appointmentId, apt.enpUserId)) return
		}
	}

	private async buildStatus(
		apt: typeof appointments.$inferSelect,
		currentUserId: string
	): Promise<MeetingEnbSigningStatus> {
		let workingApt = await this.ensureEnbSigningStillOpen(apt)

		// Heal sessions stuck on "active" after all party ENB rows are signed (e.g. prior notary deadlock).
		if (workingApt.enbSigningStatus === "active") {
			await this.maybeCompleteSigning(workingApt)
			const [refreshed] = await db
				.select()
				.from(appointments)
				.where(eq(appointments.id, workingApt.id))
				.limit(1)
			if (refreshed) workingApt = refreshed
		}

		const all = await this.loadAllRequests(workingApt.id)

		if (workingApt.enbSigningStatus === "completed" && all.length === 0) {
			const [act] = await db
				.select({ id: registryActs.id })
				.from(registryActs)
				.where(eq(registryActs.appointmentId, workingApt.id))
				.limit(1)
			if (!act) {
				const now = new Date()
				const [healed] = await db
					.update(appointments)
					.set({
						enbSigningStatus: "not_started",
						enbSigningStartedAt: null,
						enbSigningCompletedAt: null,
						enbWitnessInvitesSentAt: null,
						updatedAt: now,
					})
					.where(eq(appointments.id, workingApt.id))
					.returning()
				if (healed) {
					this.log.warn(
						`ENB signing: reset false completion for appointment ${workingApt.id} (no registry act or ENB requests)`
					)
					workingApt = healed
				}
			}
		}

		const requests = workingApt.id === apt.id ? all : await this.loadAllRequests(workingApt.id)
		const signedCount = requests.filter(r => r.status === "signed").length
		let myPending = requests.filter(r => r.signerUserId === currentUserId && r.status === "pending")
		const userDocComplete = await this.hasUserCompletedAllDocumentSignatures(
			workingApt.id,
			currentUserId,
			workingApt.enpUserId
		)
		if (!userDocComplete) {
			myPending = []
		}

		const principalProgress = await this.countPrincipalProgress(workingApt.id, workingApt.enpUserId)
		const enbSignedPrincipalCount = await this.countEnbSignedPrincipalCount(
			workingApt.id,
			workingApt.enpUserId,
			principalProgress
		)
		const ienLiveUsesDoconchainPrincipalSignature =
			await this.appointmentUsesIenLiveDoconchainPrincipalSignature(workingApt)
		const allPending = requests.filter(r => r.status === "pending")
		// Live DocOnChain rows are auto-recorded on seal — never surface them as pad prompts.
		// Mixed meetings keep only pre-signed rows in myPending / pad-needed pending counts.
		const padNeededPending = await this.filterPendingThatNeedEnbPad(workingApt, allPending)
		if (myPending.length > 0) {
			myPending = await this.filterPendingThatNeedEnbPad(workingApt, myPending)
		}
		const enbSigningRecorded =
			(await this.isEnbSigningFullyComplete(workingApt.id, workingApt.enpUserId)) ||
			(ienLiveUsesDoconchainPrincipalSignature &&
				workingApt.enbSigningStatus === "completed" &&
				padNeededPending.length === 0 &&
				(await this.canCompleteLiveDoconchainEnbWithoutPad(workingApt, allPending)))
		const canEndSession =
			enbSigningRecorded && (await this.areSealedNotarizedPdfsStored(workingApt.id))
		const myPendingRequiresPresence = await this.pendingEntriesRequirePresence(
			workingApt,
			currentUserId,
			myPending
		)
		// Prefer pad-needed pending for client/ENP UX when live DocOnChain rows also exist;
		// pure pre-signed meetings are unchanged (every pending row needs the pad).
		const pendingCount = ienLiveUsesDoconchainPrincipalSignature
			? padNeededPending.length
			: requests.length - signedCount

		return {
			appointmentId: workingApt.id,
			status: workingApt.enbSigningStatus,
			startedAt: workingApt.enbSigningStartedAt?.toISOString() ?? null,
			completedAt: workingApt.enbSigningCompletedAt?.toISOString() ?? null,
			totalRequests: requests.length,
			signedCount,
			pendingCount,
			assignedPrincipalCount: principalProgress.assignedPrincipalCount,
			documentSignedPrincipalCount: principalProgress.documentSignedPrincipalCount,
			enbSignedPrincipalCount,
			canStartEnbSigning: principalProgress.documentSignedPrincipalCount > 0,
			canEndSession,
			myPending,
			ienLiveUsesDoconchainPrincipalSignature,
			myPendingRequiresPresence,
		}
	}

	/**
	 * Pre-signed IEN in-person: parties pass liveness + location near the ENP before signing ENB.
	 * Parties who already attested (with that check) before the ENP sealed are not asked again.
	 */
	private async pendingEntriesRequirePresence(
		apt: typeof appointments.$inferSelect,
		userId: string,
		pending: { registryActId: string }[]
	): Promise<boolean> {
		if (!pending.length || apt.kind !== "quicksign" || !appointmentSupportsIenSigning(apt)) {
			return false
		}
		for (const row of pending) {
			const [act] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, row.registryActId))
				.limit(1)
			const fileId = parseFileObjectIdFromDescription(act?.description)
			if (!fileId || !(await isPreSignedMeetingDocument(apt.id, fileId))) continue
			const qs = await this.loadMeetingDoconchainProject(apt.enpUserId, fileId, apt.id)
			if (!qs) return true
			const [attested] = await db
				.select({ id: ienNotarialAttestations.id })
				.from(ienNotarialAttestations)
				.where(
					and(
						eq(ienNotarialAttestations.quicksignProjectId, qs.id),
						eq(ienNotarialAttestations.userId, userId)
					)
				)
				.limit(1)
			if (!attested) return true
		}
		return false
	}

	private async hasUserCompletedAllDocumentSignatures(
		appointmentId: string,
		userId: string,
		enpUserId: string
	): Promise<boolean> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return false

		const fileObjectIds = await this.resolveNotarizableMeetingDocumentIds(apt, enpUserId)
		if (!fileObjectIds.length) return false

		const rows = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.signerUserId, userId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds)
				)
			)

		if (!rows.length) return false
		return rows.every(r => r.status === "signed")
	}

	/**
	 * Document signatures for ENB / party-completion checks.
	 * Exclude the notary by default. DocOnChain IEN/REN auto-records ENB after the ENP seals
	 * (callers pass includeNotary: true for that path).
	 */
	private async isAllDocumentSigningComplete(
		appointmentId: string,
		enpUserId: string,
		opts?: { includeNotary?: boolean }
	): Promise<boolean> {
		const includeNotary = opts?.includeNotary === true
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return false

		const fileObjectIds = await this.resolveNotarizableMeetingDocumentIds(apt, enpUserId)
		if (!fileObjectIds.length) return false

		const rows = await db
			.select({
				status: meetingSignatureRequests.status,
				signerRole: meetingSignatureRequests.signerRole,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds)
				)
			)

		const relevant = includeNotary ? rows : rows.filter(r => r.signerRole !== "notary")
		if (!relevant.length) return false
		return relevant.every(r => r.status === "signed")
	}

	private async countPrincipalProgress(
		appointmentId: string,
		enpUserId: string
	): Promise<{
		assignedPrincipalCount: number
		documentSignedPrincipalCount: number
		fullyDocumentSignedUserIds: string[]
		fullyDocumentSignedPrincipalUserIds: string[]
		fullyDocumentSignedWitnessUserIds: string[]
		allPrincipalsDocumentComplete: boolean
	}> {
		const empty = {
			assignedPrincipalCount: 0,
			documentSignedPrincipalCount: 0,
			fullyDocumentSignedUserIds: [] as string[],
			fullyDocumentSignedPrincipalUserIds: [] as string[],
			fullyDocumentSignedWitnessUserIds: [] as string[],
			allPrincipalsDocumentComplete: false,
		}
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return empty

		const notarizableIds = await this.resolveNotarizableMeetingDocumentIds(apt, enpUserId)
		const fileObjectIds = await this.filterPreSignedDocumentsAwaitingEnpSeal(apt, notarizableIds)
		if (!fileObjectIds.length) return empty

		const rows = await db
			.select({
				signerUserId: meetingSignatureRequests.signerUserId,
				signerRole: meetingSignatureRequests.signerRole,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					inArray(meetingSignatureRequests.documentFileObjectId, fileObjectIds),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"])
				)
			)

		const byUser = new Map<
			string,
			{ assigned: number; signed: number; role: "principal" | "witness" }
		>()
		for (const row of rows) {
			const userId = row.signerUserId?.trim()
			if (!userId) continue
			const role = row.signerRole === "witness" ? "witness" : "principal"
			const entry = byUser.get(userId) ?? { assigned: 0, signed: 0, role }
			entry.assigned += 1
			if (row.status === "signed") entry.signed += 1
			entry.role = role
			byUser.set(userId, entry)
		}

		const fullyDocumentSignedUserIds: string[] = []
		const fullyDocumentSignedPrincipalUserIds: string[] = []
		const fullyDocumentSignedWitnessUserIds: string[] = []
		let assignedPrincipalCount = 0
		let principalsFullyDone = 0

		for (const [userId, counts] of byUser) {
			const fullyDone = counts.assigned > 0 && counts.signed === counts.assigned
			if (counts.role === "principal") {
				assignedPrincipalCount += 1
				if (fullyDone) {
					principalsFullyDone += 1
					fullyDocumentSignedPrincipalUserIds.push(userId)
					fullyDocumentSignedUserIds.push(userId)
				}
			} else if (fullyDone) {
				fullyDocumentSignedWitnessUserIds.push(userId)
				fullyDocumentSignedUserIds.push(userId)
			}
		}

		return {
			assignedPrincipalCount,
			documentSignedPrincipalCount: principalsFullyDone,
			fullyDocumentSignedUserIds,
			fullyDocumentSignedPrincipalUserIds,
			fullyDocumentSignedWitnessUserIds,
			allPrincipalsDocumentComplete:
				assignedPrincipalCount > 0 && principalsFullyDone === assignedPrincipalCount,
		}
	}

	/**
	 * Pre-signed IEN: principals/witnesses are marked signed up front, but ENB only opens once the
	 * ENP has sealed that document — drop pre-signed documents whose notary row is not signed yet.
	 */
	private async filterPreSignedDocumentsAwaitingEnpSeal(
		apt: typeof appointments.$inferSelect,
		fileObjectIds: string[]
	): Promise<string[]> {
		const kept: string[] = []
		for (const fileObjectId of fileObjectIds) {
			const qs = await this.loadMeetingDoconchainProject(apt.enpUserId, fileObjectId, apt.id)
			const preSigned =
				qs?.signingMode === "pre_signed" || (await isPreSignedMeetingDocument(apt.id, fileObjectId))
			if (!preSigned) {
				kept.push(fileObjectId)
				continue
			}
			const [notaryRow] = await db
				.select({ status: meetingSignatureRequests.status })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, fileObjectId),
						eq(meetingSignatureRequests.signerRole, "notary")
					)
				)
				.limit(1)
			if (notaryRow?.status === "signed") kept.push(fileObjectId)
		}
		return kept
	}

	private async countEnbSignedPrincipalCount(
		appointmentId: string,
		enpUserId: string,
		principalProgress?: {
			assignedPrincipalCount: number
			documentSignedPrincipalCount: number
			fullyDocumentSignedUserIds: string[]
			fullyDocumentSignedPrincipalUserIds: string[]
			fullyDocumentSignedWitnessUserIds: string[]
			allPrincipalsDocumentComplete: boolean
		}
	): Promise<number> {
		const progress =
			principalProgress ?? (await this.countPrincipalProgress(appointmentId, enpUserId))
		const principalIds = progress.fullyDocumentSignedPrincipalUserIds
		if (!principalIds.length) return 0

		const enbRows = await db
			.select({
				signerUserId: meetingEnbSignatureRequests.signerUserId,
				signerRole: meetingEnbSignatureRequests.signerRole,
				status: meetingEnbSignatureRequests.status,
			})
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))

		let count = 0
		for (const userId of principalIds) {
			const enbForUser = enbRows.filter(
				r => r.signerUserId === userId && r.signerRole === "principal"
			)
			if (enbForUser.length > 0 && enbForUser.every(r => r.status === "signed")) {
				count += 1
			}
		}
		return count
	}

	private async loadAllRequests(appointmentId: string): Promise<MeetingEnbSignatureRequest[]> {
		const rows = await db
			.select()
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))
			.orderBy(asc(meetingEnbSignatureRequests.createdAt))

		const mapped: MeetingEnbSignatureRequest[] = rows.map(r => ({
			id: r.id,
			appointmentId: r.appointmentId,
			registryActId: r.registryActId,
			signerUserId: r.signerUserId,
			signerRole: r.signerRole,
			signerName: r.signerName,
			entryNumber: r.entryNumber,
			documentTitle: r.documentTitle,
			status: r.status,
			signatureAcknowledgment: r.signatureAcknowledgment ?? null,
			signatureImageData: r.signatureImageData ?? null,
			signedAt: r.signedAt?.toISOString() ?? null,
			preSignedForSigner: false,
		}))
		return this.attachPreSignedForSigner(appointmentId, mapped)
	}

	/**
	 * Stamp each ENB request with the ENP's confirmed pre-signed verdict for that
	 * signer. The Sign ENB pad uses this flag only ? never the client's upload claim.
	 */
	private async attachPreSignedForSigner(
		appointmentId: string,
		requests: MeetingEnbSignatureRequest[]
	): Promise<MeetingEnbSignatureRequest[]> {
		if (requests.length === 0) return requests

		const actIds = [...new Set(requests.map(r => r.registryActId))]
		const acts = await db
			.select({ id: registryActs.id, description: registryActs.description })
			.from(registryActs)
			.where(inArray(registryActs.id, actIds))
		const fileIdByAct = new Map(
			acts.map(act => [act.id, parseFileObjectIdFromDescription(act.description)])
		)

		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		const emailByUserId = await this.loadUserEmails([...new Set(requests.map(r => r.signerUserId))])

		const reviewByFile = new Map<
			string,
			Awaited<ReturnType<typeof reviewFileSigningVerdictForAppointmentFile>>
		>()
		const preSignedDocByFile = new Map<string, boolean>()

		const result: MeetingEnbSignatureRequest[] = []
		for (const request of requests) {
			const fileId = fileIdByAct.get(request.registryActId) ?? null
			if (!fileId) {
				result.push({ ...request, preSignedForSigner: false })
				continue
			}
			if (!reviewByFile.has(fileId)) {
				reviewByFile.set(
					fileId,
					await reviewFileSigningVerdictForAppointmentFile(appointmentId, fileId)
				)
			}
			const reviewFile = reviewByFile.get(fileId) ?? null
			if (!reviewFile && !preSignedDocByFile.has(fileId)) {
				preSignedDocByFile.set(fileId, await isPreSignedMeetingDocument(appointmentId, fileId))
			}
			result.push({
				...request,
				preSignedForSigner: resolveEnpConfirmedPreSignedForSigner({
					reviewFile,
					isPreSignedDocument: preSignedDocByFile.get(fileId) === true,
					signerUserId: request.signerUserId,
					clientUserId: apt?.clientUserId ?? null,
					emailByUserId,
				}),
			})
		}
		return result
	}

	private async emitSigningUpdate(appointmentId: string, status: MeetingEnbSigningStatus) {
		const payload = {
			appointmentId,
			status: status.status,
			pendingCount: status.pendingCount,
			signedCount: status.signedCount,
		}

		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		const enbSigners = await db
			.select({ signerUserId: meetingEnbSignatureRequests.signerUserId })
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))

		const notifyUserIds = new Set<string>()
		if (apt?.clientUserId) notifyUserIds.add(apt.clientUserId)
		if (apt?.enpUserId) notifyUserIds.add(apt.enpUserId)
		for (const row of enbSigners) notifyUserIds.add(row.signerUserId)

		for (const userId of notifyUserIds) {
			this.events.emitToUser(userId, "session:enb-signing", payload)
		}

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (room) {
			this.events.emitToSession(room.id, "session:enb-signing", payload)
		}
	}

	/**
	 * Completed live-signed documents must have the sealed notarized PDF stored (webhook copy)
	 * before the session can end — View/Download right after the room closes breaks otherwise.
	 * Pre-signed projects serve the uploaded PDF, so they never block.
	 */
	private async areSealedNotarizedPdfsStored(appointmentId: string): Promise<boolean> {
		const rows = await db
			.select({
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				notarizedFileObjectId: quicksignProjects.notarizedFileObjectId,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.appointmentId, appointmentId))
		return rows.every(r => {
			if (r.signingMode === "pre_signed") return true
			if (r.notarizedFileObjectId?.trim()) return true
			if (r.status === "completed") return false
			// DocOnChain project mid-signing: by the time ending is otherwise allowed, every signature
			// (including the ENP seal) is recorded, so this status only persists while the completed
			// webhook / first View has not stored the sealed PDF yet. Hold the session open until then.
			if (
				Boolean(r.doconchainProjectUuid?.trim()) &&
				(r.status === "pending_signatures" || r.status === "partially_signed")
			) {
				return false
			}
			return true
		})
	}

	/** ENB completes only when every assigned principal finished document + notarial book signing. */
	private async isEnbSigningFullyComplete(
		appointmentId: string,
		enpUserId: string
	): Promise<boolean> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return false

		const progress = await this.countPrincipalProgress(appointmentId, enpUserId)
		if (progress.assignedPrincipalCount === 0) return false
		if (progress.documentSignedPrincipalCount < progress.assignedPrincipalCount) return false

		// Include notary so mixed meetings cannot complete ENB while a pre-signed doc still
		// awaits the ENP seal (and therefore has no pad row yet).
		if (
			!(await this.isAllDocumentSigningComplete(appointmentId, enpUserId, {
				includeNotary: true,
			}))
		) {
			return false
		}

		const enbRows = await db
			.select({
				signerUserId: meetingEnbSignatureRequests.signerUserId,
				signerRole: meetingEnbSignatureRequests.signerRole,
				status: meetingEnbSignatureRequests.status,
			})
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, appointmentId))

		if (!enbRows.length || !enbRows.every(r => r.status === "signed")) return false

		// A rescheduled live DocOnChain meeting can retain its signed ENB row while
		// the earlier coverage check still points at the pre-reschedule registry state.
		// The signed document + signed ENB rows are authoritative for this live path;
		// preserve the stricter per-document coverage requirement for pre-signed/mixed flows.
		const liveDoconchain = await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)
		const rescheduledLiveDoconchain = liveDoconchain && Boolean(apt.rescheduledAt)
		if (!rescheduledLiveDoconchain && (await this.hasMissingEnbCoverageForSealedDocuments(apt))) {
			return false
		}

		for (const userId of progress.fullyDocumentSignedUserIds) {
			const enbForUser = enbRows.filter(r => r.signerUserId === userId)
			if (!enbForUser.length || !enbForUser.every(r => r.status === "signed")) return false
		}

		return true
	}

	/**
	 * Live DocOnChain signatures already satisfy the party-signature step in the ENB. If
	 * copying a signature image from DocOnChain is delayed, do not make the signer repeat
	 * the signature on the in-app pad. Pre-signed rows still require that pad.
	 */
	private async canCompleteLiveDoconchainEnbWithoutPad(
		apt: typeof appointments.$inferSelect,
		// Only status + the pad-filter keys are read, so accept DB rows or the pending-entry DTO.
		rows?: { status: string; signerRole: string; registryActId: string; signerUserId: string }[]
	): Promise<boolean> {
		const liveDoconchain = await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)
		if (!liveDoconchain) return false

		const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
		if (
			progress.assignedPrincipalCount === 0 ||
			progress.documentSignedPrincipalCount < progress.assignedPrincipalCount
		) {
			return false
		}
		if (
			!(await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
				includeNotary: true,
			}))
		) {
			return false
		}
		if (await this.hasMissingEnbCoverageForSealedDocuments(apt)) return false

		const requests = rows ?? (await this.loadAllRequests(apt.id))
		const pending = requests.filter(r => r.status === "pending")
		const padNeeded = await this.filterPendingThatNeedEnbPad(apt, pending)
		return padNeeded.length === 0
	}

	/**
	 * ENB status/readiness must agree with the live-signing completion rule used when the
	 * appointment is marked completed, while preserving strict pad signing for pre-signed docs.
	 */
	private async isEnbSigningReadyToEndSession(
		apt: typeof appointments.$inferSelect
	): Promise<boolean> {
		if (await this.isEnbSigningFullyComplete(apt.id, apt.enpUserId)) return true
		if (apt.enbSigningStatus !== "completed") return false
		return this.canCompleteLiveDoconchainEnbWithoutPad(apt)
	}

	/**
	 * True when a sealed notarizable document still lacks ENB rows for its signed principals /
	 * witnesses — e.g. live doc finished first in a mixed meeting before the pre-signed act exists.
	 */
	private async hasMissingEnbCoverageForSealedDocuments(
		apt: typeof appointments.$inferSelect
	): Promise<boolean> {
		const notarizableIds = await this.resolveNotarizableMeetingDocumentIds(apt, apt.enpUserId)
		const sealedIds = await this.filterPreSignedDocumentsAwaitingEnpSeal(apt, notarizableIds)
		if (!sealedIds.length) return false

		const acts = await db
			.select({ id: registryActs.id, description: registryActs.description })
			.from(registryActs)
			.where(eq(registryActs.appointmentId, apt.id))
		const actByFile = new Map<string, string>()
		for (const act of acts) {
			const fileId = parseFileObjectIdFromDescription(act.description)
			if (fileId) actByFile.set(fileId, act.id)
		}

		const enbRows = await db
			.select({
				registryActId: meetingEnbSignatureRequests.registryActId,
				signerUserId: meetingEnbSignatureRequests.signerUserId,
			})
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))

		const partyRows = await db
			.select({
				documentFileObjectId: meetingSignatureRequests.documentFileObjectId,
				signerUserId: meetingSignatureRequests.signerUserId,
				status: meetingSignatureRequests.status,
			})
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, apt.id),
					inArray(meetingSignatureRequests.documentFileObjectId, sealedIds),
					inArray(meetingSignatureRequests.signerRole, ["principal", "witness"]),
					eq(meetingSignatureRequests.status, "signed")
				)
			)

		for (const fileId of sealedIds) {
			const actId = actByFile.get(fileId)
			if (!actId) return true
			const parties = partyRows.filter(r => r.documentFileObjectId === fileId)
			for (const party of parties) {
				const covered = enbRows.some(
					r => r.registryActId === actId && r.signerUserId === party.signerUserId
				)
				if (!covered) return true
			}
		}
		return false
	}

	/**
	 * Re-open ENB when the session was marked complete but more signers were added or still
	 * need document / notarial book signatures (staggered principal joining).
	 */
	private async ensureEnbSigningStillOpen(
		apt: typeof appointments.$inferSelect
	): Promise<typeof appointments.$inferSelect> {
		if (apt.enbSigningStatus !== "completed") return apt

		const fullyComplete = await this.isEnbSigningReadyToEndSession(apt)
		if (fullyComplete) return apt

		const enbRows = await db
			.select({ id: meetingEnbSignatureRequests.id })
			.from(meetingEnbSignatureRequests)
			.where(eq(meetingEnbSignatureRequests.appointmentId, apt.id))
			.limit(1)
		const docsComplete = await this.isAllDocumentSigningComplete(apt.id, apt.enpUserId, {
			includeNotary: true,
		})
		// False completion before any ENB row existed (e.g. status poll raced MSR creation):
		// reopen to active with null startedAt leaves the session stuck. Reset instead.
		if (!enbRows.length && !docsComplete) {
			const now = new Date()
			const [reset] = await db
				.update(appointments)
				.set({
					enbSigningStatus: "not_started",
					enbSigningStartedAt: null,
					enbSigningCompletedAt: null,
					enbWitnessInvitesSentAt: null,
					updatedAt: now,
				})
				.where(eq(appointments.id, apt.id))
				.returning()
			if (reset) {
				this.log.warn(
					`ENB signing: reset false completion for appointment ${apt.id} (no ENB requests; documents incomplete)`
				)
				return reset
			}
			return apt
		}

		const now = new Date()
		const [reopened] = await db
			.update(appointments)
			.set({
				enbSigningStatus: "active",
				enbSigningStartedAt: apt.enbSigningStartedAt ?? now,
				enbSigningCompletedAt: null,
				enbWitnessInvitesSentAt: null,
				updatedAt: now,
			})
			.where(eq(appointments.id, apt.id))
			.returning()

		if (reopened) {
			this.log.warn(
				`ENB signing: reopened appointment ${apt.id} — additional signers still need notarial book signatures`
			)
			return reopened
		}

		return apt
	}

	/**
	 * IEN QuickSign appointments may retain quote-payment staging PDFs alongside the QuickSign
	 * file that was actually signed. Only enforce completion on documents that participated in signing.
	 */
	private async resolveNotarizableMeetingDocumentIds(
		apt: typeof appointments.$inferSelect,
		enpUserId: string
	): Promise<string[]> {
		const docs = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, apt.id))

		const fileObjectIds = docs
			.map(d => d.fileObjectId?.trim())
			.filter((id): id is string => Boolean(id))

		if (!this.isIenQuicksignAppointment(apt)) {
			return fileObjectIds
		}

		const relevant = new Set<string>()
		for (const fileObjectId of fileObjectIds) {
			if (await isPreSignedMeetingDocument(apt.id, fileObjectId)) {
				relevant.add(fileObjectId)
				continue
			}

			const sigRows = await db
				.select({ id: meetingSignatureRequests.id })
				.from(meetingSignatureRequests)
				.where(
					and(
						eq(meetingSignatureRequests.appointmentId, apt.id),
						eq(meetingSignatureRequests.documentFileObjectId, fileObjectId)
					)
				)
				.limit(1)
			if (sigRows.length > 0) {
				relevant.add(fileObjectId)
				continue
			}

			const qs = await this.loadMeetingDoconchainProject(enpUserId, fileObjectId, apt.id)
			if (qs) relevant.add(fileObjectId)
		}

		return [...relevant]
	}

	/** Keep DocOnChain project row in sync after REN meeting signing finishes (registry / PDF jobs). */
	private async healMeetingDoconchainProjectCompleted(
		enpUserId: string,
		documentId: string,
		appointmentId: string
	) {
		const qs = await this.loadMeetingDoconchainProject(enpUserId, documentId, appointmentId)
		if (!qs?.id || qs.status === "completed") return

		const now = new Date()
		await db
			.update(quicksignProjects)
			.set({ status: "completed", completedAt: now, updatedAt: now })
			.where(eq(quicksignProjects.id, qs.id))
	}

	private async loadMeetingDoconchainProject(
		enpUserId: string,
		documentId: string,
		appointmentId: string
	) {
		const [byAppointmentDoc] = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, documentId)
				)
			)
			.limit(1)
		if (byAppointmentDoc) return byAppointmentDoc

		const [byAppointment] = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				documentFileObjectId: quicksignProjects.documentFileObjectId,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(eq(quicksignProjects.appointmentId, appointmentId))
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		if (byAppointment?.documentFileObjectId === documentId) {
			return {
				id: byAppointment.id,
				status: byAppointment.status,
				signingMode: byAppointment.signingMode,
				doconchainProjectUuid: byAppointment.doconchainProjectUuid,
				signingProvider: byAppointment.signingProvider,
			}
		}

		const [row] = await db
			.select({
				id: quicksignProjects.id,
				status: quicksignProjects.status,
				signingMode: quicksignProjects.signingMode,
				doconchainProjectUuid: quicksignProjects.doconchainProjectUuid,
				signingProvider: quicksignProjects.signingProvider,
			})
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.enpUserId, enpUserId),
					eq(quicksignProjects.documentFileObjectId, documentId)
				)
			)
			.orderBy(desc(quicksignProjects.createdAt))
			.limit(1)
		return row
	}

	/** Live in-app qsign (no DocOnChain UUID) — same ENB auto-record treatment as live e-sign. */
	private async documentUsesQsignLiveSigning(
		appointmentId: string,
		documentFileId: string
	): Promise<boolean> {
		const [qs] = await db
			.select({ signingProvider: quicksignProjects.signingProvider })
			.from(quicksignProjects)
			.where(
				and(
					eq(quicksignProjects.appointmentId, appointmentId),
					eq(quicksignProjects.documentFileObjectId, documentFileId)
				)
			)
			.limit(1)
		if (qs?.signingProvider === "qsign") return true

		const [req] = await db
			.select({ signingProvider: meetingSignatureRequests.signingProvider })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileId)
				)
			)
			.limit(1)
		return req?.signingProvider === "qsign"
	}

	/**
	 * IEN/REN live meetings: ENB records the signature already applied on DocOnChain / qsign.
	 * Pre-signed IEN/REN are excluded — parties never sign on DocOnChain, so they use the in-app pad.
	 * Commission hearings are excluded.
	 */
	private async shouldRecordDoconchainPrincipalSignature(
		apt: typeof appointments.$inferSelect,
		documentFileId: string | null,
		signerRole: "principal" | "witness"
	): Promise<boolean> {
		if (signerRole !== "principal" && signerRole !== "witness") return false
		if (!documentFileId) return false
		if (apt.kind === "commission_hearing") return false
		if (
			apt.sessionMode !== "in_person" &&
			apt.sessionMode !== "remote" &&
			apt.sessionMode !== "hybrid"
		) {
			return false
		}
		// Pre-signed: ENP-only on DocOnChain — principals/witnesses draw on the ENB pad.
		if (await isPreSignedMeetingDocument(apt.id, documentFileId)) return false
		const qs = await this.loadMeetingDoconchainProject(apt.enpUserId, documentFileId, apt.id)
		if (qs?.signingMode === "pre_signed") return false
		if (qs?.signingProvider === "qsign") return true
		if (await this.documentUsesQsignLiveSigning(apt.id, documentFileId)) return true
		return Boolean(qs?.doconchainProjectUuid?.trim())
	}

	/** True when this meeting uses DocOnChain signatures for ENB (IEN/REN live only — not pre-signed). */
	private async appointmentUsesIenLiveDoconchainPrincipalSignature(
		apt: typeof appointments.$inferSelect
	): Promise<boolean> {
		if (apt.kind === "commission_hearing") return false
		if (
			apt.sessionMode !== "in_person" &&
			apt.sessionMode !== "remote" &&
			apt.sessionMode !== "hybrid"
		) {
			return false
		}
		const fileObjectIds = await this.resolveNotarizableMeetingDocumentIds(apt, apt.enpUserId)
		for (const fileObjectId of fileObjectIds) {
			if (await this.shouldRecordDoconchainPrincipalSignature(apt, fileObjectId, "principal")) {
				return true
			}
			if (await this.shouldRecordDoconchainPrincipalSignature(apt, fileObjectId, "witness")) {
				return true
			}
		}
		return false
	}

	private async resolveEsignPrincipalSignatureDataUrl(args: {
		apt: typeof appointments.$inferSelect
		documentFileId: string
		signerUserId: string
	}): Promise<string> {
		const qs = await this.loadMeetingDoconchainProject(
			args.apt.enpUserId,
			args.documentFileId,
			args.apt.id
		)
		if (
			qs?.signingProvider === "qsign" ||
			(await this.documentUsesQsignLiveSigning(args.apt.id, args.documentFileId))
		) {
			return this.resolveQsignPrincipalSignatureDataUrl(args)
		}

		const projectUuid = qs?.doconchainProjectUuid?.trim()
		if (!projectUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message: "E-sign project is missing for this document — cannot record the ENB signature",
			})
		}

		const emails = await this.loadUserEmails([args.signerUserId])
		const signerEmail = emails.get(args.signerUserId)?.trim().toLowerCase()
		if (!signerEmail) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer email is required to match their e-sign signature",
			})
		}

		if (usesDocusignForLiveSigning(qs?.signingMode)) {
			const dataUrl = await this.docusign.getRecipientSignatureImageAsDataUrl({
				envelopeId: projectUuid,
				clientUserId: args.signerUserId,
				email: signerEmail,
			})
			if (!dataUrl || dataUrl.length < 32) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"DocuSign has no signature image for this party yet. Ask them to finish signing the document, then try again.",
				})
			}
			if (dataUrl.length > 600_000) {
				throw new ORPCError("BAD_REQUEST", {
					message: "DocuSign signature image is too large to store in the notarial book",
				})
			}
			this.log.log(
				`ENB: recorded DocuSign signature for ${args.signerUserId} appointment=${args.apt.id}`
			)
			return dataUrl
		}

		return this.resolveDoconchainPrincipalSignatureDataUrl(args)
	}

	/** Pull ceremony ink (drawn/uploaded raster or typed name) for this party's ENB row. */
	private async resolveQsignPrincipalSignatureDataUrl(args: {
		apt: typeof appointments.$inferSelect
		documentFileId: string
		signerUserId: string
	}): Promise<string> {
		const rows = await db
			.select({
				signatureValue: signingDocumentFields.signatureValue,
				signatureType: signingDocumentFields.signatureType,
				type: signingDocumentFields.type,
				purpose: signingDocumentFields.purpose,
				signedAt: signingDocumentFields.signedAt,
			})
			.from(signingDocumentFields)
			.where(
				and(
					eq(signingDocumentFields.appointmentId, args.apt.id),
					eq(signingDocumentFields.documentFileObjectId, args.documentFileId),
					eq(signingDocumentFields.signerUserId, args.signerUserId),
					eq(signingDocumentFields.type, "signature"),
					isNull(signingDocumentFields.purpose)
				)
			)
			.orderBy(desc(signingDocumentFields.signedAt), desc(signingDocumentFields.updatedAt))

		for (const row of rows) {
			const dataUrl = qsignSignatureImageDataUrl(row.signatureValue ?? "", row.signatureType)
			if (!dataUrl || dataUrl.length < 32) continue
			if (dataUrl.length > 600_000) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Qsign signature image is too large to store in the notarial book",
				})
			}
			this.log.log(
				`ENB: recorded qsign signature for ${args.signerUserId} appointment=${args.apt.id}`
			)
			return dataUrl
		}

		throw new ORPCError("BAD_REQUEST", {
			message:
				"Qsign has no signature mark for this party yet. They can finish the notarial book with the in-app pad, or re-sign the document.",
		})
	}

	private async resolveDoconchainPrincipalSignatureDataUrl(args: {
		apt: typeof appointments.$inferSelect
		documentFileId: string
		signerUserId: string
	}): Promise<string> {
		const qs = await this.loadMeetingDoconchainProject(
			args.apt.enpUserId,
			args.documentFileId,
			args.apt.id
		)
		const projectUuid = qs?.doconchainProjectUuid?.trim()
		if (!projectUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"DocOnChain project is missing for this document — cannot record the ENB signature",
			})
		}

		const [enp] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, args.apt.enpUserId))
			.limit(1)
		const enpEmail = enp?.email?.trim()
		if (!enpEmail) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Notary account email is required to fetch the DocOnChain signature",
			})
		}

		const emails = await this.loadUserEmails([args.signerUserId])
		const signerEmail = emails.get(args.signerUserId)?.trim().toLowerCase()
		if (!signerEmail) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Signer email is required to match their DocOnChain signature",
			})
		}

		const token = await this.dc.getAccessToken(enpEmail, { allowOrgFallback: false })
		const details = await this.dc.getProjectDetails({
			token,
			projectUuid,
			bypassCache: true,
		})
		if (!details) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Could not load the DocOnChain project to record the ENB signature",
			})
		}

		const dcSigner = details.signers.find(s => s.email.trim().toLowerCase() === signerEmail)
		if (!dcSigner) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This party was not found among DocOnChain signers for this document. They must have a DocOnChain signature before confirming the notarial book.",
			})
		}

		const signerStatus = (dcSigner.status ?? "").trim().toUpperCase().replace(/\s+/g, "_")
		const looksSigned =
			Boolean(dcSigner.signedAt) ||
			signerStatus === "SIGNED" ||
			signerStatus === "COMPLETE" ||
			signerStatus === "COMPLETED" ||
			signerStatus === "DONE"
		if (!looksSigned) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This party must finish signing the document in DocOnChain before confirming the notarial book",
			})
		}

		const signatureUrl = dcSigner.signatureUrl?.trim()
		if (!signatureUrl?.startsWith("http")) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"DocOnChain has no signature image for this party yet. Ask them to finish signing the document, then try again.",
			})
		}

		const dataUrl = await this.dc.fetchSignatureImageAsDataUrl(signatureUrl)
		if (!dataUrl || dataUrl.length < 32) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Could not download the principal’s DocOnChain signature image. Please try again.",
			})
		}
		if (dataUrl.length > 600_000) {
			throw new ORPCError("BAD_REQUEST", {
				message: "DocOnChain signature image is too large to store in the notarial book",
			})
		}

		this.log.log(
			`ENB IEN: recorded DocOnChain signature for ${args.signerUserId} appointment=${args.apt.id} source=${dcSigner.signatureSource ?? "—"}`
		)
		return dataUrl
	}

	private async areMeetingSignaturesComplete(
		appointmentId: string,
		documentFileObjectId: string,
		enpUserId?: string
	): Promise<boolean> {
		const rows = await db
			.select({ status: meetingSignatureRequests.status })
			.from(meetingSignatureRequests)
			.where(
				and(
					eq(meetingSignatureRequests.appointmentId, appointmentId),
					eq(meetingSignatureRequests.documentFileObjectId, documentFileObjectId)
				)
			)
		if (rows.length > 0) {
			return rows.every(r => r.status === "signed")
		}
		if (!enpUserId) return false
		const qs = await this.loadMeetingDoconchainProject(
			enpUserId,
			documentFileObjectId,
			appointmentId
		)
		return qs?.status === "completed"
	}

	private async loadAppointmentForMeeting(ctx: QlegalSessionContext | null, meetingId: string) {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, meetingId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Meeting not found" })
		return apt
	}

	private assertAuthenticated(
		ctx: QlegalSessionContext | null
	): asserts ctx is QlegalSessionContext {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}

	private async assertCanParticipateInMeeting(
		ctx: QlegalSessionContext,
		apt: typeof appointments.$inferSelect
	) {
		await assertMeetingParticipantAccess(ctx, apt)
	}

	private isIenQuicksignAppointment(apt: typeof appointments.$inferSelect): boolean {
		return apt.kind === "quicksign" && appointmentSupportsIenSigning(apt)
	}

	/** Hybrid meetings require in_session; IEN QuickSign also allows ended until ENB completes. */
	private enbOperationsAllowed(apt: typeof appointments.$inferSelect): boolean {
		if (apt.status === "in_session") return true
		return (
			this.isIenQuicksignAppointment(apt) &&
			apt.status === "ended" &&
			apt.enbSigningStatus !== "completed"
		)
	}

	private buildEnbSignPageUrl(appointmentId: string): string {
		const base = publicAppUrl().replace(/\/$/, "")
		return `${base}/appointments/${encodeURIComponent(appointmentId)}/enb-sign`
	}

	private formatNotarizationLabel(
		type:
			| "acknowledgment"
			| "jurat"
			| "oath_affirmation"
			| "copy_certification"
			| "signature_witnessing"
			| "inspection_request"
			| "reproduction_request"
			| null
			| undefined
	): string {
		if (!type) return "Notarization"
		return type.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())
	}

	private async loadUserEmails(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!userIds.length) return map
		const rows = await db
			.select({ id: users.id, email: users.email })
			.from(users)
			.where(inArray(users.id, userIds))
		for (const row of rows) {
			const email = row.email?.trim()
			if (email) map.set(row.id, email)
		}
		return map
	}

	private orderEnbSigners<T extends { signerRole: "principal" | "witness" }>(signers: T[]): T[] {
		return [
			...signers.filter(s => s.signerRole === "principal"),
			...signers.filter(s => s.signerRole === "witness"),
		]
	}

	/**
	 * Pending ENB rows that still need the in-app pad (pre-signed docs). Live DocOnChain
	 * rows are auto-recorded on seal and must not get pad invites — but a mixed meeting can
	 * have both, so we never skip invites for the whole appointment.
	 * Qsign rows without a ceremony mark (drawn, uploaded, or typed) still need the pad.
	 */
	private async filterPendingThatNeedEnbPad<
		T extends { signerRole: string; registryActId: string; signerUserId: string },
	>(apt: typeof appointments.$inferSelect, pending: T[]): Promise<T[]> {
		const out: T[] = []
		for (const row of pending) {
			const signerRole =
				row.signerRole === "principal" || row.signerRole === "witness" ? row.signerRole : null
			if (!signerRole) continue
			const [act] = await db
				.select({ description: registryActs.description })
				.from(registryActs)
				.where(eq(registryActs.id, row.registryActId))
				.limit(1)
			const fileId = parseFileObjectIdFromDescription(act?.description)
			const useAutoRecord = await this.shouldRecordDoconchainPrincipalSignature(
				apt,
				fileId,
				signerRole
			)
			if (!useAutoRecord) {
				out.push(row)
				continue
			}
			if (fileId && (await this.documentUsesQsignLiveSigning(apt.id, fileId))) {
				try {
					await this.resolveQsignPrincipalSignatureDataUrl({
						apt,
						documentFileId: fileId,
						signerUserId: row.signerUserId,
					})
				} catch {
					out.push(row)
				}
			}
		}
		return out
	}

	/**
	 * Email / Messages ENB acknowledgments for pad-needed pending signers who finished their
	 * document signatures. Live DocOnChain rows are skipped (auto-recorded on ENP seal);
	 * pre-signed rows in a mixed meeting still get invites.
	 */
	private async notifyEnbSignersForCurrentTurn(
		apt: typeof appointments.$inferSelect,
		opts?: { forceResend?: boolean }
	): Promise<void> {
		await this.autoApplySavedQsignPrincipalEnbSignatures(apt.id)
		const all = await this.loadAllRequests(apt.id)
		const pending = all.filter(r => r.status === "pending")
		if (!pending.length) return

		const progress = await this.countPrincipalProgress(apt.id, apt.enpUserId)
		const eligibleIds = new Set(progress.fullyDocumentSignedUserIds)
		let toNotify = await this.filterPendingThatNeedEnbPad(
			apt,
			pending.filter(r => eligibleIds.has(r.signerUserId))
		)
		if (!toNotify.length) return

		const witnessPending = toNotify.filter(r => r.signerRole === "witness")
		if (witnessPending.length > 0 && apt.enbWitnessInvitesSentAt && !opts?.forceResend) {
			const pendingWitnessRows = await db
				.select({
					createdAt: meetingEnbSignatureRequests.createdAt,
				})
				.from(meetingEnbSignatureRequests)
				.where(
					and(
						eq(meetingEnbSignatureRequests.appointmentId, apt.id),
						eq(meetingEnbSignatureRequests.signerRole, "witness"),
						eq(meetingEnbSignatureRequests.status, "pending")
					)
				)
			const hasNewWitnessRows = pendingWitnessRows.some(
				r => r.createdAt > apt.enbWitnessInvitesSentAt!
			)
			if (!hasNewWitnessRows) {
				toNotify = toNotify.filter(r => r.signerRole !== "witness")
			}
		}
		if (!toNotify.length) return

		if (toNotify.some(r => r.signerRole === "witness")) {
			const now = new Date()
			await db
				.update(appointments)
				.set({ enbWitnessInvitesSentAt: now, updatedAt: now })
				.where(eq(appointments.id, apt.id))
		}

		const bySigner = new Map<string, MeetingEnbSignatureRequest[]>()
		for (const row of toNotify) {
			const list = bySigner.get(row.signerUserId) ?? []
			list.push(row)
			bySigner.set(row.signerUserId, list)
		}

		const signerIds = [...bySigner.keys()]
		const [names, emails] = await Promise.all([
			this.loadDisplayNames([...signerIds, apt.enpUserId]),
			this.loadUserEmails(signerIds),
		])
		const enpName = names.get(apt.enpUserId) ?? "Your notary"
		const signEnbUrl = this.buildEnbSignPageUrl(apt.id)
		const notarizationTypeLabel = this.formatNotarizationLabel(apt.notarizationType)
		const requiresIenAcknowledgment = requiresNotarialAttestation({
			kind: apt.kind,
			sessionMode: apt.sessionMode,
		})
		const usesDoconchainPrincipalSignature =
			await this.appointmentUsesIenLiveDoconchainPrincipalSignature(apt)

		for (const [signerUserId, rows] of bySigner) {
			const first = rows[0]!
			const recipientName = first.signerName?.trim() || names.get(signerUserId) || "Participant"
			const documentTitle = first.documentTitle?.trim() || "Notarized document"
			const email = emails.get(signerUserId)

			if (email) {
				const invite = buildEnbSigningInviteEmail({
					recipientName,
					enpName,
					documentTitle,
					extraEntryCount: Math.max(0, rows.length - 1),
					notarizationTypeLabel,
					signEnbUrl,
					requiresIenAcknowledgment,
					usesDoconchainPrincipalSignature:
						usesDoconchainPrincipalSignature &&
						(first.signerRole === "principal" || first.signerRole === "witness"),
				})
				await this.email.sendEnbSigningInvite(email, invite)
				this.log.log(
					`ENB signing invite emailed to ${email} (${first.signerRole}) appointment=${apt.id}`
				)
			} else {
				this.log.warn(`ENB email invite skipped: no email for signer ${signerUserId}`)
			}

			// In-app Messages: ENP → principal/witness with the same acknowledgment link.
			if (apt.enpUserId === signerUserId) continue
			try {
				const dmBody =
					usesDoconchainPrincipalSignature &&
					(first.signerRole === "principal" || first.signerRole === "witness")
						? [
								`${enpName} needs you to confirm the electronic notarial book entry for "${documentTitle}".`,
								"",
								"Open this link, read the acknowledgment, check the box, then confirm. We will record the signature you already used on the document:",
								signEnbUrl,
							].join("\n")
						: [
								`${enpName} needs you to sign the electronic notarial book entry for "${documentTitle}".`,
								"",
								signEnbUrl,
							].join("\n")
				await this.messages.sendDirectTextMessage({
					senderUserId: apt.enpUserId,
					recipientUserId: signerUserId,
					content: dmBody,
				})
				this.log.log(
					`ENB signing invite DM sent to user ${signerUserId} (${first.signerRole}) appointment=${apt.id}`
				)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`ENB signing invite DM failed user=${signerUserId} appointment=${apt.id}: ${msg.slice(0, 200)}`
				)
			}
		}
	}

	private async loadDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const map = new Map<string, string>()
		if (!userIds.length) return map
		const [cRows, eRows, uRows] = await Promise.all([
			db
				.select({
					userId: clientProfiles.userId,
					firstName: clientProfiles.firstName,
					lastName: clientProfiles.lastName,
				})
				.from(clientProfiles)
				.where(inArray(clientProfiles.userId, userIds)),
			db
				.select({
					userId: enpProfiles.userId,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
			db
				.select({ id: users.id, name: users.name, email: users.email })
				.from(users)
				.where(inArray(users.id, userIds)),
		])
		for (const u of uRows) {
			const name = u.name?.trim() || u.email?.split("@")[0] || "Participant"
			map.set(u.id, name)
		}
		for (const c of cRows) {
			const name = `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim()
			if (name) map.set(c.userId, name)
		}
		for (const e of eRows) {
			const name = `${e.firstName ?? ""} ${e.lastName ?? ""}`.trim()
			if (name) map.set(e.userId, name)
		}
		return map
	}
}
