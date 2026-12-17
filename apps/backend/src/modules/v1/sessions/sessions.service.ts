import { forwardRef, Inject, Injectable, Logger, Optional } from "@nestjs/common"
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm"
import { EgressStatus } from "livekit-server-sdk"

import {
	areSignerSchedulesShared,
	canAccessRenSessionRecording,
	DEFAULT_CONSULTATION_DURATION_MINUTES,
	nonEnpSessionSignerSlots,
	REN_DEFAULT_DURATION_MINUTES,
	sessionUsesVideoMeeting,
	shouldAutoStartRenRoomRecording,
	signerUsesIenSigningPath,
	signerUsesVideoMeeting,
	type CorrectSessionGuestInviteEmailInput,
	type ExtendIenSessionDurationInput,
	type ExtendIenSessionDurationOutput,
	type ExternalPaymentDetails,
	type InviteSessionGuestInput,
	type JoinTokenPayload,
	type LobbyCheckResult,
	type NotarialSession,
	type SessionChatMessage,
	type SessionGuestIntendedRole,
	type SessionStatus,
	type SignerAppearanceMode,
} from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	clientProfiles,
	dailyLivenessValidations,
	enpProfiles,
	fileObjects,
	hypervergeTransactions,
	livekitParticipantSessions,
	livenessValidations,
	pendingGuestInviteQchatMessages,
	sessionMessages,
	sessionRoomGuestInvites,
	sessionRoomGuests,
	sessionRooms,
	users,
} from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { buildSessionGuestInviteEmail } from "@/services/email/session-guest-invite-email"
import { LiveKitEgressService } from "@/services/livekit/livekit-egress.service"
import { LiveKitTokenService } from "@/services/livekit/livekit-token.service"
import { ContentFilterService } from "@/common/content-filter/content-filter.service"
import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
import { bookingClientBelongsToMeeting } from "@/modules/v1/appointments/lib/booking-client-in-split-child"
import { meetingStartWindowOpensAt } from "@/modules/v1/appointments/lib/compute-can-start"
import {
	authorizeExtensionAction,
	confirmedExtensionAnnouncement,
	guestMeetingTimeBlockPayload,
	meetingTimeRecipientIds,
} from "@/modules/v1/appointments/lib/ren-extension-request"
import { formatIenScheduleLabel } from "@/modules/v1/appointments/lib/reschedule-ien-signer-slots"
import {
	assertAppointmentNotarizationNotFrozen,
	isAppointmentNotarizationFrozen,
	NOTARIZATION_UNAVAILABLE_MESSAGE,
} from "@/modules/v1/auth-profile/lib/assert-notarization-not-frozen"
import { isDailyLivenessModuleEnabled } from "@/modules/v1/platform-modules/lib/daily-liveness-module"
import {
	appointmentUploaderIsRequesterOnly,
	replacePartyEmailInAppointmentReviewFiles,
} from "@/modules/v1/quicksign/lib/review-file-signing-mode"
import { isGuestIdentityVerified } from "@/modules/v1/sessions/lib/guest-identity-verified"
import {
	bindGuestInviteOnJoin,
	checkGuestInviteBinding,
	evaluatePerInviteToken,
	findGuestInviteByToken,
	GUEST_INVITE_ACCOUNT_MISMATCH_CODE,
	GUEST_INVITE_ACCOUNT_MISMATCH_MESSAGE,
	GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_CODE,
	GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_MESSAGE,
	mintGuestInviteLinkToken,
	type PerInviteTokenVerdict,
} from "@/modules/v1/sessions/lib/guest-invite-binding"
import { computeGuestInviteExpiresAt } from "@/modules/v1/sessions/lib/guest-invite-expiry"
import { resolveGuestInviteIntendedRoleForUser } from "@/modules/v1/sessions/lib/guest-invite-intended-role"
import { hasMeetingInviteForUser } from "@/modules/v1/sessions/lib/has-meeting-invite-for-user"
import { isDevSessionLivenessBypass } from "@/modules/v1/sessions/lib/is-dev-session-liveness-bypass"
import { manilaCalendarDate } from "@/modules/v1/sessions/lib/manila-calendar-date"
import { findSignerSlotScheduledAt } from "@/modules/v1/sessions/lib/signer-schedule-window"

import { AppointmentsService } from "../appointments/appointments.service"
import { assertGovernmentIdAllowsNotarialActs } from "../auth-profile/lib/assert-government-id-allows-notarial-acts"
import { assertProfileKycVerified } from "../auth-profile/lib/assert-profile-kyc-verified"
import { EventsService } from "../events/events.service"
import { normalizeLogicalFileKey } from "../files/file-storage.adapter"
import { LivekitUsageService } from "../livekit-usage/livekit-usage.service"
import { MessagesService } from "../messages/messages.service"
import { secretaryCanActForEnp } from "../secretary/lib/secretary-can-act-for-enp"
import { assertSameFirmOrIndependent } from "../sub-orgs/lib/firm-scope"
import { TokensService } from "../tokens/tokens.service"
import { activeSessionConflictMessage } from "./lib/active-session-guard"
import {
	loadReviewManagedParticipants,
	REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE,
} from "./lib/is-review-managed-appointment"
import { meetingEndsAtAfterPauseResume } from "./lib/meeting-timer-pause"
import { isRecordingClaim, RECORDING_CLAIM_PREFIX } from "./lib/recording-claim"
import {
	egressEndedAt,
	egressHasEndedAt,
	priorEgressMinutesAfterClosingSegment,
} from "./lib/recording-egress-minutes"
import { relinkMeetingSignerEmail } from "./lib/relink-meeting-signer-email"
import { hasRecentAllowedLocationAudit } from "./location-verification.service"
import { SessionSignerQueueService } from "./session-signer-queue.service"

function sha256Hex(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex")
}

const IEN_SESSION_DURATION_CAP_MINUTES = 480

/** Lobby result for a per-invite link that does not admit the signed-in account. */
function perInviteVerdictToLobbyResult(
	verdict: Exclude<PerInviteTokenVerdict, { kind: "match" }>
): LobbyCheckResult {
	switch (verdict.kind) {
		case "expired":
			return { kind: "guest_invite_expired" }
		case "invalid":
			return { kind: "guest_invite_invalid" }
		case "mismatch":
			return {
				kind: "guest_invite_wrong_account",
				...(verdict.invitedEmailMasked ? { invitedEmailMasked: verdict.invitedEmailMasked } : {}),
				inviteeHasAccount: verdict.inviteeHasAccount,
			}
		case "bound_to_other_account":
			return {
				kind: "guest_invite_bound_to_other_account",
				...(verdict.invitedEmailMasked ? { invitedEmailMasked: verdict.invitedEmailMasked } : {}),
			}
	}
}

function signerSchedulesShareOneTime(
	slots: (typeof appointments.$inferSelect)["sessionSignerSlots"]
): boolean {
	return areSignerSchedulesShared(nonEnpSessionSignerSlots(slots ?? []))
}

const MESSAGE_BLOCKED_ERROR_CODE = "MESSAGE_BLOCKED"

function mapSessionStatus(
	row: typeof sessionRooms.$inferSelect,
	appointmentStatus: string
): SessionStatus {
	if (row.endedAt) return "completed"
	if (appointmentStatus === "in_session") return "active"
	return "scheduled"
}

/** A claim older than this is treated as abandoned (the process died between claim and start). */
const RECORDING_CLAIM_STALE_MS = 2 * 60 * 1000

/**
 * A LiveKit egress that finished but whose file never turned up is retried on every rejoin for
 * this long (the upload may just be slow). After that the segment is given up on, so it cannot
 * block recording for the rest of the meeting.
 */
const RECORDING_FINALIZE_GIVE_UP_MS = 30 * 60 * 1000

function isStaleRecordingClaim(claimedAt: Date | null): boolean {
	return !claimedAt || Date.now() - claimedAt.getTime() > RECORDING_CLAIM_STALE_MS
}

type StartServerRecordingResult = {
	recordingActive: boolean
	reason:
		| "started"
		| "already_active"
		| "not_configured"
		| "ended"
		| "finalized"
		| "failed"
		| "finalizing"
		| "skipped"
	message: string | null
	recordingStartedAt: string | null
} & {
	/**
	 * The room's current meeting run (`session_rooms.recording_session_seq`), so the panel
	 * can tell "same meeting, new part" from "new meeting after a reschedule". Null when the
	 * room could not be read.
	 */
	sessionRun: number | null
}

/** Start-recording calls allowed per user per room per window. */
const START_RECORDING_RATE_LIMIT = 30
const START_RECORDING_RATE_WINDOW_MS = 60_000

@Injectable()
export class SessionsService {
	private readonly log = new Logger(SessionsService.name)

	constructor(
		private readonly livekit: LiveKitTokenService,
		private readonly egress: LiveKitEgressService,
		private readonly events: EventsService,
		private readonly contentFilter: ContentFilterService,
		private readonly livekitUsage: LivekitUsageService,
		private readonly tokens: TokensService,
		private readonly signerQueue: SessionSignerQueueService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		@Inject(forwardRef(() => AppointmentsService))
		private readonly appointments: AppointmentsService,
		@Inject(forwardRef(() => MessagesService))
		private readonly messages: MessagesService,
		// Optional so callers that build the service by hand keep working (no limit then).
		@Optional() private readonly rateLimit?: SlidingWindowRateLimitService
	) {}

	/**
	 * Starts already running per room, so concurrent callers (every participant, guests included,
	 * calls startRecording on connect and polls it while a part is finalizing) share one run
	 * instead of each polling LiveKit for several seconds.
	 */
	private readonly recordingStartsInFlight = new Map<string, Promise<StartServerRecordingResult>>()

	async ensureRoomForAppointment(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select({
				id: appointments.id,
				status: appointments.status,
				sessionMode: appointments.sessionMode,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				appointmentPurpose: appointments.appointmentPurpose,
				kind: appointments.kind,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || apt.status !== "in_session") return
		if (!sessionUsesVideoMeeting(apt.sessionMode)) return

		const [existing] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (existing) {
			const now = new Date()
			/**
			 * Mid-session REN reschedule ends the room and banks leftover minutes onto
			 * appointments.durationMinutes. Reopen that row so Start meeting is not stuck on
			 * session_ended, and clear the timer so mintJoinPayload recomputes from duration.
			 */
			if (existing.endedAt) {
				/**
				 * A reschedule is a brand-new meeting, so it must start with fresh recording state and
				 * record into its own run. A leftover egress that was never finalized is finalized into
				 * the old run first (the room still carries the old run number). Then ONE transaction
				 * with the room row locked banks its minutes and bumps the run. Two requests reopening
				 * at once therefore bump the run once: the second one waits for the lock, sees the room
				 * already open and does nothing.
				 */
				const reopenCap = existing.endedAt
				// The LiveKit stop/wait can take several seconds, so it runs BEFORE the row lock is taken
				// (and outside any transaction, so its swallowed errors cannot abort the reopen). It is
				// safe to run from two racing requests: the link insert is idempotent and its final
				// write is guarded by the egress id. The lock below then re-checks everything.
				let segmentEndedAt: Date | null = null
				// Which egress segmentEndedAt belongs to; the locked row must still hold that egress.
				let finalizedEgressId: string | null = null
				if (
					existing.recordingEgressId &&
					!existing.recordingStoppedAt &&
					!isRecordingClaim(existing.recordingEgressId)
				) {
					try {
						const finalized = await this.finalizeActiveEgressRecording(existing, apt, {
							endedAtCap: reopenCap,
						})
						segmentEndedAt = finalized.endedAt
						finalizedEgressId = existing.recordingEgressId
						if (!finalized.finalized) {
							this.log.error(
								`Reopening room ${existing.id}: previous run's egress ${existing.recordingEgressId} could not be finalized; its file stays in storage but is not linked`
							)
						}
					} catch (e) {
						const msg = e instanceof Error ? e.message : String(e)
						this.log.error(
							`Reopening room ${existing.id}: finalizing egress ${existing.recordingEgressId} failed: ${msg}`
						)
					}
				}

				await db.transaction(async tx => {
					const [locked] = await tx
						.select()
						.from(sessionRooms)
						.where(eq(sessionRooms.id, existing.id))
						.for("update")
						.limit(1)
					// Someone else already reopened it: nothing to do, and no second bump.
					if (!locked?.endedAt) return

					// Whatever happened above, an old segment that is still open is over: give it a real
					// end so its minutes are banked. Bounded by when the room ended, never "until now"
					// (a reopen can come days later).
					if (
						locked.recordingEgressId &&
						!locked.recordingStoppedAt &&
						!isRecordingClaim(locked.recordingEgressId)
					) {
						// The end time found above is only valid for the egress it was read from.
						const knownEnd = locked.recordingEgressId === finalizedEgressId ? segmentEndedAt : null
						await tx
							.update(sessionRooms)
							.set({ recordingStoppedAt: knownEnd ?? locked.endedAt ?? now })
							.where(
								and(
									eq(sessionRooms.id, locked.id),
									isNull(sessionRooms.recordingStoppedAt),
									isNotNull(sessionRooms.recordingStartedAt),
									eq(sessionRooms.recordingEgressId, locked.recordingEgressId)
								)
							)
					}
					await tx
						.update(sessionRooms)
						.set({
							endedAt: null,
							startedAt: now,
							// Each reopen is a new run: its recordings are grouped apart from earlier runs.
							recordingSessionSeq: sql`${sessionRooms.recordingSessionSeq} + 1`,
							recordingEgressSessionSeq: null,
							// Bank the ended segment's egress minutes before its columns are cleared.
							recordingPriorEgressMinutes: priorEgressMinutesAfterClosingSegment(),
							// Keep historical recordings in appointment_documents. These columns
							// describe only the active recording lifecycle of this room.
							recordingEgressId: null,
							recordingStartedAt: null,
							recordingFileObjectId: null,
							recordingStoppedAt: null,
							meetingEndsAt: null,
							timeBlocksCharged: 0,
							extensionRequestedAt: null,
							meetingPausedAt: null,
							meetingPausedByUserId: null,
							updatedAt: now,
						})
						// Only an ended room is reopened (and bumped), however many requests race here.
						.where(and(eq(sessionRooms.id, locked.id), isNotNull(sessionRooms.endedAt)))
						.returning({ id: sessionRooms.id })
				})
				return
			}
			/**
			 * Room may have been created early so the ENP could email guest invites from
			 * the appointment details page. Reset the billing clock when the session actually opens.
			 */
			if (!existing.meetingEndsAt && (existing.timeBlocksCharged ?? 0) === 0) {
				await db
					.update(sessionRooms)
					.set({ startedAt: now, updatedAt: now })
					.where(eq(sessionRooms.id, existing.id))
			}
			return
		}

		const livekitRoomName = `qlegal-apt-${appointmentId}`
		const now = new Date()
		await db.insert(sessionRooms).values({
			appointmentId,
			livekitRoomName,
			startedAt: now,
			createdAt: now,
			updatedAt: now,
		})
	}

	/**
	 * Create a session room while the appointment is still confirmed so the ENP can
	 * email guest invite links from the details page before starting the meeting.
	 */
	async ensureRoomForGuestInvite(appointmentId: string): Promise<void> {
		const [apt] = await db
			.select({
				id: appointments.id,
				status: appointments.status,
				sessionMode: appointments.sessionMode,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return
		if (apt.status !== "confirmed" && apt.status !== "in_session") return
		if (!sessionUsesVideoMeeting(apt.sessionMode)) return

		const [existing] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (existing) return

		const livekitRoomName = `qlegal-apt-${appointmentId}`
		const now = new Date()
		await db.insert(sessionRooms).values({
			appointmentId,
			livekitRoomName,
			startedAt: now,
			createdAt: now,
			updatedAt: now,
		})
	}

	async endRoomForAppointment(
		appointmentId: string,
		opts?: { reason?: "completed" | "rescheduled" }
	): Promise<void> {
		const reason = opts?.reason ?? "completed"
		const now = new Date()
		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(and(eq(sessionRooms.appointmentId, appointmentId), isNull(sessionRooms.endedAt)))
			.limit(1)
		if (!room) return

		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				kind: appointments.kind,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)

		let recordingFileObjectId = room.recordingFileObjectId
		const hadActiveEgress = Boolean(
			room.recordingEgressId &&
			!room.recordingStoppedAt &&
			!isRecordingClaim(room.recordingEgressId)
		)

		let segmentEndedAt: Date | null = null
		if (apt && hadActiveEgress) {
			const finalized = await this.finalizeActiveEgressRecording(room, apt)
			recordingFileObjectId = finalized.fileObjectId
			segmentEndedAt = finalized.endedAt
			if (!finalized.finalized) {
				this.log.warn(`Recording finalization remains retryable for room ${room.id}`)
			}
		}

		await db
			.update(sessionRooms)
			.set({
				endedAt: now,
				recordingFileObjectId,
				recordingStoppedAt:
					apt && hadActiveEgress && recordingFileObjectId
						? (segmentEndedAt ?? now)
						: room.recordingStoppedAt,
				updatedAt: now,
			})
			.where(eq(sessionRooms.id, room.id))

		/** Tell every WS client still in the session room (incl. invited guests) to leave. */
		this.events.emitToSession(room.id, "session:ended", {
			sessionRoomId: room.id,
			appointmentId,
			status: "ended" as const,
			reason,
		})

		if (hadActiveEgress) {
			this.events.emitToSession(room.id, "session:recording-notice", {
				sessionRoomId: room.id,
				status: "stopped",
				startedAt: room.recordingStartedAt?.toISOString(),
				senderRole: "enp",
				senderDisplayName: "Electronic Notary Public",
			})
		}

		try {
			await this.livekitUsage.finalizeRoomUsage(room.id, now, {
				// A segment that could not be finalized is still open: it ended when LiveKit ended
				// the egress (when known), else when the room ended.
				openSegmentEndedAt: segmentEndedAt,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`LiveKit usage finalize failed for room ${room.id}: ${msg}`)
		}

		/**
		 * Close the LiveKit room so principals/witnesses still connected are force-disconnected.
		 * Without this, invited guests remain in the call after the ENP ends the session.
		 */
		try {
			await this.livekit.deleteRoom(room.livekitRoomName)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`LiveKit deleteRoom failed for ${room.livekitRoomName}: ${msg}`)
		}
	}

	async lobbyCheck(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string; guestInviteToken?: string }
	): Promise<LobbyCheckResult> {
		if (!ctx?.userId) return { kind: "unauthenticated" }

		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!apt) return { kind: "not_found" }

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, input.appointmentId))
			.limit(1)

		if (apt.status !== "in_session") {
			if (apt.status === "confirmed" && sessionUsesVideoMeeting(apt.sessionMode)) {
				const isMeetingOwner = ctx.userId === apt.enpUserId || ctx.userId === apt.clientUserId
				let scheduledAt = apt.scheduledAt
				if (room && !isMeetingOwner) {
					scheduledAt = await this.resolveGuestSlotScheduledAt(apt, room.id, {
						userId: ctx.userId,
						emailNorm: await this.loadUserEmailNorm(ctx.userId),
					})
				}
				return {
					kind: "wrong_status",
					status: apt.status,
					scheduledAt: scheduledAt.toISOString(),
					opensAt: meetingStartWindowOpensAt(
						scheduledAt,
						env.APPOINTMENT_SESSION_LEAD_MINUTES
					).toISOString(),
				}
			}
			return { kind: "wrong_status", status: apt.status }
		}
		if (!sessionUsesVideoMeeting(apt.sessionMode)) {
			return { kind: "wrong_status", status: apt.status }
		}

		/** Recover if status flipped to in_session but room insert failed/was skipped. */
		let sessionRoom = room
		if (!sessionRoom) {
			await this.ensureRoomForAppointment(input.appointmentId)
			const [created] = await db
				.select()
				.from(sessionRooms)
				.where(eq(sessionRooms.appointmentId, input.appointmentId))
				.limit(1)
			sessionRoom = created
		}
		if (!sessionRoom) {
			return { kind: "wrong_status", status: apt.status }
		}
		if (sessionRoom.endedAt) {
			return { kind: "session_ended" }
		}

		const isEnp = ctx.userId === apt.enpUserId
		const isClient = ctx.userId === apt.clientUserId && (await bookingClientBelongsToMeeting(apt))
		const isLegacyCommissionHearingAppointment = apt.kind === "commission_hearing"

		if (isClient && !isEnp && !signerUsesVideoMeeting(apt.sessionMode, apt.clientAppearanceMode)) {
			return { kind: "forbidden" }
		}

		const lobbyMeta = await this.loadLobbyAppointmentMeta(apt)

		// T-007 freeze: a notarization meeting admits no one (ENP, client or guest) once the
		// assigned ENP's certificate is no longer approved. Every join token is minted through
		// here. Checked only after the caller is known to belong to the meeting, so a stranger
		// still just gets `forbidden`. People already connected are not kicked; consultations
		// are never frozen.
		const notarizationUnavailable = {
			kind: "notarization_unavailable" as const,
			detail: NOTARIZATION_UNAVAILABLE_MESSAGE,
		}

		if (isEnp || isClient) {
			if (await isAppointmentNotarizationFrozen(apt)) return notarizationUnavailable
			const role = isEnp ? "enp" : "client"
			// Legacy-only compatibility: pre-dedicated ENA hearings used appointment rows with
			// the ENA in the client slot. New hearings use commission_hearing_rooms instead.
			if (!isLegacyCommissionHearingAppointment) {
				await assertSameFirmOrIndependent(apt.clientUserId, apt.enpUserId, {
					jobWorkspaceSubOrgId: apt.workspaceSubOrgId,
					jobPairingBasis: apt.pairingBasis,
					jobEnpFirmSubOrgId: apt.enpFirmSubOrgId,
				})
			}
			if (!(isLegacyCommissionHearingAppointment && isClient)) {
				const profileKyc = await assertProfileKycVerified(ctx.userId, role)
				if (!profileKyc.ok) return { kind: "identity_required", detail: profileKyc.detail }
			}
			if (!isLegacyCommissionHearingAppointment) {
				const govId = await assertGovernmentIdAllowsNotarialActs(ctx.userId)
				if (!govId.ok) return { kind: "identity_required", detail: govId.detail }
			}
			if ((apt.appointmentPurpose ?? "notarization") !== "consultation") {
				const liveness = await this.assertAppointmentLivenessOk(ctx.userId, input.appointmentId, {
					mode: "daily",
				})
				if (!liveness.ok) return { kind: "identity_required", detail: liveness.detail }
			}
			// "I'm not a signer": the uploader may still observe, but no principal slot gates them.
			if (isClient && !isEnp && !(await appointmentUploaderIsRequesterOnly(apt.id))) {
				const slotGate = this.signerSlotNotOpen(
					apt,
					findSignerSlotScheduledAt({
						slots: apt.sessionSignerSlots,
						role: "principal",
						occurrenceIndex: 0,
					})
				)
				if (slotGate) return slotGate
			}
			const displayName = await this.loadDisplayName(ctx.userId)
			return {
				kind: "ok",
				sessionRoomId: sessionRoom.id,
				livekitRoomName: sessionRoom.livekitRoomName,
				participantRole: role,
				displayName,
				// A party who opens a guest invite link enters as themselves; the UI points
				// them to their own lobby instead of the guest pipeline.
				...(input.guestInviteToken?.trim() ? { openedGuestInviteLink: true } : {}),
				...lobbyMeta,
			}
		}

		const inviteToken = input.guestInviteToken?.trim()
		/** Set when the link carries this invite's own token (bound to one email). */
		const perInvite = inviteToken ? await findGuestInviteByToken(sessionRoom.id, inviteToken) : null
		if (perInvite) {
			const verdict = await evaluatePerInviteToken(perInvite, {
				userId: ctx.userId,
				sessionMode: apt.sessionMode,
			})
			if (verdict.kind !== "match") return perInviteVerdictToLobbyResult(verdict)
		} else if (inviteToken) {
			const guestOk = await this.verifyGuestInvite(sessionRoom, inviteToken)
			if (guestOk === "ok" && apt.sessionMode === "hybrid") {
				// The room token is shared, so a valid token alone must not admit a guest the ENP
				// has since moved to in-person (IEN) signing.
				if (await this.hasHybridInPersonInviteForUser(sessionRoom.id, ctx.userId)) {
					return { kind: "guest_invite_invalid" }
				}
			}
			if (guestOk === "ok") {
				/**
				 * The room token is shared by every invite on the room, so it only proves the
				 * visitor holds a link for this meeting. The signed-in account must also be one
				 * of the room's invitees (by account id or email); otherwise a different signed-in
				 * user could enter as themselves with someone else's link.
				 */
				const binding = await checkGuestInviteBinding({
					sessionRoomId: sessionRoom.id,
					userId: ctx.userId,
					sessionMode: apt.sessionMode,
				})
				if (binding.kind === "mismatch") {
					return {
						kind: "guest_invite_wrong_account",
						...(binding.invitedEmailMasked
							? { invitedEmailMasked: binding.invitedEmailMasked }
							: {}),
						inviteeHasAccount: binding.inviteeHasAccount,
					}
				}
			}
			if (guestOk !== "ok") {
				/**
				 * The room keeps one link token, so each new invite replaces it. Guests invited
				 * by email still get in with an older link once signed in with that email.
				 */
				const invited = await this.hasMeetingInviteForUser(sessionRoom.id, ctx.userId, apt)
				if (!invited) {
					return guestOk === "expired"
						? { kind: "guest_invite_expired" }
						: { kind: "guest_invite_invalid" }
				}
			}
		} else {
			// Logged-in invitees opening from Transactions have no email token.
			const invited = await this.hasMeetingInviteForUser(sessionRoom.id, ctx.userId, apt)
			if (!invited) return { kind: "forbidden" }
		}
		if (await isAppointmentNotarizationFrozen(apt)) return notarizationUnavailable

		const guestKycComplete = await isGuestIdentityVerified(ctx.userId)
		if (!(env.NODE_ENV === "development" && env.SESSION_DEV_RELAX_IDENTITY === "true")) {
			if (!guestKycComplete) {
				return {
					kind: "identity_required",
					detail: "Complete government ID verification on this screen before entering the meeting.",
				}
			}
		}

		if (!signerSchedulesShareOneTime(apt.sessionSignerSlots)) {
			const slotGate = this.signerSlotNotOpen(
				apt,
				await this.resolveGuestSlotScheduledAt(apt, sessionRoom.id, {
					userId: ctx.userId,
					emailNorm: await this.loadUserEmailNorm(ctx.userId),
				})
			)
			if (slotGate) return slotGate
		}

		// Guest/witness session (appointment-scoped) HyperVerge liveness is no longer required
		// for lobby join. KYC, location, media, and REN attestation remain gated elsewhere.
		const displayName = await this.loadDisplayName(ctx.userId)
		const perInviteRole =
			perInvite?.intendedRole === "principal" || perInvite?.intendedRole === "witness"
				? perInvite.intendedRole
				: undefined
		/**
		 * Prefer this guest's invite row over the room-level default. Multi-party rooms
		 * mix principals and witnesses; the room default alone would mis-label invitees
		 * who open from Transactions without a per-invite token.
		 */
		const inviteRowRole =
			perInviteRole ??
			(await resolveGuestInviteIntendedRoleForUser(sessionRoom.id, ctx.userId, {
				roomFallback: sessionRoom.guestInviteIntendedRole,
			}))
		const guestIntendedRole = inviteRowRole ?? sessionRoom.guestInviteIntendedRole ?? undefined

		return {
			kind: "ok",
			sessionRoomId: sessionRoom.id,
			livekitRoomName: sessionRoom.livekitRoomName,
			participantRole: "guest_signer",
			displayName,
			guestIntendedRole,
			guestKycComplete,
			guestLivenessComplete: true,
			...lobbyMeta,
		}
	}

	async issueJoinToken(
		ctx: QlegalSessionContext | null,
		appointmentId: string
	): Promise<JoinTokenPayload> {
		try {
			const lobby = await this.lobbyCheck(ctx, { appointmentId })
			if (lobby.kind === "signer_slot_not_open") {
				throw new ORPCError("BAD_REQUEST", {
					message: `It is not your signing time yet. You can join from ${formatIenScheduleLabel(lobby.opensAt)} (scheduled ${formatIenScheduleLabel(lobby.scheduledAt)}).`,
				})
			}
			if (lobby.kind !== "ok") {
				const detail = "detail" in lobby ? lobby.detail : undefined
				throw new ORPCError("FORBIDDEN", {
					message: `Lobby check failed: ${lobby.kind}${detail ? ` - ${detail}` : ""}`,
				})
			}
			if (lobby.participantRole === "guest_signer") {
				throw new ORPCError("FORBIDDEN", {
					message: "Use the guest join-token endpoint for guest signers",
				})
			}
			await this.assertRecentAllowedLocation(ctx!.userId, appointmentId)
			return await this.mintJoinPayload(ctx!.userId, lobby)
		} catch (error) {
			if (error instanceof ORPCError) throw error
			const message = error instanceof Error ? error.message : String(error)
			this.log.error(`issueJoinToken failed for appointment ${appointmentId}: ${message}`, error)
			// Prefer BAD_REQUEST so the OpenAPI client keeps the real message (undefined
			// INTERNAL_SERVER_ERROR responses are often shown as a generic "Internal server error").
			throw new ORPCError("BAD_REQUEST", {
				message: message || "Failed to issue join token",
			})
		}
	}

	async issueGuestJoinToken(
		ctx: QlegalSessionContext | null,
		input: { appointmentId: string; guestInviteToken?: string }
	): Promise<JoinTokenPayload> {
		const lobby = await this.lobbyCheck(ctx, {
			appointmentId: input.appointmentId,
			guestInviteToken: input.guestInviteToken,
		})
		if (lobby.kind === "guest_invite_wrong_account") {
			throw new ORPCError("FORBIDDEN", {
				message: GUEST_INVITE_ACCOUNT_MISMATCH_MESSAGE,
				data: { code: GUEST_INVITE_ACCOUNT_MISMATCH_CODE },
			})
		}
		if (lobby.kind === "guest_invite_bound_to_other_account") {
			throw new ORPCError("FORBIDDEN", {
				message: GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_MESSAGE,
				data: { code: GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_CODE },
			})
		}
		if (lobby.kind !== "ok") {
			const detail = "detail" in lobby ? lobby.detail : undefined
			throw new ORPCError("FORBIDDEN", {
				message: `Guest lobby check failed: ${lobby.kind}${detail ? ` - ${detail}` : ""}`,
			})
		}
		if (lobby.participantRole !== "guest_signer") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Guest invite links are only for outside witnesses. You are already a party on this appointment — open the session lobby to join instead of this invite link.",
			})
		}

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, input.appointmentId))
			.limit(1)
		if (!room) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })

		const [apt] = await db
			.select({ sessionMode: appointments.sessionMode })
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		// Never seat an account that is not an invitee of this room, whatever the lobby said.
		const binding = await checkGuestInviteBinding({
			sessionRoomId: room.id,
			userId: ctx!.userId,
			sessionMode: apt.sessionMode,
		})
		if (binding.kind !== "match") {
			throw new ORPCError("FORBIDDEN", {
				message: GUEST_INVITE_ACCOUNT_MISMATCH_MESSAGE,
				data: { code: GUEST_INVITE_ACCOUNT_MISMATCH_CODE },
			})
		}

		await this.assertRecentAllowedLocation(ctx!.userId, input.appointmentId)

		// Bind the invite to this account (first join wins; never takes over another's seat).
		const perInvite = await findGuestInviteByToken(room.id, input.guestInviteToken)
		const bound = await bindGuestInviteOnJoin({
			sessionRoomId: room.id,
			userId: ctx!.userId,
			...(perInvite ? { inviteId: perInvite.id } : {}),
		})
		if (!bound) {
			throw new ORPCError("FORBIDDEN", {
				message: GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_MESSAGE,
				data: { code: GUEST_INVITE_BOUND_TO_OTHER_ACCOUNT_CODE },
			})
		}

		await db
			.insert(sessionRoomGuests)
			.values({ sessionRoomId: room.id, userId: ctx!.userId, createdAt: new Date() })
			.onConflictDoNothing()

		return this.mintJoinPayload(ctx!.userId, lobby)
	}

	async startServerRecording(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<StartServerRecordingResult> {
		const apt = await this.assertSessionChatAccess(ctx, sessionRoomId)
		// T-007: recording a notarial session is notarial work; consultations stay exempt.
		await assertAppointmentNotarizationNotFrozen(apt)
		// A caller (guests included) may hit this repeatedly and each call can poll LiveKit for
		// up to ~8s. The client's own finalizing retry is 5 tries 3s apart, so this limit is far
		// above normal use and only stops abuse. It is keyed on the caller's own identity (the
		// access check above already rejected anyone without one), so one participant can never
		// use up another's allowance.
		const participantId = ctx?.userId
		if (!participantId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.rateLimit?.check(`start-recording:${sessionRoomId}:${participantId}`, {
			limit: START_RECORDING_RATE_LIMIT,
			windowMs: START_RECORDING_RATE_WINDOW_MS,
			message: "Too many recording start requests. Please wait a moment and try again.",
		})
		const running = this.recordingStartsInFlight.get(sessionRoomId)
		if (running) return running
		const started = this.startServerRecordingNow(sessionRoomId).finally(() => {
			this.recordingStartsInFlight.delete(sessionRoomId)
		})
		this.recordingStartsInFlight.set(sessionRoomId, started)
		return started
	}

	private async startServerRecordingNow(
		sessionRoomId: string
	): Promise<StartServerRecordingResult> {
		const run: { current: number | null } = { current: null }
		const result = await this.ensureServerRecording(sessionRoomId, run)
		return { ...result, sessionRun: run.current }
	}

	private async ensureServerRecording(
		sessionRoomId: string,
		run: { current: number | null } = { current: null }
	): Promise<{
		recordingActive: boolean
		reason:
			| "started"
			| "already_active"
			| "not_configured"
			| "ended"
			| "finalized"
			| "failed"
			| "finalizing"
			| "skipped"
		message: string | null
		recordingStartedAt: string | null
	}> {
		if (!this.egress.isConfigured()) {
			return {
				recordingActive: false,
				reason: "not_configured",
				message: "Server recording is not configured for this environment.",
				recordingStartedAt: null,
			}
		}

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)
		run.current = room?.recordingSessionSeq ?? null
		if (!room || room.endedAt) {
			return {
				recordingActive: false,
				reason: "ended",
				message: "This meeting has ended.",
				recordingStartedAt: room?.recordingStartedAt?.toISOString() ?? null,
			}
		}

		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				appointmentPurpose: appointments.appointmentPurpose,
				sessionMode: appointments.sessionMode,
				kind: appointments.kind,
				clientRecordingRequested: appointments.clientRecordingRequested,
				enpRecordingRequested: appointments.enpRecordingRequested,
			})
			.from(appointments)
			.where(eq(appointments.id, room.appointmentId))
			.limit(1)
		if ((apt?.appointmentPurpose ?? "notarization") === "consultation") {
			return {
				recordingActive: false,
				reason: "skipped",
				message: "Server recording is not used for consultation sessions.",
				recordingStartedAt: null,
			}
		}
		if (
			apt &&
			!shouldAutoStartRenRoomRecording({
				sessionMode: apt.sessionMode,
				appointmentPurpose: apt.appointmentPurpose,
				kind: apt.kind,
				clientRecordingRequested: apt.clientRecordingRequested,
				enpRecordingRequested: apt.enpRecordingRequested,
			})
		) {
			return {
				recordingActive: false,
				reason: "skipped",
				message: "Session recording was not requested for this meeting.",
				recordingStartedAt: null,
			}
		}
		const aptSnapshot = apt
			? {
					id: apt.id,
					enpUserId: apt.enpUserId,
					clientUserId: apt.clientUserId,
					sessionMode: apt.sessionMode,
					appointmentPurpose: apt.appointmentPurpose,
					kind: apt.kind,
					clientRecordingRequested: apt.clientRecordingRequested,
					enpRecordingRequested: apt.enpRecordingRequested,
				}
			: null
		const alreadyActive = {
			recordingActive: true,
			reason: "already_active" as const,
			message: null,
			recordingStartedAt: room.recordingStartedAt?.toISOString() ?? null,
		}

		// A room can hold several recording segments: LiveKit ends the egress when the room
		// empties, and a later rejoin starts the next one. The slot is free when no egress id
		// is stored. A segment that was finalized without the room ending (stoppedAt set) or
		// whose egress is gone is reconciled first and its slot released.
		const storedEgressId = room.recordingEgressId
		if (storedEgressId && isRecordingClaim(storedEgressId)) {
			// Another request claimed the slot and is starting LiveKit egress right now.
			// Only a claim old enough to be abandoned (process died mid-start) is taken over.
			if (!isStaleRecordingClaim(room.recordingStartedAt)) return alreadyActive
			await this.releaseRecordingSlot(room.id, storedEgressId)
		} else if (storedEgressId) {
			if (room.recordingStoppedAt) {
				// Finalized earlier (empty-room end); the file is already linked. Free the slot.
				await this.releaseRecordingSlot(room.id, storedEgressId)
			} else {
				try {
					const egress = await this.egress.getRoomRecording(storedEgressId)
					// `null` means LiveKit has no such egress: nothing is recording, so it is not
					// "active" and there is nothing to stop or link. Start a new segment.
					let endedAt: Date | null = null
					if (egress) {
						if (
							egress.status === EgressStatus.EGRESS_STARTING ||
							egress.status === EgressStatus.EGRESS_ACTIVE
						) {
							return alreadyActive
						}
						if (egress.status === EgressStatus.EGRESS_ENDING) {
							// Still shutting down: not recording, and not finished either. Tell the caller to
							// try again shortly instead of claiming a recording is active.
							return {
								recordingActive: false,
								reason: "finalizing",
								message:
									"The previous session recording is still finishing. Please try again shortly.",
								recordingStartedAt: room.recordingStartedAt?.toISOString() ?? null,
							}
						}
						const finalized = aptSnapshot
							? await this.finalizeActiveEgressRecording(room, aptSnapshot)
							: { fileObjectId: null, finalized: false, endedAt: null }
						endedAt =
							finalized.endedAt ??
							(egressHasEndedAt(egress) ? egressEndedAt(egress, room.recordingStartedAt) : null)
						if (
							!finalized.finalized &&
							![EgressStatus.EGRESS_FAILED, EgressStatus.EGRESS_ABORTED].includes(egress.status)
						) {
							// COMPLETE (or limit reached) but no usable file yet. Retry while the upload may
							// still be arriving; give up once it has been too long, so one lost file cannot
							// block recording for the rest of the meeting.
							// Without a known end time there is nothing to measure the age from: keep retrying.
							const sinceEnd = endedAt ? Date.now() - endedAt.getTime() : 0
							if (sinceEnd <= RECORDING_FINALIZE_GIVE_UP_MS) {
								return {
									recordingActive: false,
									reason: "failed",
									message: "The previous session recording is still being finalized.",
									recordingStartedAt: room.recordingStartedAt?.toISOString() ?? null,
								}
							}
							this.log.error(
								`Giving up on egress ${storedEgressId} for room ${room.id}: it ended ${Math.round(sinceEnd / 60000)} min ago and no recording file was produced. Releasing the slot; nothing is linked for that segment.`
							)
						}
					}
					await this.releaseRecordingSlot(room.id, storedEgressId, endedAt)
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e)
					this.log.warn(`Could not reconcile LiveKit egress ${storedEgressId}: ${msg}`)
					return alreadyActive
				}
			}
		}

		// Claim the slot in the database BEFORE starting LiveKit egress, so two overlapping
		// rejoins cannot both start one. Exactly one conditional UPDATE can win.
		const claimId = `${RECORDING_CLAIM_PREFIX}${randomUUID()}`
		const claimedAt = new Date()
		const claimed = await db
			.update(sessionRooms)
			.set({
				recordingEgressId: claimId,
				recordingStartedAt: claimedAt,
				recordingStoppedAt: null,
				recordingFileObjectId: null,
				// Stamp the meeting run when the segment is claimed, in the same atomic write. A
				// late finalize must link to the run the segment started in, even if a reschedule
				// has since moved the room on to the next run.
				recordingEgressSessionSeq: sql`${sessionRooms.recordingSessionSeq}`,
				updatedAt: claimedAt,
			})
			.where(
				and(
					eq(sessionRooms.id, sessionRoomId),
					isNull(sessionRooms.endedAt),
					isNull(sessionRooms.recordingEgressId)
				)
			)
			.returning({ id: sessionRooms.id })
		if (claimed.length !== 1) return alreadyActive

		let startedEgressId: string | null = null
		try {
			const started = await this.egress.startRoomRecording(room.livekitRoomName)
			startedEgressId = started.egressId
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Could not start LiveKit egress for session ${sessionRoomId}: ${msg}`)
			await this.releaseRecordingSlot(sessionRoomId, claimId).catch(() => undefined)
			return {
				recordingActive: false,
				reason: "failed",
				message: msg,
				recordingStartedAt: null,
			}
		}

		try {
			const now = new Date()
			const written = await db
				.update(sessionRooms)
				.set({
					recordingEgressId: startedEgressId,
					recordingStartedAt: now,
					recordingStoppedAt: null,
					updatedAt: now,
				})
				.where(
					and(
						eq(sessionRooms.id, sessionRoomId),
						isNull(sessionRooms.endedAt),
						eq(sessionRooms.recordingEgressId, claimId)
					)
				)
				.returning({ id: sessionRooms.id })
			if (written.length !== 1) {
				// The claim is gone (room ended or claim taken over): this egress is an orphan.
				await this.stopOrphanEgress(startedEgressId, sessionRoomId)
				return {
					recordingActive: false,
					reason: "failed",
					message: "The session recording could not be saved. Please try again.",
					recordingStartedAt: null,
				}
			}
			return {
				recordingActive: true,
				reason: "started",
				message: null,
				recordingStartedAt: now.toISOString(),
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Could not record LiveKit egress for session ${sessionRoomId}: ${msg}`)
			await this.stopOrphanEgress(startedEgressId, sessionRoomId)
			await this.releaseRecordingSlot(sessionRoomId, claimId).catch(() => undefined)
			return {
				recordingActive: false,
				reason: "failed",
				message: msg,
				recordingStartedAt: null,
			}
		}
	}

	/**
	 * Free the recording slot held by `expectedEgressId` (a stored egress id or a claim).
	 * Conditional on that value, so it never clears a slot another request has since taken.
	 * The recordings themselves live in appointment_documents and are not touched.
	 */
	private async releaseRecordingSlot(
		sessionRoomId: string,
		expectedEgressId: string,
		/**
		 * When the egress being released really ended, if it was never finalized (so no stop
		 * time is stored). It is stamped first so the segment's minutes are banked up to the real
		 * end, not to now. Omit it for a claim placeholder or an egress LiveKit no longer knows.
		 */
		endedAt?: Date | null
	) {
		const now = new Date()
		if (endedAt && !isRecordingClaim(expectedEgressId)) {
			await db
				.update(sessionRooms)
				.set({ recordingStoppedAt: endedAt })
				.where(
					and(
						eq(sessionRooms.id, sessionRoomId),
						eq(sessionRooms.recordingEgressId, expectedEgressId),
						isNull(sessionRooms.recordingStoppedAt),
						isNotNull(sessionRooms.recordingStartedAt)
					)
				)
		}
		await db
			.update(sessionRooms)
			.set({
				recordingEgressId: null,
				recordingStartedAt: null,
				recordingFileObjectId: null,
				recordingStoppedAt: null,
				recordingEgressSessionSeq: null,
				// Bank the ended segment's egress minutes before its columns are cleared.
				recordingPriorEgressMinutes: priorEgressMinutesAfterClosingSegment(),
				updatedAt: now,
			})
			.where(
				and(
					eq(sessionRooms.id, sessionRoomId),
					eq(sessionRooms.recordingEgressId, expectedEgressId)
				)
			)
	}

	/** Best-effort stop of an egress that no room row owns, so it does not record unattended. */
	private async stopOrphanEgress(egressId: string, sessionRoomId: string) {
		try {
			await this.egress.stopRoomRecording(egressId)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.error(
				`Orphan LiveKit egress ${egressId} for session ${sessionRoomId} could not be stopped: ${msg}`
			)
		}
	}

	/**
	 * Mid-session stop is disabled — the recording is finalized only when the ENP ends
	 * the session (`endRoomForAppointment`); a meeting may hold several parts.
	 */
	async stopServerRecording(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<{ recordingActive: boolean; fileObjectId: string | null }> {
		await this.assertEnpActiveSessionRoom(ctx, sessionRoomId)
		throw new ORPCError("BAD_REQUEST", {
			message:
				"Session recording cannot be stopped mid-meeting. It finalizes when you end the session.",
		})
	}

	async pauseMeeting(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<{
		sessionRoomId: string
		paused: boolean
		pausedAt: string | null
		pausedByUserId: string | null
		meetingEndsAt: string | null
	}> {
		const { room, apt } = await this.assertEnpActiveSessionRoom(ctx, sessionRoomId)
		const now = new Date()
		const pausedAt = room.meetingPausedAt ?? now
		const pausedByUserId = room.meetingPausedByUserId ?? ctx!.userId

		if (!room.meetingPausedAt) {
			await db
				.update(sessionRooms)
				.set({
					meetingPausedAt: pausedAt,
					meetingPausedByUserId: pausedByUserId,
					updatedAt: now,
				})
				.where(eq(sessionRooms.id, room.id))
		}

		const meetingEndsAt = room.meetingEndsAt?.toISOString() ?? null
		const payload = {
			sessionRoomId: room.id,
			paused: true as const,
			pausedAt: pausedAt.toISOString(),
			pausedByUserId,
			meetingEndsAt,
		}
		this.events.emitToSession(room.id, "session:meeting-paused", payload)
		this.events.emitToUser(apt.clientUserId, "session:meeting-paused", payload)
		this.events.emitToUser(apt.enpUserId, "session:meeting-paused", payload)
		return {
			sessionRoomId: room.id,
			paused: true,
			pausedAt: pausedAt.toISOString(),
			pausedByUserId,
			meetingEndsAt,
		}
	}

	async resumeMeeting(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<{
		sessionRoomId: string
		paused: boolean
		pausedAt: string | null
		pausedByUserId: string | null
		meetingEndsAt: string | null
	}> {
		const { room, apt } = await this.assertEnpActiveSessionRoom(ctx, sessionRoomId)
		const now = new Date()
		let meetingEndsAt = room.meetingEndsAt

		if (room.meetingPausedAt) {
			meetingEndsAt = meetingEndsAtAfterPauseResume({
				meetingEndsAt: room.meetingEndsAt,
				pausedAt: room.meetingPausedAt,
				resumedAt: now,
			})
			await db
				.update(sessionRooms)
				.set({
					meetingEndsAt,
					meetingPausedAt: null,
					meetingPausedByUserId: null,
					updatedAt: now,
				})
				.where(eq(sessionRooms.id, room.id))
		}

		const meetingEndsAtIso = meetingEndsAt?.toISOString() ?? null
		const payload = {
			sessionRoomId: room.id,
			paused: false as const,
			pausedAt: null,
			pausedByUserId: null,
			meetingEndsAt: meetingEndsAtIso,
		}
		this.events.emitToSession(room.id, "session:meeting-resumed", payload)
		this.events.emitToUser(apt.clientUserId, "session:meeting-resumed", payload)
		this.events.emitToUser(apt.enpUserId, "session:meeting-resumed", payload)
		return {
			sessionRoomId: room.id,
			paused: false,
			pausedAt: null,
			pausedByUserId: null,
			meetingEndsAt: meetingEndsAtIso,
		}
	}

	/**
	 * Stop active LiveKit egress (if any) and persist the current meeting recording.
	 * Called only from end-session. Does not clear state in a way that allows a second start.
	 */
	private async finalizeActiveEgressRecording(
		room: typeof sessionRooms.$inferSelect,
		apt: {
			id: string
			enpUserId: string
			clientUserId: string
			sessionMode: (typeof appointments.$inferSelect)["sessionMode"]
			appointmentPurpose: (typeof appointments.$inferSelect)["appointmentPurpose"]
			kind: (typeof appointments.$inferSelect)["kind"]
			clientRecordingRequested: boolean
			enpRecordingRequested: boolean
		},
		opts: {
			/**
			 * The latest the segment can have ended (the room's own end time when finalizing a
			 * leftover egress long after the room closed). Used as "now" for the end-time clamp and
			 * fallback, so a late finalize never banks the time between the room end and today.
			 */
			endedAtCap?: Date | null
		} = {}
	): Promise<{ fileObjectId: string | null; finalized: boolean; endedAt: Date | null }> {
		const now = new Date()
		if (
			!room.recordingEgressId ||
			room.recordingStoppedAt ||
			isRecordingClaim(room.recordingEgressId)
		) {
			return { fileObjectId: room.recordingFileObjectId, finalized: true, endedAt: null }
		}

		let recordingFileObjectId = room.recordingFileObjectId
		let finalized = false
		// When the egress really ended (LiveKit ends it when the room empties), not when we got
		// around to finalizing it: a rejoin hours later must not bank those hours.
		let segmentEndedAt: Date | null = null
		try {
			const stopped = await this.egress.stopRoomRecording(room.recordingEgressId)
			segmentEndedAt = egressEndedAt(stopped.info, room.recordingStartedAt, opts.endedAtCap ?? now)
			const fileInfo = stopped.info.fileResults[0]
			const rawKey = stopped.s3Key ?? fileInfo?.filename ?? ""
			const s3Key = rawKey ? normalizeLogicalFileKey("qlegal-sessions", rawKey) : ""
			if (s3Key) {
				const [enp] = await db
					.select({ subOrgId: enpProfiles.subOrgId })
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, apt.enpUserId))
					.limit(1)
				if (enp?.subOrgId) {
					const existingRecording = await db
						.select({ fileObjectId: appointmentDocuments.fileObjectId })
						.from(appointmentDocuments)
						.innerJoin(fileObjects, eq(fileObjects.id, appointmentDocuments.fileObjectId))
						.where(
							and(
								eq(appointmentDocuments.appointmentId, apt.id),
								eq(fileObjects.purpose, "session_recording"),
								eq(fileObjects.s3Key, s3Key),
								isNull(fileObjects.deletedAt)
							)
						)
						.limit(1)

					if (existingRecording[0]?.fileObjectId) {
						recordingFileObjectId = existingRecording[0].fileObjectId
						this.log.warn(
							`Recording ${recordingFileObjectId} of room ${room.id} was already linked by another finalizer; not announcing it again`
						)
					} else {
						const [existingFile] = await db
							.select({ id: fileObjects.id })
							.from(fileObjects)
							.where(and(eq(fileObjects.s3Key, s3Key), isNull(fileObjects.deletedAt)))
							.limit(1)
						const [file] = existingFile
							? [existingFile]
							: await db
									.insert(fileObjects)
									.values({
										subOrgId: enp.subOrgId,
										ownerUserId: apt.enpUserId,
										bucket: "qlegal-sessions",
										s3Key,
										mime: "video/mp4",
										sizeBytes: Number(fileInfo?.size ?? 0n),
										sha256: createHash("sha256")
											.update(`${room.recordingEgressId}:${s3Key}`)
											.digest("hex"),
										purpose: "session_recording",
										virusScanStatus: "skipped",
									})
									.onConflictDoNothing({ target: fileObjects.s3Key })
									.returning({ id: fileObjects.id })
						recordingFileObjectId = file?.id ?? recordingFileObjectId
						if (recordingFileObjectId) {
							const linkedRows = await db
								.insert(appointmentDocuments)
								.values({
									appointmentId: apt.id,
									fileObjectId: recordingFileObjectId,
									displayName: `Session recording ${now.toISOString()}`,
									documentType: "SESSION_RECORDING",
									createdAt: now,
									// The run the segment started in, not the room's current run.
									recordingSessionSeq: room.recordingEgressSessionSeq ?? room.recordingSessionSeq,
								})
								.onConflictDoNothing()
								.returning({ fileObjectId: appointmentDocuments.fileObjectId })
							if (linkedRows.length === 0) {
								// A concurrent finalizer linked this recording first and announced it.
								this.log.warn(
									`Recording ${recordingFileObjectId} of room ${room.id} was already linked by another finalizer; not announcing it again`
								)
							} else {
								const recordingPayload = {
									appointmentId: apt.id,
									fileObjectId: recordingFileObjectId,
								}
								const accessInput = {
									sessionMode: apt.sessionMode,
									appointmentPurpose: apt.appointmentPurpose,
									kind: apt.kind,
									clientRecordingRequested: apt.clientRecordingRequested,
									enpRecordingRequested: apt.enpRecordingRequested,
								}
								if (
									canAccessRenSessionRecording({
										...accessInput,
										viewerRole: "client",
									})
								) {
									this.events.emitToUser(
										apt.clientUserId,
										"appointments:meeting-recording-added",
										recordingPayload
									)
								}
								if (
									canAccessRenSessionRecording({
										...accessInput,
										viewerRole: "enp",
									})
								) {
									this.events.emitToUser(
										apt.enpUserId,
										"appointments:meeting-recording-added",
										recordingPayload
									)
								}
								this.events.emitToSession(
									room.id,
									"appointments:meeting-recording-added",
									recordingPayload
								)
							}
						}
					}
					finalized = Boolean(recordingFileObjectId)
				}
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Could not stop LiveKit egress for room ${room.id}: ${msg}`)
		}

		if (finalized) {
			await db
				.update(sessionRooms)
				.set({
					recordingFileObjectId,
					recordingStoppedAt: segmentEndedAt ?? now,
					meetingPausedAt: null,
					meetingPausedByUserId: null,
					updatedAt: now,
				})
				.where(
					and(
						eq(sessionRooms.id, room.id),
						// Only the segment that was finalized. A concurrent rejoin may already have
						// released this slot and started the next segment; never mark that one stopped.
						eq(sessionRooms.recordingEgressId, room.recordingEgressId),
						isNull(sessionRooms.recordingStoppedAt)
					)
				)
		}

		return { fileObjectId: recordingFileObjectId, finalized, endedAt: segmentEndedAt }
	}

	/**
	 * Refuse the LiveKit token unless the lobby location pipeline produced a
	 * recent allowed audit row for this user/appointment, so a client cannot
	 * skip the in-browser check by calling the mint directly. Consultation
	 * sessions skip the location gate entirely. Honors
	 * `SESSION_DEV_RELAX_LOCATION=true` in development.
	 */
	private async assertRecentAllowedLocation(userId: string, appointmentId: string): Promise<void> {
		const [apt] = await db
			.select({ appointmentPurpose: appointments.appointmentPurpose })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if ((apt?.appointmentPurpose ?? "notarization") === "consultation") return

		const ok = await hasRecentAllowedLocationAudit(userId, appointmentId)
		if (ok) return
		throw new ORPCError("FORBIDDEN", {
			message: "Location not verified. Complete the lobby location check, then try again.",
		})
	}

	async enableGuestSigner(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<{ guestInviteToken: string; expiresAt: string }> {
		const { room, apt } = await this.assertEnpActiveSessionRoom(ctx, sessionRoomId)
		const { token, expiresAt } = await this.mintGuestInviteToken(
			room.id,
			undefined,
			apt.scheduledAt
		)
		return { guestInviteToken: token, expiresAt: expiresAt.toISOString() }
	}

	async inviteSessionGuest(
		ctx: QlegalSessionContext | null,
		input: InviteSessionGuestInput
	): Promise<{
		guestInviteToken: string
		expiresAt: string
		joinMeetingUrl: string
		inviteKind: "meeting" | "signing"
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (ctx.userId !== apt.enpUserId) {
			const canSecretaryAct = await secretaryCanActForEnp(ctx.userId, apt.enpUserId)
			if (!canSecretaryAct) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the assigned ENP or secretary can create a guest invite",
				})
			}
		}
		if (apt.status !== "confirmed" && apt.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Guest invites are available after the appointment is confirmed",
			})
		}
		if (!sessionUsesVideoMeeting(apt.sessionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Guest invites are only available for remote or hybrid meetings",
			})
		}
		if ((apt.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Guest invites are not available for consultation sessions. Only the ENP and client join this meeting.",
			})
		}

		const room = await this.prepareGuestInviteRoom(apt.id)

		const signerCap = Math.max(2, apt.expectedSessionSignerCount ?? 2)
		const emailNorm = input.recipientEmail.trim().toLowerCase()
		const existingInvite = await this.findGuestInviteForEmail(room.id, emailNorm)
		const alreadyInvited = Boolean(existingInvite)
		// Quote participants are fixed at payment. The ENP may only (re-)send the link to someone on
		// the quote with exactly the role and mode set there. This is also how an invite that failed
		// at payment is recovered, since provisioning removes the failed invite row.
		if (apt.sessionMode === "hybrid") {
			const quoteParticipants = await loadReviewManagedParticipants(apt.id)
			if (quoteParticipants) {
				const onQuote = quoteParticipants.some(
					p =>
						p.email.trim().toLowerCase() === emailNorm &&
						p.role === input.intendedRole &&
						p.appearanceMode === (input.appearanceMode ?? null)
				)
				if (!onQuote) {
					throw new ORPCError("FORBIDDEN", { message: REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE })
				}
			}
		}
		const slotsUsed = await this.countSessionSignerSlots({
			appointmentId: apt.id,
			enpUserId: apt.enpUserId,
			clientUserId: apt.clientUserId,
			sessionSignerRoles: apt.sessionSignerRoles,
			sessionSignerSlots: apt.sessionSignerSlots,
			parentAppointmentId: apt.parentAppointmentId,
			intendedRole: input.intendedRole,
		})
		if (!alreadyInvited && slotsUsed >= signerCap) {
			throw new ORPCError("BAD_REQUEST", {
				message: `This session allows up to ${signerCap} participants (set when you sent the quote). You cannot invite additional signers.`,
			})
		}

		return this.deliverGuestInvite(apt, room.id, ctx.userId, input)
	}

	/**
	 * Correct a mistyped guest-invite email before the invitee joins the meeting.
	 * Keeps the seat (role / appearance), moves the invite row to the new address,
	 * revokes the old address's invite match, and resends the join link.
	 */
	async correctSessionGuestInviteEmail(
		ctx: QlegalSessionContext | null,
		input: CorrectSessionGuestInviteEmailInput
	): Promise<{
		guestInviteToken: string
		expiresAt: string
		joinMeetingUrl: string
		inviteKind: "meeting" | "signing"
		previousEmail: string
		newEmail: string
	}> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const currentEmail = input.currentEmail.trim().toLowerCase()
		const newEmail = input.newEmail.trim().toLowerCase()
		if (currentEmail === newEmail) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enter a different email address than the one already invited.",
			})
		}

		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (ctx.userId !== apt.enpUserId) {
			const canSecretaryAct = await secretaryCanActForEnp(ctx.userId, apt.enpUserId)
			if (!canSecretaryAct) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the assigned ENP or secretary can correct a guest invite email",
				})
			}
		}
		if (apt.status !== "confirmed" && apt.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Guest invites can only be corrected while the appointment is confirmed or in session",
			})
		}
		if (!sessionUsesVideoMeeting(apt.sessionMode)) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Guest invites are only available for remote or hybrid meetings",
			})
		}

		const room = await this.prepareGuestInviteRoom(apt.id)
		const existing = await this.findGuestInviteForEmail(room.id, currentEmail)
		if (!existing) {
			throw new ORPCError("NOT_FOUND", {
				message: "No guest invite was found for that email on this session",
			})
		}

		// Account-linked invites get a session_room_guests row at invite time so the
		// person can open the lobby — that is not "joined". Detach the old seat when
		// correcting; deliverGuestInvite re-provisions the new address.
		const conflicting = await this.findGuestInviteForEmail(room.id, newEmail)
		if (conflicting && conflicting.id !== existing.id) {
			throw new ORPCError("CONFLICT", {
				message: "That email already has a guest invite on this session",
			})
		}

		const [newUser] = await db
			.select({ id: users.id })
			.from(users)
			.where(sql`lower(${users.email}) = ${newEmail}`)
			.limit(1)
		const now = new Date()
		await relinkMeetingSignerEmail(apt.id, undefined, { oldEmail: currentEmail, newEmail })
		if (existing.inviteeUserId && existing.inviteeUserId !== newUser?.id) {
			await db
				.delete(sessionRoomGuests)
				.where(
					and(
						eq(sessionRoomGuests.sessionRoomId, room.id),
						eq(sessionRoomGuests.userId, existing.inviteeUserId)
					)
				)
		}
		await db
			.update(sessionRoomGuestInvites)
			.set({
				inviteeEmail: newEmail,
				inviteeUserId: newUser?.id ?? null,
				// The old address's link and acceptance must never carry over to the new address.
				inviteTokenHash: null,
				inviteTokenExpiresAt: null,
				acceptedAt: null,
				acceptedByUserId: null,
				updatedAt: now,
			})
			.where(eq(sessionRoomGuestInvites.id, existing.id))

		await db
			.update(pendingGuestInviteQchatMessages)
			.set({ recipientEmail: newEmail })
			.where(
				and(
					eq(pendingGuestInviteQchatMessages.recipientEmail, currentEmail),
					isNull(pendingGuestInviteQchatMessages.deliveredAt)
				)
			)

		void input.reason

		const intendedRole =
			existing.intendedRole === "principal" || existing.intendedRole === "witness"
				? existing.intendedRole
				: "witness"
		const appearanceMode =
			existing.appearanceMode === "in_person" || existing.appearanceMode === "remote"
				? existing.appearanceMode
				: undefined
		const delivered = await this.deliverGuestInvite(apt, room.id, ctx.userId, {
			recipientEmail: newEmail,
			intendedRole,
			appearanceMode,
			sendEmail: input.sendEmail ?? true,
		})

		// Keep the uploaded documents' signer emails in step. Best effort: never fails the fix.
		try {
			await replacePartyEmailInAppointmentReviewFiles(apt.id, currentEmail, newEmail)
		} catch (error) {
			this.log.warn(
				`Signing details email update failed appointment=${apt.id}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		}

		return {
			...delivered,
			previousEmail: currentEmail,
			newEmail,
		}
	}

	/**
	 * Hybrid: registers an invite whose IEN/REN mode the ENP has not set yet. Nothing is emailed;
	 * the link goes out when the ENP assigns a mode.
	 */
	async registerGuestAwaitingAppearance(
		sessionRoomId: string,
		invitedByUserId: string,
		input: { recipientEmail: string; intendedRole: "principal" | "witness" }
	): Promise<void> {
		await this.registerInvitedGuestForSignerList(
			sessionRoomId,
			invitedByUserId,
			input.recipientEmail,
			input.intendedRole
		)
	}

	/**
	 * After the ENP moves signer times, emails each invited guest whose own slot changed a
	 * fresh link with their new time. Returns how many guests were emailed.
	 */
	async resendGuestInvitesAfterReschedule(
		appointmentId: string,
		previousSlots: (typeof appointments.$inferSelect)["sessionSignerSlots"]
	): Promise<number> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || !sessionUsesVideoMeeting(apt.sessionMode)) return 0
		if (apt.status !== "confirmed" && apt.status !== "in_session") return 0

		const [room] = await db
			.select({ id: sessionRooms.id, endedAt: sessionRooms.endedAt })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (!room || room.endedAt) return 0

		const invites = await db
			.select({
				inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
				inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
				intendedRole: sessionRoomGuestInvites.intendedRole,
				appearanceMode: sessionRoomGuestInvites.appearanceMode,
			})
			.from(sessionRoomGuestInvites)
			.where(eq(sessionRoomGuestInvites.sessionRoomId, room.id))
			.orderBy(asc(sessionRoomGuestInvites.createdAt), asc(sessionRoomGuestInvites.id))

		const previousApt = { ...apt, sessionSignerSlots: previousSlots ?? apt.sessionSignerSlots }
		let sent = 0
		for (const invite of invites) {
			if (invite.inviteeUserId === apt.enpUserId) continue
			const role =
				invite.intendedRole === "principal" || invite.intendedRole === "witness"
					? invite.intendedRole
					: "witness"
			const match = { emailNorm: invite.inviteeEmail, userId: invite.inviteeUserId }
			const [before, after] = await Promise.all([
				this.resolveGuestSlotScheduledAt(previousApt, room.id, match, role),
				this.resolveGuestSlotScheduledAt(apt, room.id, match, role),
			])
			if (before.getTime() === after.getTime()) continue

			try {
				// Hybrid guests whose mode the ENP has not set yet have no link to resend.
				if (apt.sessionMode === "hybrid" && !invite.appearanceMode) continue
				await this.deliverGuestInvite(apt, room.id, apt.enpUserId, {
					recipientEmail: invite.inviteeEmail,
					intendedRole: role,
					appearanceMode: invite.appearanceMode ?? undefined,
					rescheduled: true,
				})
				sent += 1
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.warn(
					`resend guest invite after reschedule appointment=…${appointmentId.slice(-8)}: ${msg.slice(0, 200)}`
				)
			}
		}
		return sent
	}

	/** Hybrid: invited guests whose IEN/REN mode the ENP has not set yet. */
	async countHybridGuestsAwaitingMode(appointmentId: string): Promise<number> {
		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (!room) return 0
		const rows = await db
			.select({ id: sessionRoomGuestInvites.id })
			.from(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, room.id),
					isNull(sessionRoomGuestInvites.appearanceMode)
				)
			)
		return rows.length
	}

	/**
	 * Hybrid, at plot completion: any invited guest the ENP never gave a mode is moved to remote
	 * (REN) and emailed the meeting link, since modes freeze now and they would otherwise be
	 * stranded without a way to join. Returns how many guests were emailed.
	 */
	async assignUnsetHybridGuestsToRemote(apt: typeof appointments.$inferSelect): Promise<number> {
		if (apt.sessionMode !== "hybrid") return 0
		const [room] = await db
			.select({ id: sessionRooms.id, endedAt: sessionRooms.endedAt })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, apt.id))
			.limit(1)
		if (!room || room.endedAt) return 0

		const unset = await db
			.select({
				inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
				intendedRole: sessionRoomGuestInvites.intendedRole,
			})
			.from(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, room.id),
					isNull(sessionRoomGuestInvites.appearanceMode)
				)
			)

		let sent = 0
		for (const invite of unset) {
			try {
				await this.deliverGuestInvite(apt, room.id, apt.enpUserId, {
					recipientEmail: invite.inviteeEmail,
					intendedRole: invite.intendedRole === "principal" ? "principal" : "witness",
					appearanceMode: "remote",
					sendEmail: true,
				})
				sent += 1
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				this.log.error(
					`Hybrid default-to-REN invite failed appointment=…${apt.id.slice(-8)}: ${msg.slice(0, 200)}`
				)
			}
		}
		return sent
	}

	/** Current link for a hybrid signer's appearance (mints a fresh meeting token for REN). */
	async buildHybridSignerLink(
		apt: typeof appointments.$inferSelect,
		sessionRoomId: string,
		role: "principal" | "witness",
		appearanceMode: SignerAppearanceMode
	): Promise<string> {
		if (signerUsesIenSigningPath(apt.sessionMode, appearanceMode)) {
			return this.buildHybridInPersonSigningInviteUrl(apt.id, role)
		}
		const { token } = await this.mintGuestInviteToken(sessionRoomId, role, apt.scheduledAt)
		return this.buildGuestMeetingUrl(apt.id, token)
	}

	/** Session room used for pre-session guest invites (created early when needed). */
	async prepareGuestInviteRoom(appointmentId: string): Promise<typeof sessionRooms.$inferSelect> {
		await this.ensureRoomForGuestInvite(appointmentId)
		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (!room || room.endedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Could not prepare this meeting for guest invites",
			})
		}
		return room
	}

	/**
	 * Registers the invite and builds the link: IEN signing page for hybrid in-person
	 * signers, meeting guest link otherwise. Callers enforce access and signer caps.
	 */
	async deliverGuestInvite(
		apt: typeof appointments.$inferSelect,
		sessionRoomId: string,
		invitedByUserId: string,
		input: {
			recipientEmail: string
			intendedRole?: SessionGuestIntendedRole
			appearanceMode?: SignerAppearanceMode
			sendEmail?: boolean
			rescheduled?: boolean
		}
	): Promise<{
		guestInviteToken: string
		expiresAt: string
		joinMeetingUrl: string
		inviteKind: "meeting" | "signing"
	}> {
		const slotScheduledAt = await this.resolveGuestSlotScheduledAt(
			apt,
			sessionRoomId,
			{ emailNorm: input.recipientEmail.trim().toLowerCase() },
			input.intendedRole
		)

		const usesIenSigningInvite = signerUsesIenSigningPath(
			apt.sessionMode,
			input.appearanceMode ?? null
		)
		// IEN signers use a fixed signing URL, so minting would only overwrite the room's single
		// token and invalidate another guest's meeting link.
		const minted = usesIenSigningInvite
			? null
			: await this.mintGuestInviteToken(sessionRoomId, input.intendedRole, slotScheduledAt)
		const inviteKind = usesIenSigningInvite ? ("signing" as const) : ("meeting" as const)
		const intendedRole =
			input.intendedRole === "principal" || input.intendedRole === "witness"
				? input.intendedRole
				: "witness"
		const expiresAt =
			minted?.expiresAt ?? computeGuestInviteExpiresAt({ scheduledAt: slotScheduledAt })

		await this.registerInvitedGuestForSignerList(
			sessionRoomId,
			invitedByUserId,
			input.recipientEmail,
			input.intendedRole,
			input.appearanceMode
		)

		// Meeting invitees get their own link secret, bound to this email's invite row. The room
		// token above stays valid only for signed-in invitees (see lobbyCheck).
		const perInviteToken = minted
			? await this.issuePerInviteLinkToken(sessionRoomId, input.recipientEmail, expiresAt)
			: null
		const linkToken = perInviteToken ?? minted?.token ?? null
		const joinMeetingUrl = linkToken
			? this.buildGuestMeetingUrl(apt.id, linkToken)
			: await this.buildHybridInPersonSigningInviteUrl(apt.id, intendedRole)
		const token = linkToken ?? ""

		if (input.sendEmail ?? true) {
			const enpName = (await this.loadDisplayNames([apt.enpUserId])).get(apt.enpUserId) ?? "ENP"
			const roleLabel = input.intendedRole === "principal" ? "a principal" : "a witness"
			const invite = buildSessionGuestInviteEmail({
				enpName,
				appointmentTitle: apt.title,
				intendedRoleLabel: roleLabel,
				joinMeetingUrl,
				sessionMode: apt.sessionMode,
				appearanceMode: input.appearanceMode,
				scheduledAtLabel: formatIenScheduleLabel(slotScheduledAt),
				inviteKind,
				rescheduled: input.rescheduled,
			})
			await this.email.sendQuicksignSessionInvite(input.recipientEmail.trim(), invite)
			const qchatSenderUserId = apt.clientUserId || invitedByUserId
			try {
				await this.messages.deliverGuestInviteLink({
					senderUserId: qchatSenderUserId,
					recipientEmail: input.recipientEmail,
					appointmentId: apt.id,
					appointmentTitle: apt.title,
					intendedRole,
					inviteKind,
					joinUrl: joinMeetingUrl,
					rescheduled: input.rescheduled,
				})
			} catch (error) {
				this.log.warn(
					`Guest invite QChat delivery failed appointment=${apt.id}: ${
						error instanceof Error ? error.message : String(error)
					}`
				)
			}
		}

		return {
			guestInviteToken: token,
			expiresAt: expiresAt.toISOString(),
			joinMeetingUrl,
			inviteKind,
		}
	}

	async listSessionChat(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<SessionChatMessage[]> {
		await this.assertSessionChatAccess(ctx, sessionRoomId)

		const rows = await db
			.select({
				id: sessionMessages.id,
				sessionRoomId: sessionMessages.sessionRoomId,
				senderUserId: sessionMessages.senderUserId,
				body: sessionMessages.body,
				createdAt: sessionMessages.createdAt,
			})
			.from(sessionMessages)
			.where(eq(sessionMessages.sessionRoomId, sessionRoomId))
			.orderBy(desc(sessionMessages.createdAt))
			.limit(200)

		const senderIds = [...new Set(rows.map(r => r.senderUserId))]
		const names = await this.loadDisplayNames(senderIds)

		return rows.reverse().map(r => ({
			id: r.id,
			sessionRoomId: r.sessionRoomId,
			senderUserId: r.senderUserId,
			senderName: names.get(r.senderUserId) ?? "User",
			body: r.body,
			createdAt: r.createdAt.toISOString(),
		}))
	}

	async sendSessionChat(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string,
		body: string
	): Promise<SessionChatMessage> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [r0] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)
		if (!r0) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })
		if (r0.endedAt) throw new ORPCError("BAD_REQUEST", { message: "Session has ended" })

		await this.assertSessionChatAccess(ctx, sessionRoomId)

		const verdict = this.contentFilter.scan(body)
		if (verdict.blocked.length > 0) {
			throw new ORPCError("FORBIDDEN", {
				message: "Your message contains terms that are not allowed.",
				data: {
					code: MESSAGE_BLOCKED_ERROR_CODE,
					blocked: verdict.blocked.map(item => item.term),
				},
			})
		}
		const safeBody = verdict.maskedText

		const now = new Date()
		const [inserted] = await db
			.insert(sessionMessages)
			.values({
				sessionRoomId,
				senderUserId: ctx.userId,
				body: safeBody,
				createdAt: now,
			})
			.returning()

		if (!inserted)
			throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to save message" })

		const senderName = await this.loadDisplayName(ctx.userId)
		const dto: SessionChatMessage = {
			id: inserted.id,
			sessionRoomId: inserted.sessionRoomId,
			senderUserId: inserted.senderUserId,
			senderName,
			body: inserted.body,
			createdAt: inserted.createdAt.toISOString(),
		}

		this.events.emitToSession(sessionRoomId, "session:chat", dto)
		return dto
	}

	async findAll(ctx: QlegalSessionContext | null): Promise<NotarialSession[]> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const roomRows = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(
				and(
					or(eq(appointments.clientUserId, ctx.userId), eq(appointments.enpUserId, ctx.userId)),
					ne(appointments.sessionMode, "in_person")
				)
			)
			.orderBy(desc(sessionRooms.createdAt))

		return this.shapeMany(roomRows.map(r => ({ ...r.room, appointment: r.apt })))
	}

	async findOne(ctx: QlegalSessionContext | null, sessionRoomId: string): Promise<NotarialSession> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)

		if (!row) throw new ORPCError("NOT_FOUND", { message: `Session ${sessionRoomId} not found` })
		this.assertAppointmentParty(ctx, row.apt)
		return (await this.shapeMany([{ ...row.room, appointment: row.apt }]))[0]!
	}

	async updateSessionStatus(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string,
		status: SessionStatus,
		notes?: string
	): Promise<NotarialSession> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)

		if (!row) throw new ORPCError("NOT_FOUND", { message: `Session ${sessionRoomId} not found` })
		if (ctx.userId !== row.apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the ENP can update session status" })
		}

		if (status === "completed" || status === "cancelled") {
			void notes
			await this.appointments.updateStatus(ctx, row.apt.id, "ended", undefined)
			return this.findOne(ctx, sessionRoomId)
		}

		const now = new Date()
		await db.update(sessionRooms).set({ updatedAt: now }).where(eq(sessionRooms.id, sessionRoomId))

		return this.findOne(ctx, sessionRoomId)
	}

	private async mintJoinPayload(
		userId: string,
		lobby: Extract<LobbyCheckResult, { kind: "ok" }>
	): Promise<JoinTokenPayload> {
		const ws = this.livekit.livekitWsUrl()
		if (!ws) {
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message: "LiveKit is not configured on the server",
			})
		}

		const [roomMeta] = await db
			.select({
				appointmentId: sessionRooms.appointmentId,
				startedAt: sessionRooms.startedAt,
				meetingEndsAt: sessionRooms.meetingEndsAt,
				meetingPausedAt: sessionRooms.meetingPausedAt,
				sessionMode: appointments.sessionMode,
				appointmentPurpose: appointments.appointmentPurpose,
				durationMinutes: appointments.durationMinutes,
				signerAdmissionMode: appointments.signerAdmissionMode,
				enpUserId: appointments.enpUserId,
			})
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, lobby.sessionRoomId))
			.limit(1)

		if (!roomMeta) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })

		const [activeParticipantSession] = await db
			.select({
				appointmentId: livekitParticipantSessions.appointmentId,
				sessionRoomId: livekitParticipantSessions.sessionRoomId,
				meetingPausedAt: sessionRooms.meetingPausedAt,
			})
			.from(livekitParticipantSessions)
			.innerJoin(sessionRooms, eq(sessionRooms.id, livekitParticipantSessions.sessionRoomId))
			.where(
				and(
					eq(livekitParticipantSessions.participantUserId, userId),
					eq(livekitParticipantSessions.open, true),
					isNull(sessionRooms.endedAt),
					isNull(sessionRooms.meetingPausedAt),
					ne(livekitParticipantSessions.sessionRoomId, lobby.sessionRoomId)
				)
			)
			.limit(1)
		const activeSessionConflict = activeSessionConflictMessage(
			activeParticipantSession,
			lobby.sessionRoomId
		)
		if (activeSessionConflict) {
			throw new ORPCError("CONFLICT", { message: activeSessionConflict })
		}

		await this.signerQueue.assertCanMintLiveKitToken({
			appointmentId: roomMeta.appointmentId,
			userId,
			isEnp: userId === roomMeta.enpUserId,
			signerAdmissionMode: roomMeta.signerAdmissionMode ?? "shared_room",
		})

		let meetingEndsAt = roomMeta.meetingEndsAt
		const isConsultation = (roomMeta.appointmentPurpose ?? "notarization") === "consultation"
		const isTimedRemoteMeeting = roomMeta.sessionMode !== "in_person"
		if (isTimedRemoteMeeting && !meetingEndsAt) {
			const firstBlockMs = isConsultation
				? Math.max(
						1,
						roomMeta.durationMinutes && roomMeta.durationMinutes > 0
							? roomMeta.durationMinutes
							: DEFAULT_CONSULTATION_DURATION_MINUTES
					) * 60_000
				: Math.max(
						1,
						roomMeta.durationMinutes && roomMeta.durationMinutes > 0
							? roomMeta.durationMinutes
							: REN_DEFAULT_DURATION_MINUTES
					) * 60_000
			const computed = new Date(roomMeta.startedAt.getTime() + firstBlockMs)
			await db
				.update(sessionRooms)
				.set({ meetingEndsAt: computed, updatedAt: new Date() })
				.where(and(eq(sessionRooms.id, lobby.sessionRoomId), isNull(sessionRooms.meetingEndsAt)))
			meetingEndsAt = computed
		}

		if (isTimedRemoteMeeting) {
			try {
				const synced = await this.tokens.syncMeetingTimeBlocks(roomMeta.appointmentId)
				if (synced.meetingEndsAt) {
					meetingEndsAt = new Date(synced.meetingEndsAt)
				}
			} catch (e) {
				this.log.warn(
					`Meeting time-block sync failed for ${roomMeta.appointmentId}: ${
						e instanceof Error ? e.message : String(e)
					}`
				)
			}
		}

		let token: string
		try {
			token = await this.livekit.mintParticipantToken({
				roomName: lobby.livekitRoomName,
				identity: userId,
				displayName: lobby.displayName,
				role: lobby.participantRole,
			})
		} catch (e) {
			const msg = e instanceof Error ? e.message : "LiveKit token error"
			throw new ORPCError("SERVICE_UNAVAILABLE", { message: msg })
		}

		return {
			token,
			livekitUrl: ws,
			livekitRoomName: lobby.livekitRoomName,
			sessionRoomId: lobby.sessionRoomId,
			participantRole: lobby.participantRole,
			displayName: lobby.displayName,
			meetingEndsAt: isTimedRemoteMeeting
				? meetingEndsAt
					? meetingEndsAt.toISOString()
					: null
				: null,
			meetingPausedAt: isTimedRemoteMeeting
				? roomMeta.meetingPausedAt
					? roomMeta.meetingPausedAt.toISOString()
					: null
				: null,
			sessionStartedAt: roomMeta.startedAt ? roomMeta.startedAt.toISOString() : null,
			clientNoShowGraceMinutes: env.CLIENT_NO_SHOW_GRACE_MINUTES,
			enpNoShowGraceMinutes: env.ENP_NO_SHOW_GRACE_MINUTES,
			uploaderRequesterOnly: await appointmentUploaderIsRequesterOnly(roomMeta.appointmentId),
		}
	}

	private buildGuestMeetingUrl(appointmentId: string, guestInviteToken: string): string {
		const base = publicAppUrl().replace(/\/$/, "")
		const q = new URLSearchParams({ guest: guestInviteToken })
		return `${base}/appointments/${appointmentId}/meeting?${q.toString()}`
	}

	/**
	 * Hybrid in-person guests skip LiveKit and use the IEN signing page (like pure IEN).
	 * Prefer a document already on the appointment; without one the page waits for assignment.
	 */
	private async buildHybridInPersonSigningInviteUrl(
		appointmentId: string,
		role: "principal" | "witness"
	): Promise<string> {
		const base = publicAppUrl().replace(/\/$/, "")
		const [doc] = await db
			.select({ fileObjectId: appointmentDocuments.fileObjectId })
			.from(appointmentDocuments)
			.where(eq(appointmentDocuments.appointmentId, appointmentId))
			.limit(1)
		const params = new URLSearchParams({ role })
		if (doc?.fileObjectId) params.set("documentFileId", doc.fileObjectId)
		return `${base}/appointments/${encodeURIComponent(appointmentId)}/ien-sign?${params.toString()}`
	}

	private async registerInvitedGuestForSignerList(
		sessionRoomId: string,
		invitedByUserId: string,
		recipientEmail: string,
		intendedRole?: SessionGuestIntendedRole,
		appearanceMode?: SignerAppearanceMode
	): Promise<void> {
		const emailNorm = recipientEmail.trim().toLowerCase()
		const [inviteeUser] = await db
			.select({ id: users.id })
			.from(users)
			.where(sql`lower(${users.email}) = ${emailNorm}`)
			.limit(1)

		const inviteeUserId = inviteeUser?.id ?? null
		const now = new Date()
		const role = intendedRole === "principal" || intendedRole === "witness" ? intendedRole : null
		const appearance =
			appearanceMode === "in_person" || appearanceMode === "remote" ? appearanceMode : null

		try {
			await db
				.insert(sessionRoomGuestInvites)
				.values({
					sessionRoomId,
					inviteeEmail: emailNorm,
					inviteeUserId,
					invitedByUserId,
					intendedRole: role,
					appearanceMode: appearance,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: [sessionRoomGuestInvites.sessionRoomId, sessionRoomGuestInvites.inviteeEmail],
					set: {
						...(inviteeUserId ? { inviteeUserId } : {}),
						invitedByUserId,
						...(role ? { intendedRole: role } : {}),
						...(appearance ? { appearanceMode: appearance } : {}),
						updatedAt: now,
					},
				})
		} catch {
			// Fallback when `intended_role` / `appearance_mode` columns are not migrated yet.
			await db
				.insert(sessionRoomGuestInvites)
				.values({
					sessionRoomId,
					inviteeEmail: emailNorm,
					inviteeUserId,
					invitedByUserId,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: [sessionRoomGuestInvites.sessionRoomId, sessionRoomGuestInvites.inviteeEmail],
					set: {
						...(inviteeUserId ? { inviteeUserId } : {}),
						invitedByUserId,
						updatedAt: now,
					},
				})
		}

		if (inviteeUserId) {
			await db
				.insert(sessionRoomGuests)
				.values({ sessionRoomId, userId: inviteeUserId, createdAt: now })
				.onConflictDoNothing()

			const [room] = await db
				.select({ appointmentId: sessionRooms.appointmentId })
				.from(sessionRooms)
				.where(eq(sessionRooms.id, sessionRoomId))
				.limit(1)
			if (room?.appointmentId) {
				this.events.emitToUser(inviteeUserId, "sessions:guest-invited", {
					appointmentId: room.appointmentId,
					intendedRole: role,
					appearanceMode: appearance,
				})
			}
		}
	}

	/**
	 * Signers with different schedules share one live meeting; each may only join from
	 * their own slot time minus the session lead.
	 */
	private signerSlotNotOpen(
		apt: typeof appointments.$inferSelect,
		slotScheduledAt: Date | string | null | undefined
	): { kind: "signer_slot_not_open"; scheduledAt: string; opensAt: string } | null {
		if ((apt.appointmentPurpose ?? "notarization") === "consultation") return null
		if (signerSchedulesShareOneTime(apt.sessionSignerSlots)) return null
		if (slotScheduledAt === null || slotScheduledAt === undefined) return null
		const scheduledAt = new Date(slotScheduledAt)
		if (Number.isNaN(scheduledAt.getTime())) return null
		const opensAt = meetingStartWindowOpensAt(scheduledAt, env.APPOINTMENT_SESSION_LEAD_MINUTES)
		if (Date.now() >= opensAt.getTime()) return null
		return {
			kind: "signer_slot_not_open",
			scheduledAt: scheduledAt.toISOString(),
			opensAt: opensAt.toISOString(),
		}
	}

	private async loadUserEmailNorm(userId: string): Promise<string | null> {
		const [row] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, userId))
			.limit(1)
		return row?.email?.trim().toLowerCase() ?? null
	}

	/**
	 * Time the ENP set for this invitee's signer slot. Guests fill the role's slots in invite
	 * order; the booking client holds the first principal slot when they belong to this meeting.
	 */
	private async resolveGuestSlotScheduledAt(
		apt: typeof appointments.$inferSelect,
		sessionRoomId: string,
		match: { emailNorm?: string | null; userId?: string | null },
		intendedRole?: SessionGuestIntendedRole | null
	): Promise<Date> {
		const invites = await db
			.select({
				inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
				inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
				intendedRole: sessionRoomGuestInvites.intendedRole,
			})
			.from(sessionRoomGuestInvites)
			.where(eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId))
			.orderBy(asc(sessionRoomGuestInvites.createdAt), asc(sessionRoomGuestInvites.id))

		const isMatch = (row: (typeof invites)[number]) =>
			(!!match.emailNorm && row.inviteeEmail === match.emailNorm) ||
			(!!match.userId && row.inviteeUserId === match.userId)
		const role: "principal" | "witness" =
			intendedRole === "principal" || intendedRole === "witness"
				? intendedRole
				: (invites.find(isMatch)?.intendedRole ?? "witness")

		const sameRole = invites.filter(row => (row.intendedRole ?? "witness") === role)
		const found = sameRole.findIndex(isMatch)
		let occurrenceIndex = found >= 0 ? found : sameRole.length
		if (
			role === "principal" &&
			apt.clientUserId &&
			apt.clientUserId !== apt.enpUserId &&
			(await bookingClientBelongsToMeeting(apt)) &&
			!(await appointmentUploaderIsRequesterOnly(apt.id))
		) {
			occurrenceIndex += 1
		}

		const slotAt = findSignerSlotScheduledAt({
			slots: apt.sessionSignerSlots,
			role,
			occurrenceIndex,
		})
		const date = slotAt ? new Date(slotAt) : null
		return date && !Number.isNaN(date.getTime()) ? date : apt.scheduledAt
	}

	/** Stores a fresh per-invite link hash on the email's invite row and returns the raw token. */
	private async issuePerInviteLinkToken(
		sessionRoomId: string,
		recipientEmail: string,
		expiresAt: Date
	): Promise<string | null> {
		const { token, hash } = mintGuestInviteLinkToken()
		const updated = await db
			.update(sessionRoomGuestInvites)
			.set({ inviteTokenHash: hash, inviteTokenExpiresAt: expiresAt, updatedAt: new Date() })
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
					eq(sessionRoomGuestInvites.inviteeEmail, recipientEmail.trim().toLowerCase())
				)
			)
			.returning({ id: sessionRoomGuestInvites.id })
		return updated.length > 0 ? token : null
	}

	private async mintGuestInviteToken(
		sessionRoomId: string,
		intendedRole?: SessionGuestIntendedRole,
		scheduledAt?: Date | string | null
	): Promise<{ token: string; expiresAt: Date }> {
		const token = randomBytes(24).toString("base64url")
		const hash = sha256Hex(token)
		const expiresAt = computeGuestInviteExpiresAt({ scheduledAt })
		const now = new Date()

		await db
			.update(sessionRooms)
			.set({
				guestInviteTokenHash: hash,
				guestInviteExpiresAt: expiresAt,
				guestInviteIntendedRole: intendedRole ?? null,
				updatedAt: now,
			})
			.where(eq(sessionRooms.id, sessionRoomId))

		return { token, expiresAt }
	}

	/**
	 * Counts ENP + applicable principals + invited guests toward the quote cap.
	 * Split witness-only child meetings do not include the appointment client — that
	 * person joins the client child meeting, not this room.
	 */
	private async countSessionSignerSlots(args: {
		appointmentId: string
		enpUserId: string
		clientUserId: string
		sessionSignerRoles?: string[] | null
		sessionSignerSlots?: Array<{ role: string }> | null
		parentAppointmentId?: string | null
		intendedRole?: SessionGuestIntendedRole | null
	}): Promise<number> {
		const {
			appointmentId,
			enpUserId,
			clientUserId,
			sessionSignerRoles,
			sessionSignerSlots,
			parentAppointmentId,
			intendedRole,
		} = args
		const slots = new Set<string>([enpUserId])
		if (
			this.appointmentCountsClientTowardSignerCap({
				sessionSignerRoles,
				sessionSignerSlots,
				parentAppointmentId,
				intendedRole,
			})
		) {
			slots.add(clientUserId)
		}

		const [room] = await db
			.select({ id: sessionRooms.id })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
			.limit(1)
		if (!room?.id) return slots.size

		const guestRows = await db
			.select({ userId: sessionRoomGuests.userId })
			.from(sessionRoomGuests)
			.where(eq(sessionRoomGuests.sessionRoomId, room.id))
		for (const guest of guestRows) {
			if (guest.userId && guest.userId !== enpUserId && guest.userId !== clientUserId) {
				slots.add(guest.userId)
			}
		}

		const inviteRows = await db
			.select({
				inviteeEmail: sessionRoomGuestInvites.inviteeEmail,
				inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
			})
			.from(sessionRoomGuestInvites)
			.where(eq(sessionRoomGuestInvites.sessionRoomId, room.id))
		for (const invite of inviteRows) {
			if (
				invite.inviteeUserId &&
				(invite.inviteeUserId === enpUserId || invite.inviteeUserId === clientUserId)
			) {
				/**
				 * Invite resolved to the booking client/ENP account. Those identities are already
				 * represented (or intentionally excluded on witness-only child rooms) — do not also
				 * count a pending-email slot or the invite will falsely exhaust a 2-person cap.
				 */
				continue
			}
			if (invite.inviteeUserId) {
				slots.add(invite.inviteeUserId)
				continue
			}
			const email = invite.inviteeEmail?.trim().toLowerCase()
			if (email) slots.add(`pending:${email}`)
		}

		return slots.size
	}

	/**
	 * Shared REN meetings include the booking client. Split child meetings do not —
	 * each child room is ENP + that schedule's signer (client meeting needs no guest invite;
	 * witness meetings invite the witness only).
	 */
	private appointmentCountsClientTowardSignerCap(args: {
		sessionSignerRoles?: string[] | null
		sessionSignerSlots?: Array<{ role: string }> | null
		parentAppointmentId?: string | null
		intendedRole?: SessionGuestIntendedRole | null
	}): boolean {
		if (args.parentAppointmentId) return false

		const roles = Array.isArray(args.sessionSignerRoles) ? args.sessionSignerRoles : []
		const slotRoles = Array.isArray(args.sessionSignerSlots)
			? args.sessionSignerSlots.map(slot => slot.role)
			: []
		const effective = roles.length > 0 ? roles : slotRoles
		if (effective.includes("principal")) return true
		if (effective.includes("witness") && !effective.includes("principal")) return false
		// Legacy / default shared meeting (often default DB roles ["enp","principal"]).
		return true
	}

	/** Email invite on file for this user that entitles them to the video meeting. */
	private async hasMeetingInviteForUser(
		sessionRoomId: string,
		userId: string,
		apt: typeof appointments.$inferSelect
	): Promise<boolean> {
		return hasMeetingInviteForUser(sessionRoomId, userId, apt.sessionMode)
	}

	/** True when this user's invite on a hybrid room is marked in-person (IEN). */
	private async hasHybridInPersonInviteForUser(
		sessionRoomId: string,
		userId: string
	): Promise<boolean> {
		const emailNorm = await this.loadUserEmailNorm(userId)
		const [invite] = await db
			.select({ appearanceMode: sessionRoomGuestInvites.appearanceMode })
			.from(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
					emailNorm
						? or(
								eq(sessionRoomGuestInvites.inviteeUserId, userId),
								eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
							)
						: eq(sessionRoomGuestInvites.inviteeUserId, userId)
				)
			)
			.limit(1)
		return invite?.appearanceMode === "in_person"
	}

	/** Revokes a pending or accepted email invite (seat reassigned or cleared). */
	async removeGuestInvite(sessionRoomId: string, inviteeEmail: string): Promise<void> {
		const emailNorm = inviteeEmail.trim().toLowerCase()
		const [invite] = await db
			.select({ inviteeUserId: sessionRoomGuestInvites.inviteeUserId })
			.from(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
					eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
				)
			)
			.limit(1)
		if (!invite) return
		await db
			.delete(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
					eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
				)
			)
		if (invite.inviteeUserId) {
			await db
				.delete(sessionRoomGuests)
				.where(
					and(
						eq(sessionRoomGuests.sessionRoomId, sessionRoomId),
						eq(sessionRoomGuests.userId, invite.inviteeUserId)
					)
				)
		}
	}

	private async findGuestInviteForEmail(
		sessionRoomId: string,
		inviteeEmail: string
	): Promise<{
		id: string
		inviteeUserId: string | null
		intendedRole: string | null
		appearanceMode: string | null
	} | null> {
		const emailNorm = inviteeEmail.trim().toLowerCase()
		if (!emailNorm) return null
		const [row] = await db
			.select({
				id: sessionRoomGuestInvites.id,
				inviteeUserId: sessionRoomGuestInvites.inviteeUserId,
				intendedRole: sessionRoomGuestInvites.intendedRole,
				appearanceMode: sessionRoomGuestInvites.appearanceMode,
			})
			.from(sessionRoomGuestInvites)
			.where(
				and(
					eq(sessionRoomGuestInvites.sessionRoomId, sessionRoomId),
					eq(sessionRoomGuestInvites.inviteeEmail, emailNorm)
				)
			)
			.limit(1)
		return row ?? null
	}

	private async assertEnpActiveSessionRoom(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<{ room: typeof sessionRooms.$inferSelect; apt: typeof appointments.$inferSelect }> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [room] = await db
			.select()
			.from(sessionRooms)
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)
		if (!room) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })

		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, room.appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (ctx.userId !== apt.enpUserId) {
			const canSecretaryAct = await secretaryCanActForEnp(ctx.userId, apt.enpUserId)
			if (!canSecretaryAct) {
				throw new ORPCError("FORBIDDEN", {
					message: "Only the assigned ENP or secretary can create a guest invite",
				})
			}
		}
		if (apt.status !== "in_session" || room.endedAt) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Guest invite is only available during an active session",
			})
		}

		return { room, apt }
	}

	private async loadLobbyAppointmentMeta(
		apt: typeof appointments.$inferSelect
	): Promise<{ appointmentTitle: string; enpName: string }> {
		const names = await this.loadDisplayNames([apt.enpUserId])
		return {
			appointmentTitle: apt.title,
			enpName: names.get(apt.enpUserId) ?? "Electronic Notary Public",
		}
	}

	private async verifyGuestInvite(
		room: typeof sessionRooms.$inferSelect,
		plaintext: string
	): Promise<"ok" | "invalid" | "expired"> {
		const hash = sha256Hex(plaintext)
		const stored = room.guestInviteTokenHash
		const exp = room.guestInviteExpiresAt
		if (!stored || !exp) return "invalid"
		if (exp.getTime() < Date.now()) return "expired"
		const a = Buffer.from(stored, "hex")
		const b = Buffer.from(hash, "hex")
		if (a.length !== b.length || !timingSafeEqual(a, b)) return "invalid"
		return "ok"
	}

	private async assertAppointmentLivenessOk(
		userId: string,
		appointmentId: string,
		options: { mode: "daily" | "appointment" } = { mode: "daily" }
	): Promise<{ ok: true } | { ok: false; detail: string }> {
		if (await isDevSessionLivenessBypass(userId)) {
			return { ok: true }
		}

		if (options.mode === "daily") {
			if (!(await isDailyLivenessModuleEnabled())) {
				return { ok: true }
			}
			const today = manilaCalendarDate()
			const [passed] = await db
				.select({ id: dailyLivenessValidations.id })
				.from(dailyLivenessValidations)
				.where(
					and(
						eq(dailyLivenessValidations.userId, userId),
						eq(dailyLivenessValidations.validForDate, today),
						eq(dailyLivenessValidations.status, "pass")
					)
				)
				.limit(1)

			if (!passed) {
				return {
					ok: false,
					detail: "Complete today's liveness check in the session lobby before joining.",
				}
			}
			return { ok: true }
		}

		const [passed] = await db
			.select({ id: livenessValidations.id })
			.from(livenessValidations)
			.where(
				and(
					eq(livenessValidations.userId, userId),
					eq(livenessValidations.appointmentId, appointmentId),
					eq(livenessValidations.status, "pass")
				)
			)
			.limit(1)

		if (!passed) {
			return {
				ok: false,
				detail: "Complete the session liveness check in the lobby before joining the meeting.",
			}
		}
		return { ok: true }
	}

	private assertAppointmentParty(ctx: QlegalSessionContext, apt: typeof appointments.$inferSelect) {
		const ok = ctx.userId === apt.clientUserId || ctx.userId === apt.enpUserId
		if (!ok) throw new ORPCError("FORBIDDEN", { message: "You cannot access this session" })
	}

	/** Returns the room's appointment once the caller is allowed in. */
	private async assertSessionChatAccess(
		ctx: QlegalSessionContext | null,
		sessionRoomId: string
	): Promise<typeof appointments.$inferSelect> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

		const [row] = await db
			.select({ room: sessionRooms, apt: appointments })
			.from(sessionRooms)
			.innerJoin(appointments, eq(appointments.id, sessionRooms.appointmentId))
			.where(eq(sessionRooms.id, sessionRoomId))
			.limit(1)

		if (!row) throw new ORPCError("NOT_FOUND", { message: "Session room not found" })
		if (row.apt.status !== "in_session") {
			throw new ORPCError("FORBIDDEN", {
				message: "Chat is only available during an active session",
			})
		}

		const isParty = ctx.userId === row.apt.clientUserId || ctx.userId === row.apt.enpUserId
		if (isParty) return row.apt

		const [guest] = await db
			.select({ one: sessionRoomGuests.userId })
			.from(sessionRoomGuests)
			.where(
				and(
					eq(sessionRoomGuests.sessionRoomId, sessionRoomId),
					eq(sessionRoomGuests.userId, ctx.userId)
				)
			)
			.limit(1)

		if (!guest) throw new ORPCError("FORBIDDEN", { message: "You cannot access this session chat" })
		return row.apt
	}

	private async loadDisplayName(userId: string): Promise<string> {
		const map = await this.loadDisplayNames([userId])
		return map.get(userId) ?? "Participant"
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
					prefix: enpProfiles.prefix,
					firstName: enpProfiles.firstName,
					lastName: enpProfiles.lastName,
					suffix: enpProfiles.suffix,
				})
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, userIds)),
			db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds)),
		])

		for (const c of cRows) {
			map.set(c.userId, `${c.firstName} ${c.lastName}`.trim())
		}
		for (const e of eRows) {
			const parts = [e.prefix, e.firstName, e.lastName, e.suffix].filter(Boolean)
			map.set(e.userId, parts.join(" ").trim() || "ENP")
		}
		for (const u of uRows) {
			if (!map.has(u.id) && u.name) map.set(u.id, u.name)
		}
		for (const id of userIds) {
			if (!map.has(id)) map.set(id, "User")
		}
		return map
	}

	private async shapeMany(
		rows: Array<
			{ appointment: typeof appointments.$inferSelect } & typeof sessionRooms.$inferSelect
		>
	): Promise<NotarialSession[]> {
		if (!rows.length) return []

		const appointmentIds = rows.map(r => r.appointmentId)
		const docRows =
			appointmentIds.length === 0
				? []
				: await db
						.select({
							appointmentId: appointmentDocuments.appointmentId,
							fileObjectId: appointmentDocuments.fileObjectId,
						})
						.from(appointmentDocuments)
						.where(inArray(appointmentDocuments.appointmentId, appointmentIds))

		const docMap = new Map<string, string[]>()
		for (const d of docRows) {
			const list = docMap.get(d.appointmentId) ?? []
			list.push(d.fileObjectId)
			docMap.set(d.appointmentId, list)
		}

		const clientIds = [...new Set(rows.map(r => r.appointment.clientUserId))]
		const clientNames = await this.loadDisplayNames(clientIds)

		return rows.map(r => {
			const apt = r.appointment
			const status = mapSessionStatus(r, apt.status)
			return {
				id: r.id,
				appointmentId: apt.id,
				livekitRoomName: r.livekitRoomName,
				enpId: apt.enpUserId,
				clientId: apt.clientUserId,
				clientName: clientNames.get(apt.clientUserId) ?? "Client",
				status,
				startedAt: r.startedAt.toISOString(),
				endedAt: r.endedAt ? r.endedAt.toISOString() : null,
				recordingUrl: null,
				documentIds: docMap.get(apt.id) ?? [],
				notes: null,
				createdAt: r.createdAt,
				updatedAt: r.updatedAt,
			}
		})
	}

	/** ENP extends the scheduled in-person (or hybrid IEN) session window without Qredit billing. */
	async extendIenSessionDuration(
		ctx: QlegalSessionContext | null,
		input: ExtendIenSessionDurationInput
	): Promise<ExtendIenSessionDurationOutput> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				sessionMode: appointments.sessionMode,
				status: appointments.status,
				durationMinutes: appointments.durationMinutes,
				appointmentPurpose: appointments.appointmentPurpose,
			})
			.from(appointments)
			.where(eq(appointments.id, input.appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (ctx.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", { message: "Only the notary can extend session time" })
		}
		if (apt.sessionMode !== "in_person" && apt.sessionMode !== "hybrid") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session time can only be extended for in-person or hybrid appointments",
			})
		}
		if (apt.status !== "confirmed" && apt.status !== "in_session") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Session time can be extended only while the appointment is confirmed or in session",
			})
		}
		if ((apt.appointmentPurpose ?? "notarization") === "consultation") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Consultation duration cannot be extended from the meeting room",
			})
		}

		const previousDurationMinutes = Math.max(1, apt.durationMinutes)
		const additionalMinutes = input.additionalMinutes ?? 30
		const durationMinutes = Math.min(
			previousDurationMinutes + additionalMinutes,
			IEN_SESSION_DURATION_CAP_MINUTES
		)
		if (durationMinutes === previousDurationMinutes) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Session duration is already at the ${IEN_SESSION_DURATION_CAP_MINUTES}-minute maximum`,
			})
		}

		const now = new Date()
		await db
			.update(appointments)
			.set({ durationMinutes, updatedAt: now })
			.where(eq(appointments.id, apt.id))

		return {
			appointmentId: apt.id,
			durationMinutes,
			previousDurationMinutes,
		}
	}

	/** ENP adds another time block. Without confirm, this only reads the timer. */
	async syncMeetingTimeBlock(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		opts?: {
			confirmExtension?: boolean
			confirmCashReceived?: boolean
			externalPayment?: ExternalPaymentDetails
		}
	) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const confirmExtension = opts?.confirmExtension === true
		const confirmCashReceived = opts?.confirmCashReceived === true

		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
				sessionMode: appointments.sessionMode,
				bookingPaymentMethod: appointments.bookingPaymentMethod,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })

		const isParty = ctx.userId === apt.enpUserId || ctx.userId === apt.clientUserId
		if (!isParty) {
			const [guest] = await db
				.select({ userId: sessionRoomGuests.userId })
				.from(sessionRoomGuests)
				.innerJoin(sessionRooms, eq(sessionRooms.id, sessionRoomGuests.sessionRoomId))
				.where(
					and(
						eq(sessionRooms.appointmentId, appointmentId),
						eq(sessionRoomGuests.userId, ctx.userId)
					)
				)
				.limit(1)
			if (!guest) {
				throw new ORPCError("FORBIDDEN", { message: "Not a participant of this meeting" })
			}
		}

		if (apt.sessionMode === "in_person") {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: "Meeting time tokens apply to remote sessions only",
			})
		}
		if ((confirmExtension || confirmCashReceived) && ctx.userId !== apt.enpUserId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can extend meeting time",
			})
		}

		if (confirmCashReceived) {
			if (apt.bookingPaymentMethod !== "cash" && apt.bookingPaymentMethod !== "billed") {
				await this.appointments.confirmRenExtensionCashPayment(ctx, appointmentId)
				const read = await this.tokens.syncMeetingTimeBlocks(appointmentId)
				return {
					...read,
					charged: true,
					blocksJustCharged: Math.max(1, read.blocksJustCharged),
					tokensCharged: Math.max(1, read.tokensCharged),
					nextBlockWillChargeTokens: Math.max(1, read.nextBlockWillChargeTokens),
					message: read.message ?? "Extra meeting time confirmed.",
				}
			}
			const granted = await this.tokens.grantPendingRenMeetingExtension(appointmentId)
			if (!granted) {
				throw new ORPCError("BAD_REQUEST", {
					message: "There is no unpaid extra meeting time to confirm",
				})
			}
			const notice = confirmedExtensionAnnouncement({
				blocksJustCharged: granted.blocksJustCharged,
				payer: granted.payer,
				addedMinutes: granted.addedMinutes,
				clientFeePhp: granted.clientFeePhp,
			})
			if (notice.emit) {
				await emitSessionMeetingTimeBlock(this.events, {
					sessionRoomId: granted.sessionRoomId,
					clientUserId: apt.clientUserId,
					enpUserId: apt.enpUserId,
					payload: {
						sessionRoomId: granted.sessionRoomId,
						appointmentId,
						meetingEndsAt: granted.meetingEndsAt,
						timeBlocksCharged: granted.blocksChargedTotal,
						blocksJustCharged: granted.blocksJustCharged,
						tokensCharged: granted.tokensCharged,
						nextBlockWillChargeTokens: granted.tokensCharged,
						message: notice.message,
						payer: notice.payer,
						addedMinutes: notice.addedMinutes,
						clientFeePhp: notice.clientFeePhp,
						availableTokens: granted.availableTokens,
						tokenDebt: granted.tokenDebt,
					},
				})
			}
			return {
				charged: true,
				blocksChargedTotal: granted.blocksChargedTotal,
				blocksJustCharged: 1,
				tokensCharged: granted.tokensCharged,
				meetingEndsAt: granted.meetingEndsAt,
				nextBlockWillChargeTokens: granted.tokensCharged,
				message: granted.message,
				availableTokens: granted.availableTokens,
				tokenDebt: granted.tokenDebt,
				sessionRoomId: granted.sessionRoomId,
			}
		}

		if (confirmExtension && opts?.externalPayment) {
			await this.appointments.saveEnpExternalPaymentDetails(apt.enpUserId, opts.externalPayment)
		}

		const result = await this.tokens.syncMeetingTimeBlocks(appointmentId, { confirmExtension })
		if (confirmExtension && result.sessionRoomId && result.meetingEndsAt) {
			const notice = confirmedExtensionAnnouncement({
				blocksJustCharged: result.blocksJustCharged,
				payer: result.payer ?? "client",
				addedMinutes: result.addedMinutes ?? 30,
				clientFeePhp: result.clientFeePhp ?? 0,
			})
			if (notice.emit) {
				await emitSessionMeetingTimeBlock(this.events, {
					sessionRoomId: result.sessionRoomId,
					clientUserId: apt.clientUserId,
					enpUserId: apt.enpUserId,
					payload: {
						sessionRoomId: result.sessionRoomId,
						appointmentId,
						meetingEndsAt: result.meetingEndsAt,
						timeBlocksCharged: result.blocksChargedTotal,
						blocksJustCharged: result.blocksJustCharged,
						tokensCharged: result.tokensCharged,
						nextBlockWillChargeTokens: result.nextBlockWillChargeTokens,
						message: notice.message,
						payer: notice.payer,
						addedMinutes: notice.addedMinutes,
						clientFeePhp: notice.clientFeePhp,
						availableTokens: result.availableTokens,
						tokenDebt: result.tokenDebt,
					},
				})
			}
		}
		if (confirmExtension) {
			const payment = { appointmentId, status: "refresh" as const }
			this.events.emitToUser(apt.clientUserId, "appointments:payment-updated", payment)
			this.events.emitToUser(apt.enpUserId, "appointments:payment-updated", payment)
		}
		return result
	}

	async readUnfinishedExtensionChoice(ctx: QlegalSessionContext | null, appointmentId: string) {
		await this.assertMeetingParty(ctx, appointmentId)
		return this.tokens.readUnfinishedExtensionChoice(appointmentId)
	}

	async createClientExtensionRequest(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		idempotencyKey: string
	) {
		const apt = await this.assertMeetingParty(ctx, appointmentId)
		if (
			!ctx?.userId ||
			!authorizeExtensionAction({
				action: "request",
				userId: ctx.userId,
				clientUserId: apt.clientUserId,
				enpUserId: apt.enpUserId,
			}).ok
		) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the client can request more meeting time",
			})
		}
		const result = await this.tokens.createClientExtensionRequest({
			appointmentId,
			actorUserId: apt.clientUserId,
			idempotencyKey,
		})
		this.notifyExtensionParties(apt, appointmentId)
		return result
	}

	async rejectClientExtensionRequest(ctx: QlegalSessionContext | null, appointmentId: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const apt = await this.assertMeetingParty(ctx, appointmentId)
		if (
			!authorizeExtensionAction({
				action: "reject",
				userId: ctx.userId,
				clientUserId: apt.clientUserId,
				enpUserId: apt.enpUserId,
			}).ok
		) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can reject an extension request",
			})
		}
		const result = await this.tokens.rejectClientExtensionRequest({
			appointmentId,
			actorUserId: ctx.userId,
		})
		this.notifyExtensionParties(apt, appointmentId)
		return result
	}

	/** ENP Extend at timer zero. Does not change the two-minute decision timeout. */
	async approveUnfinishedClientExtension(ctx: QlegalSessionContext | null, appointmentId: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const apt = await this.assertMeetingParty(ctx, appointmentId)
		if (
			!authorizeExtensionAction({
				action: "approve",
				userId: ctx.userId,
				clientUserId: apt.clientUserId,
				enpUserId: apt.enpUserId,
			}).ok
		) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can extend meeting time",
			})
		}
		const result = await this.tokens.approveUnfinishedClientExtension({
			appointmentId,
			actorUserId: ctx.userId,
		})
		if (!result.replayed && result.charged && result.sessionRoomId && result.meetingEndsAt) {
			const notice = confirmedExtensionAnnouncement({
				blocksJustCharged: result.blocksJustCharged,
				payer: "client",
				addedMinutes: 30,
				clientFeePhp: result.clientFeePhp,
			})
			if (notice.emit) {
				await emitSessionMeetingTimeBlock(this.events, {
					sessionRoomId: result.sessionRoomId,
					clientUserId: apt.clientUserId,
					enpUserId: apt.enpUserId,
					payload: {
						sessionRoomId: result.sessionRoomId,
						appointmentId,
						meetingEndsAt: result.meetingEndsAt,
						timeBlocksCharged: result.blocksChargedTotal,
						blocksJustCharged: result.blocksJustCharged,
						tokensCharged: result.tokensCharged,
						nextBlockWillChargeTokens: result.tokensCharged,
						message: notice.message,
						payer: notice.payer,
						addedMinutes: notice.addedMinutes,
						clientFeePhp: notice.clientFeePhp,
					},
				})
			}
		}
		if (!result.replayed && result.waitingForPayment) {
			this.notifyExtensionParties(apt, appointmentId)
		}
		return result
	}

	private notifyExtensionParties(
		apt: { clientUserId: string; enpUserId: string },
		appointmentId: string
	) {
		const payment = { appointmentId, status: "refresh" as const }
		this.events.emitToUser(apt.clientUserId, "appointments:payment-updated", payment)
		if (apt.enpUserId !== apt.clientUserId) {
			this.events.emitToUser(apt.enpUserId, "appointments:payment-updated", payment)
		}
	}

	private async assertMeetingParty(ctx: QlegalSessionContext | null, appointmentId: string) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (
			!authorizeExtensionAction({
				action: "read",
				userId: ctx.userId,
				clientUserId: apt.clientUserId,
				enpUserId: apt.enpUserId,
			}).ok
		) {
			throw new ORPCError("FORBIDDEN", { message: "Not a participant of this meeting" })
		}
		return apt
	}

	/** ENP covers the extension. Client is charged ₱0. One Qredit is debited when time is added. */
	async grantEnpFaultMeetingExtension(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: { reason: string; idempotencyKey: string }
	) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const apt = await this.requireAssignedEnpForExtension(ctx, appointmentId)
		const result = await this.tokens.grantEnpFaultMeetingExtension({
			appointmentId,
			actorUserId: ctx.userId,
			reason: input.reason,
			idempotencyKey: input.idempotencyKey,
		})
		await this.emitEnpFaultMeetingTimeBlock(apt, appointmentId, result)
		return result
	}

	/**
	 * Cancel an unpaid Client-pays wait and grant the block as ENP-covers
	 * (₱0 client / 1 Qredit). Same announcement path as a direct ENP-fault grant.
	 */
	async switchPendingExtensionToEnpFault(
		ctx: QlegalSessionContext | null,
		appointmentId: string,
		input: { reason: string; idempotencyKey: string }
	) {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		const apt = await this.requireAssignedEnpForExtension(ctx, appointmentId)
		const result = await this.tokens.switchPendingExtensionToEnpFault({
			appointmentId,
			actorUserId: ctx.userId,
			reason: input.reason,
			idempotencyKey: input.idempotencyKey,
		})
		await this.emitEnpFaultMeetingTimeBlock(apt, appointmentId, result)
		return result
	}

	private async requireAssignedEnpForExtension(
		ctx: QlegalSessionContext,
		appointmentId: string
	): Promise<{
		id: string
		enpUserId: string
		clientUserId: string
	}> {
		const [apt] = await db
			.select({
				id: appointments.id,
				enpUserId: appointments.enpUserId,
				clientUserId: appointments.clientUserId,
			})
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) throw new ORPCError("NOT_FOUND", { message: "Appointment not found" })
		if (
			!authorizeExtensionAction({
				action: "enp_fault",
				userId: ctx.userId,
				clientUserId: apt.clientUserId,
				enpUserId: apt.enpUserId,
			}).ok
		) {
			throw new ORPCError("FORBIDDEN", {
				message: "Only the assigned ENP can cover an extension",
			})
		}
		return apt
	}

	private async emitEnpFaultMeetingTimeBlock(
		apt: { clientUserId: string; enpUserId: string },
		appointmentId: string,
		result: {
			replayed: boolean
			blocksJustCharged: number
			blocksChargedTotal: number
			tokensCharged: number
			meetingEndsAt: string | null
			nextBlockWillChargeTokens: number
			availableTokens: number
			tokenDebt: number
			sessionRoomId: string | null
		}
	): Promise<void> {
		if (result.replayed || !result.sessionRoomId || !result.meetingEndsAt) return
		const notice = confirmedExtensionAnnouncement({
			blocksJustCharged: result.blocksJustCharged,
			replayed: result.replayed,
			payer: "enp",
			addedMinutes: 30,
			clientFeePhp: 0,
		})
		if (!notice.emit) return
		await emitSessionMeetingTimeBlock(this.events, {
			sessionRoomId: result.sessionRoomId,
			clientUserId: apt.clientUserId,
			enpUserId: apt.enpUserId,
			payload: {
				sessionRoomId: result.sessionRoomId,
				appointmentId,
				meetingEndsAt: result.meetingEndsAt,
				timeBlocksCharged: result.blocksChargedTotal,
				blocksJustCharged: result.blocksJustCharged,
				tokensCharged: result.tokensCharged,
				nextBlockWillChargeTokens: result.nextBlockWillChargeTokens,
				message: notice.message,
				payer: notice.payer,
				addedMinutes: notice.addedMinutes,
				clientFeePhp: notice.clientFeePhp,
				availableTokens: result.availableTokens,
				tokenDebt: result.tokenDebt,
			},
		})
	}
}

async function emitSessionMeetingTimeBlock(
	events: EventsService,
	input: {
		sessionRoomId: string
		clientUserId: string
		enpUserId: string
		payload: Record<string, unknown>
	}
) {
	const guests = await db
		.select({ userId: sessionRoomGuests.userId })
		.from(sessionRoomGuests)
		.where(eq(sessionRoomGuests.sessionRoomId, input.sessionRoomId))
	const guestPayload = guestMeetingTimeBlockPayload(input.payload)
	const partyIds = new Set([input.clientUserId, input.enpUserId])
	for (const userId of meetingTimeRecipientIds(
		input.clientUserId,
		input.enpUserId,
		guests.map(guest => guest.userId)
	)) {
		events.emitToUser(
			userId,
			"session:meeting-time-block",
			partyIds.has(userId) ? input.payload : guestPayload
		)
	}
}
