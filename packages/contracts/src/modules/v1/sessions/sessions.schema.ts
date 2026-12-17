import { z } from "zod"

import {
	AttestationPrincipalCapacityEnum,
	SigningModeEnum,
} from "../ien-attestation/ien-attestation.schema.js"
import { QuicksignStatusEnum, SessionStatusEnum } from "../shared/enums.js"
import { ExternalPaymentDetailsSchema } from "../shared/external-payment.schema.js"
import { TimestampFields } from "../shared/schemas.js"

export const SessionParticipantRoleSchema = z.enum(["enp", "client", "guest_signer"])

export const NotarialSessionSchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	livekitRoomName: z.string(),
	enpId: z.string(),
	clientId: z.string(),
	clientName: z.string(),
	status: SessionStatusEnum,
	startedAt: z.string().nullable(),
	endedAt: z.string().nullable(),
	recordingUrl: z.string().nullable(),
	documentIds: z.array(z.string()),
	notes: z.string().nullable(),
	...TimestampFields,
})

export const SessionIdSchema = z.object({
	id: z.coerce.string(),
})

export const UpdateSessionStatusSchema = z.object({
	id: z.coerce.string(),
	status: SessionStatusEnum,
	notes: z.string().optional(),
})

export const SessionGuestIntendedRoleSchema = z.enum(["principal", "witness"])
export const SignerAppearanceModeEnum = z.enum(["in_person", "remote"])

export const LobbyCheckInputSchema = z.object({
	appointmentId: z.string().uuid(),
	guestInviteToken: z.string().min(8).optional(),
})

export const LobbyCheckResultSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("unauthenticated") }),
	z.object({ kind: z.literal("not_found") }),
	z.object({ kind: z.literal("forbidden") }),
	z.object({
		kind: z.literal("wrong_status"),
		status: z.string(),
		/** ISO time this meeting is scheduled for (confirmed, not started yet). */
		scheduledAt: z.string().nullable().optional(),
		/** ISO time the ENP / client may start the meeting (scheduledAt − lead minutes). */
		opensAt: z.string().nullable().optional(),
	}),
	/** Meeting is live, but this signer's own scheduled slot has not opened yet. */
	z.object({
		kind: z.literal("signer_slot_not_open"),
		scheduledAt: z.string(),
		opensAt: z.string(),
	}),
	z.object({ kind: z.literal("session_ended") }),
	z.object({ kind: z.literal("identity_required"), detail: z.string() }),
	z.object({ kind: z.literal("guest_invite_invalid") }),
	z.object({ kind: z.literal("guest_invite_expired") }),
	/**
	 * A valid guest invite link opened by a signed-in account that is not an invitee of this
	 * meeting. The visitor must sign out and use the invited email; they are never seated.
	 */
	z.object({
		kind: z.literal("guest_invite_wrong_account"),
		/** Masked invited address (e.g. `j***@gmail.com`) when the server can tell which invite. */
		invitedEmailMasked: z.string().optional(),
		/** The invited address already has an account (sign in) rather than needing sign-up. */
		inviteeHasAccount: z.boolean(),
	}),
	/** The invited email's seat was already accepted by (bound to) a different account. */
	z.object({
		kind: z.literal("guest_invite_bound_to_other_account"),
		invitedEmailMasked: z.string().optional(),
	}),
	/**
	 * Notarization meeting whose assigned ENP no longer has an approved commission certificate
	 * (revoked or under re-review). No one is admitted; consultations never get this.
	 */
	z.object({ kind: z.literal("notarization_unavailable"), detail: z.string() }),
	z.object({
		kind: z.literal("ok"),
		sessionRoomId: z.string(),
		livekitRoomName: z.string(),
		participantRole: SessionParticipantRoleSchema,
		displayName: z.string(),
		appointmentTitle: z.string(),
		enpName: z.string(),
		/** Present for guest_signer lobby checks when the ENP chose a role at invite time. */
		guestIntendedRole: SessionGuestIntendedRoleSchema.optional(),
		/** HyperVerge onboarding completed (successful transaction on file). */
		guestKycComplete: z.boolean().optional(),
		/** Session-scoped liveness passed for this appointment. */
		guestLivenessComplete: z.boolean().optional(),
		/** The ENP or booking client opened a guest invite link; they join from their own lobby. */
		openedGuestInviteLink: z.boolean().optional(),
	}),
])

export const InviteSessionGuestInputSchema = z.object({
	appointmentId: z.string().uuid(),
	recipientEmail: z.string().email(),
	/** Prefills Assign Roles when this guest is added as a document signer. */
	intendedRole: SessionGuestIntendedRoleSchema.optional().default("witness"),
	/** Hybrid sessions: whether this guest appears in person or on video. */
	appearanceMode: SignerAppearanceModeEnum.optional(),
	sendEmail: z.boolean().default(true),
})

export const InviteSessionGuestOutputSchema = z.object({
	guestInviteToken: z.string(),
	expiresAt: z.string(),
	/** Meeting join URL (REN / hybrid remote) or IEN signing URL (hybrid in-person). */
	joinMeetingUrl: z.string().url(),
	/** How the invitee should use the link. */
	inviteKind: z.enum(["meeting", "signing"]).default("meeting"),
})

/**
 * Correct a mistyped session guest invite before they join (appointment seat,
 * not a document signing slot). Keeps the role/appearance and resends the link.
 */
export const CorrectSessionGuestInviteEmailInputSchema = z.object({
	appointmentId: z.string().uuid(),
	/** Current invite address (normalized comparison is case-insensitive). */
	currentEmail: z.string().email(),
	newEmail: z.string().email(),
	reason: z.string().trim().min(1).max(500).optional(),
	sendEmail: z.boolean().default(true),
})

export const CorrectSessionGuestInviteEmailOutputSchema = InviteSessionGuestOutputSchema.extend({
	previousEmail: z.string().email(),
	newEmail: z.string().email(),
})

export const HybridSignerSetupInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

/** One quoted non-ENP signer seat on a paid hybrid appointment. */
export const HybridSignerSetupSlotSchema = z.object({
	role: SessionGuestIntendedRoleSchema,
	/** The booking client's own principal seat (no email invite needed). */
	isBookingClient: z.boolean(),
	email: z.string().nullable(),
	/** Null until the ENP sets IEN or REN for this invited guest. */
	appearanceMode: SignerAppearanceModeEnum.nullable(),
	/** When the signing or meeting link was last emailed for this seat. */
	invitedAt: z.string().nullable(),
	/** Legal name entered at document upload, when known. */
	name: z.string().nullable().optional().default(null),
	/** Signing capacity entered at document upload, when known. */
	principalCapacity: AttestationPrincipalCapacityEnum.nullable().optional().default(null),
	/** Upload signing status when this party already signed or still needs to. */
	signingStatus: z.enum(["pre_signed", "to_sign"]).nullable().optional().default(null),
	/** False when this party already signed and does not attend the session. */
	attendsSession: z.boolean().optional().default(true),
})

export const HybridSignerSetupSchema = z.object({
	appointmentId: z.string(),
	/** Locked once the session starts. */
	editable: z.boolean(),
	/** True once the ENP confirmed plotting is done; modes can no longer change. */
	locked: z.boolean().default(false),
	viewerRole: z.enum(["client", "enp"]),
	/**
	 * True when the participants were set on the quote (hybrid review) and invited at payment.
	 * Guests are then read-only; only the booking client's own mode can still change.
	 */
	reviewManaged: z.boolean().default(false),
	slots: z.array(HybridSignerSetupSlotSchema),
})

export const UpdateInSessionSignerAppearanceInputSchema = z.object({
	appointmentId: z.string().uuid(),
	signerUserId: z.string().min(1),
	appearanceMode: SignerAppearanceModeEnum,
})

export const AppointmentSessionModeEnum = z.enum(["remote", "in_person", "hybrid"])

export const UpdateInSessionSignerAppearanceOutputSchema = z.object({
	appointmentId: z.string().uuid(),
	signerUserId: z.string().min(1),
	appearanceMode: SignerAppearanceModeEnum,
	sessionMode: AppointmentSessionModeEnum,
})

export const ExtendIenSessionDurationInputSchema = z.object({
	appointmentId: z.string().uuid(),
	additionalMinutes: z.number().int().positive().max(180).default(30),
})

export const ExtendIenSessionDurationOutputSchema = z.object({
	appointmentId: z.string().uuid(),
	durationMinutes: z.number().int().positive(),
	previousDurationMinutes: z.number().int().positive(),
})

export const SaveHybridSignerSetupInputSchema = z.object({
	appointmentId: z.string().uuid(),
	/** Booking client's own choice (client) or override (ENP). */
	clientAppearanceMode: SignerAppearanceModeEnum.optional(),
	/**
	 * Additional principals/witnesses; omitted seats stay unassigned and can be filled later.
	 * Only the ENP sets each guest's `appearanceMode`; the ENP always joins by video (REN).
	 */
	guests: z.array(
		z.object({
			role: SessionGuestIntendedRoleSchema,
			email: z.string().email(),
			appearanceMode: SignerAppearanceModeEnum.optional(),
		})
	),
})

export const IssueJoinTokenInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

export const SessionLivenessAppointmentInputSchema = z.object({
	appointmentId: z.string().uuid(),
	guestInviteToken: z.string().min(8).optional(),
	/** When set to `admin`, post-liveness redirect returns to `/admin/appointments/{id}/lobby`. */
	returnShell: z.enum(["site", "admin"]).optional(),
	/** Relative app path to return to after hosted liveness, used by non-appointment lobbies. */
	returnPath: z.string().startsWith("/").optional(),
})

export const StartHostedLivenessResponseSchema = z.object({
	/** Null when liveness is already satisfied without a HyperVerge redirect (e.g. hearing host). */
	redirectUrl: z.string().url().nullable(),
	transactionId: z.string().min(1),
	workflowId: z.string().min(1),
	/** True when the server recorded a pass without opening HyperVerge. */
	alreadyVerified: z.boolean().optional(),
})

export const LivenessDecisionSchema = z.object({
	isLive: z.boolean(),
	actionPassed: z.boolean(),
	isApproved: z.boolean(),
	message: z.string(),
	qualityIssues: z.array(z.string()),
	liveFaceValue: z.enum(["yes", "no", "unknown"]),
	summaryAction: z.enum(["pass", "fail", "unknown"]),
})

export const SessionLivenessStatusSchema = z.object({
	isVerified: z.boolean(),
	verifiedAt: z.string().nullable(),
	transactionId: z.string().nullable(),
	/**
	 * Latest HyperVerge decision for this appointment (pass or fail).
	 * Optional/null when no completed attempt, or when an older API omits the field.
	 */
	decision: LivenessDecisionSchema.nullish(),
})

export const CompleteSessionLivenessInputSchema = z.object({
	appointmentId: z.string().uuid(),
	transactionId: z.string().min(1),
	guestInviteToken: z.string().min(8).optional(),
})

export const CompleteSessionLivenessResponseSchema = z.object({
	transactionId: z.string(),
	/** PENDING while waiting for HyperVerge Results webhook + Logs enrich. */
	status: z.enum(["VERIFIED", "REJECTED", "PENDING"]),
	decision: LivenessDecisionSchema.nullable(),
})

/** Once-per-calendar-day (Asia/Manila) liveness for ENP / client profiles. */
export const StartDailyLivenessInputSchema = z.object({
	returnPath: z.string().startsWith("/").optional(),
})

export const CompleteDailyLivenessInputSchema = z.object({
	transactionId: z.string().min(1),
})

export const JoinTokenPayloadSchema = z.object({
	token: z.string(),
	livekitUrl: z.string(),
	livekitRoomName: z.string(),
	sessionRoomId: z.string(),
	participantRole: SessionParticipantRoleSchema,
	displayName: z.string(),
	/** When set, all participants share the same REN session time limit. */
	meetingEndsAt: z.string().datetime().nullable().optional(),
	/**
	 * When set, the ENP has left mid-session and the meeting timer is frozen at this instant
	 * until they rejoin (`meetingEndsAt` is then extended by the pause duration).
	 */
	meetingPausedAt: z.string().datetime().nullable().optional(),
	/** When the ENP started the LiveKit session (`session_rooms.started_at`). */
	sessionStartedAt: z.string().datetime().nullable().optional(),
	/** Minutes after session start before ENP may cancel as client no-show. */
	clientNoShowGraceMinutes: z.number().int().positive().optional(),
	/** Minutes after session start before client may cancel as ENP no-show. */
	enpNoShowGraceMinutes: z.number().int().positive().optional(),
	/**
	 * The uploader ticked "I'm not a signer" on every document: the booking client is not
	 * required to join, so the ENP sees no client no-show UI.
	 */
	uploaderRequesterOnly: z.boolean().optional(),
})

export const IssueGuestJoinTokenInputSchema = z.object({
	appointmentId: z.string().uuid(),
	/** Optional when the signed-in user already has a guest invite on file for this appointment. */
	guestInviteToken: z.string().min(8).optional(),
})

export const EnableGuestSignerOutputSchema = z.object({
	guestInviteToken: z.string(),
	expiresAt: z.string(),
})

export const SessionChatMessageSchema = z.object({
	id: z.string(),
	sessionRoomId: z.string(),
	senderUserId: z.string(),
	senderName: z.string(),
	body: z.string(),
	createdAt: z.string(),
})

export const SessionRecordingNoticeSchema = z.object({
	sessionRoomId: z.string().uuid(),
	status: z.enum(["started", "acknowledged", "stopped"]),
	senderUserId: z.string().optional(),
	senderRole: z.enum(["enp", "client", "guest_signer"]).optional(),
	senderDisplayName: z.string().optional(),
	startedAt: z.string().datetime().optional(),
})

export const SendSessionChatInputSchema = z.object({
	id: z.coerce.string(),
	body: z.string().min(1).max(4000),
})

export const StartSessionRecordingResultSchema = z.object({
	recordingActive: z.boolean(),
	reason: z
		.enum([
			"started",
			"already_active",
			"not_configured",
			"ended",
			"finalized",
			"failed",
			"finalizing",
			"skipped",
		])
		.optional(),
	message: z.string().nullable().optional(),
	recordingStartedAt: z.string().datetime().nullable().optional(),
	/**
	 * The room's current meeting run (same numbering as `MeetingRecording.sessionRun`, 1 = first
	 * meeting). After a reschedule it is higher than every saved recording's run, which is how the
	 * panel places the live row in a new meeting instead of the last saved one.
	 */
	sessionRun: z.number().int().positive().nullable().optional(),
})

export const StopSessionRecordingResultSchema = z.object({
	recordingActive: z.boolean(),
	fileObjectId: z.string().nullable(),
})

export const SessionMeetingPauseStateSchema = z.object({
	sessionRoomId: z.string(),
	paused: z.boolean(),
	pausedAt: z.string().datetime().nullable(),
	pausedByUserId: z.string().nullable(),
	/** Current meeting end; after resume this includes pause time added back. */
	meetingEndsAt: z.string().datetime().nullable().optional(),
})

/** ENP: read the REN timer, or ask for another 30-minute block. */
export const SyncMeetingTimeBlockInputSchema = z.object({
	appointmentId: z.string().min(1),
	/**
	 * When true, add another 30 minutes now and charge the ENP 1 Qredit.
	 * A positive quote records ₱50 for audit. The client pays that outside the meeting.
	 * A ₱0 quote records no client fee.
	 */
	confirmExtension: z.boolean().optional(),
	/** Legacy: confirm an extension that was left waiting. New extensions are recorded on confirmExtension. */
	confirmCashReceived: z.boolean().optional(),
	/** Optional notary payout details. The extend button does not collect a payment. */
	externalPayment: ExternalPaymentDetailsSchema.optional(),
})

/** ENP covers one REN block. The client is charged ₱0. One Qredit is debited when time is added. */
export const GrantEnpFaultMeetingExtensionInputSchema = z.object({
	appointmentId: z.string().min(1),
	reason: z.string().trim().min(1).max(500),
	idempotencyKey: z
		.string()
		.trim()
		.regex(/^[A-Za-z0-9_-]{8,80}$/),
})

export const GrantEnpFaultMeetingExtensionResultSchema = z.object({
	replayed: z.boolean(),
	charged: z.boolean(),
	blocksChargedTotal: z.number().int().nonnegative(),
	blocksJustCharged: z.number().int().nonnegative(),
	tokensCharged: z.number().int().nonnegative(),
	meetingEndsAt: z.string().datetime().nullable(),
	nextBlockWillChargeTokens: z.number().int().nonnegative(),
	message: z.string().nullable(),
	availableTokens: z.number().int().nonnegative(),
	tokenDebt: z.number().int().nonnegative(),
	sessionRoomId: z.string().nullable(),
})

/**
 * Cancel an unpaid Client-pays extension wait and grant the same block as ENP-covers
 * (₱0 client / 1 Qredit). Same payload shape as {@link GrantEnpFaultMeetingExtensionInputSchema}.
 */
export const SwitchPendingExtensionToEnpFaultInputSchema =
	GrantEnpFaultMeetingExtensionInputSchema

export const SwitchPendingExtensionToEnpFaultResultSchema =
	GrantEnpFaultMeetingExtensionResultSchema

export const UnfinishedExtensionChoiceSchema = z.object({
	choiceRequired: z.boolean(),
	canRequest: z.boolean(),
	canDecide: z.boolean(),
	holdsAutomaticEnd: z.boolean(),
	requestStatus: z.enum(["none", "pending", "approved", "rejected", "granted", "session_ended"]),
	clientFeePhp: z.number().int().nonnegative().nullable(),
	blockMinutes: z.number().int().positive().nullable(),
})

export const CreateClientExtensionRequestSchema = z.object({
	appointmentId: z.string().min(1),
	idempotencyKey: z
		.string()
		.trim()
		.regex(/^[A-Za-z0-9_-]{8,80}$/),
})

export const ClientExtensionRequestResultSchema = z.object({
	replayed: z.boolean(),
	status: z.enum(["pending", "approved", "rejected", "granted", "session_ended"]),
})

export const AppointmentIdSchema = z.object({
	appointmentId: z.string().min(1),
})

export const ApproveUnfinishedExtensionResultSchema = z.object({
	replayed: z.boolean(),
	charged: z.boolean(),
	waitingForPayment: z.boolean(),
	clientFeePhp: z.number().int().nonnegative(),
	blocksChargedTotal: z.number().int().nonnegative(),
	blocksJustCharged: z.number().int().nonnegative(),
	tokensCharged: z.number().int().nonnegative(),
	meetingEndsAt: z.string().datetime().nullable(),
	message: z.string().nullable(),
	sessionRoomId: z.string().nullable(),
})

export const SyncMeetingTimeBlockResultSchema = z.object({
	charged: z.boolean(),
	blocksChargedTotal: z.number().int().nonnegative(),
	blocksJustCharged: z.number().int().nonnegative(),
	tokensCharged: z.number().int().nonnegative(),
	meetingEndsAt: z.string().datetime().nullable(),
	nextBlockWillChargeTokens: z.number().int().nonnegative(),
	message: z.string().nullable(),
	availableTokens: z.number().int().nonnegative(),
	tokenDebt: z.number().int().nonnegative(),
	sessionRoomId: z.string().nullable(),
	payer: z.enum(["client", "enp"]).optional(),
	addedMinutes: z.number().int().positive().optional(),
	clientFeePhp: z.number().int().nonnegative().optional(),
})

export const SessionMeetingTimeBlockWsEventSchema = z.object({
	sessionRoomId: z.string(),
	appointmentId: z.string(),
	meetingEndsAt: z.string().datetime().nullable(),
	timeBlocksCharged: z.number().int().nonnegative(),
	blocksJustCharged: z.number().int().nonnegative(),
	tokensCharged: z.number().int().nonnegative(),
	nextBlockWillChargeTokens: z.number().int().nonnegative(),
	message: z.string().nullable().optional(),
	availableTokens: z.number().int().nonnegative().optional(),
	tokenDebt: z.number().int().nonnegative().optional(),
	payer: z.enum(["client", "enp"]).optional(),
	addedMinutes: z.number().int().positive().optional(),
	clientFeePhp: z.number().int().nonnegative().optional(),
})

export const SessionMeetingPauseNoticeSchema = z.object({
	sessionRoomId: z.string(),
	paused: z.boolean(),
	pausedAt: z.string().datetime().nullable().optional(),
	pausedByUserId: z.string().nullable().optional(),
})

export const MeetingNotarizationTypeSchema = z.enum([
	"ACKNOWLEDGMENT",
	"AFFIRMATION",
	"JURAT",
	"SIGNATURE_WITNESSING",
])

export const UploadMeetingDocumentInputSchema = z.object({
	meetingId: z.string().min(1),
	name: z.string().min(1, "Document name is required").max(255),
	file: z.string().min(1), // base64
	mimeType: z.string().min(1).max(120),
	size: z.number().int().positive(),
	description: z.string().max(2000).optional(),
	notarizationType: MeetingNotarizationTypeSchema,
	fees: z.number().positive(),
})

export const ImportVaultFolderFileSchema = z.object({
	name: z.string().min(1).max(255),
	path: z.string().min(1),
	file: z.string().min(1), // base64
	mimeType: z.string().min(1).max(120),
	size: z.number().int().positive(),
})

export const ImportVaultFolderToMeetingInputSchema = z.object({
	meetingId: z.string().min(1),
	folderId: z.string().min(1),
	notarizationType: MeetingNotarizationTypeSchema,
	description: z.string().max(2000).optional(),
	fees: z.number().positive(),
	files: z.array(ImportVaultFolderFileSchema).max(200),
})

export const MeetingDocumentUploadResultSchema = z.object({
	fileObjectId: z.string(),
	documentName: z.string().optional(),
	notarizationType: MeetingNotarizationTypeSchema.optional(),
	fees: z.number().positive().optional(),
	sizeBytes: z.number().int().positive().optional(),
	quicksignProjectId: z.string().nullable(),
	docoChainProjectUuid: z.string().nullable(),
	docoChain: z.object({
		projectCreated: z.boolean(),
		pendingManual: z.boolean(),
	}),
})

export const ImportFolderSkippedFileSchema = z.object({
	name: z.string(),
	path: z.string(),
	reason: z.string(),
})

export const ImportVaultFolderToMeetingResultSchema = z.object({
	importedCount: z.number().int().nonnegative(),
	skipped: z.array(ImportFolderSkippedFileSchema),
	documents: z.array(MeetingDocumentUploadResultSchema),
	docoChain: z.object({
		projectCreated: z.boolean(),
		pendingManual: z.boolean(),
	}),
})

export const EnsureDocoChainTokenInputSchema = z.object({
	meetingId: z.string().min(1),
})

export const EnsureDocoChainTokenResultSchema = z.object({
	ready: z.boolean(),
})

export const CreateDocoChainProjectInputSchema = z.object({
	documentId: z.string().min(1),
	meetingId: z.string().min(1),
})

export const AddDocoChainProjectSignerInputSchema = z.object({
	documentId: z.string().min(1),
	meetingId: z.string().min(1),
	email: z.string().email(),
	firstName: z.string().min(1),
	lastName: z.string().min(1),
	sequence: z.number().int().positive().default(1),
})

export const GenerateDocoChainSignLinkInputSchema = z.object({
	documentId: z.string().min(1),
	meetingId: z.string().min(1),
	signerEmail: z.string().email(),
})

/** After DocOnChain signing window closes — marks meeting_signature_requests row SIGNED for the current user. */
export const MarkSignedForCurrentUserInputSchema = z.object({
	documentId: z.string().min(1),
	meetingId: z.string().min(1),
})

export const DocoChainSignLinkResultSchema = z.object({
	signLink: z.string().url(),
})

export const MeetingDocumentPlotLinkInputSchema = z.object({
	meetingId: z.string().min(1),
	documentId: z.string().min(1),
})

export const MeetingDocumentPlotLinkResultSchema = z.object({
	plotLink: z.string().min(1),
	projectUuid: z.string().min(1),
})

export const MarkMeetingDocumentPlotCompleteInputSchema = z.object({
	meetingId: z.string().min(1),
	documentId: z.string().min(1),
})

export const MarkMeetingDocumentPlotCompleteResultSchema = z.object({
	ok: z.boolean(),
	plotCompletedAt: z.string(),
})

export const SyncMeetingDocumentPlotStatusResultSchema = z.object({
	plotCompletedAt: z.string().nullable(),
})

export const MarkSignedForCurrentUserResultSchema = z.object({
	ok: z.boolean(),
})

export const ListMeetingSignerParticipantsInputSchema = z.object({
	meetingId: z.string().min(1),
	/** When set, include this document's upload signing status (Presigned badge). */
	documentId: z.string().min(1).optional(),
})

export const MeetingSignerParticipantSchema = z.object({
	userId: z.string(),
	displayName: z.string(),
	email: z.string().email(),
	role: z.enum(["enp", "client", "guest_signer"]),
	/** From invite-time role (principal/witness); used to prefill Assign Roles. */
	intendedSignerRole: SessionGuestIntendedRoleSchema.optional(),
	/** Hybrid sessions: in-person vs remote appearance, from invite or assignment. */
	appearanceMode: SignerAppearanceModeEnum.optional(),
	/** Invited by email but has no account / has not joined yet. Shown in Select Signers, not assignable. */
	pendingJoin: z.boolean().optional(),
	/** From this document's upload signing details when `documentId` was passed. */
	signingStatus: z.enum(["pre_signed", "to_sign"]).optional(),
	signedAt: z.string().nullable().optional(),
	signedLocation: z.string().nullable().optional(),
	/** The uploader listed this person as a signer on this document (REN/IEN, not hybrid). */
	onUploadList: z.boolean().optional(),
	/** Name and role as typed on the upload. */
	uploadName: z.string().nullable().optional(),
	uploadRole: z.enum(["principal", "witness"]).optional(),
	/** This document's upload is "Only me": the uploader is its only signer. */
	documentOnlyMe: z.boolean().optional(),
	/**
	 * Booking client only: they ticked "I'm not a signer" on this document, so Add Signers
	 * leaves them out of the selectable signers.
	 */
	documentUploaderRequesterOnly: z.boolean().optional(),
})

export const ListMeetingDocumentSignersInputSchema = z.object({
	meetingId: z.string().min(1),
	documentId: z.string().min(1),
	/** When true, wait for a DocOnChain status sync before returning (used after the signing tab closes). */
	// GET query params arrive as strings — coerce like other list flags (syncFromRemote, includeDeleted).
	awaitDoconchainSync: z.coerce.boolean().optional(),
})

export const MeetingDocumentSignerStatusSchema = z.object({
	userId: z.string(),
	// Avoid `.email()` here: DocOnChain / legacy rows may hold non-RFC strings; strict validation caused HTTP 500 on listSigners.
	email: z.string().min(1),
	displayName: z.string(),
	sequence: z.number().int().nonnegative(),
	role: z.enum(["notary", "principal", "witness"]),
	signedAt: z.string().nullable(),
	status: z.enum(["signed", "current", "waiting"]),
	appearanceMode: SignerAppearanceModeEnum.nullable().optional(),
	/** Pre-signed party added as a document viewer (no required signature). */
	isViewer: z.boolean().optional(),
	/**
	 * The `quicksign_signers` slot this meeting signer stands for, when the
	 * document has a linked QuickSign project. The signer email correction
	 * (QUA-711) addresses the slot, not the meeting row, so the ENP UI needs it
	 * to call the API. Null for rows with no linked slot.
	 */
	quicksignSignerId: z.string().nullable().optional(),
})

export const InitiateMeetingSigningInputSchema = z
	.object({
		meetingId: z.string().min(1),
		documentId: z.string().min(1),
		email: z.string().email(),
		projectUuid: z.string().min(1).optional(),
	})
	.strict()

export const InitiateMeetingSigningResultSchema = z.object({
	projectUuid: z.string().min(1),
	link: z.string().min(1),
	kind: z.literal("sign"),
})

export const MeetingSignerAssignmentSchema = z.object({
	userId: z.string(),
	role: z.enum(["notary", "principal", "witness"]),
	signingOrder: z.number().int().positive(),
	appearanceMode: SignerAppearanceModeEnum.nullable().optional(),
	participationRole: z.enum(["signer", "viewer"]).optional(),
})

export const SetMeetingDocumentSignersInputSchema = z.object({
	meetingId: z.coerce.string(),
	documentId: z.string().min(1),
	signers: z
		.array(
			z.object({
				userId: z.string().min(1),
				role: z.enum(["notary", "principal", "witness"]),
				appearanceMode: SignerAppearanceModeEnum.optional(),
				/** Defaults to signer. Pre-signed parties should be sent as viewer. */
				participationRole: z.enum(["signer", "viewer"]).optional(),
			})
		)
		.min(1),
})

/**
 * Mid-session: reorder only unsigned non-notary signers.
 * Signed rows stay fixed ahead; notary stays last. Same assignee set (permutation only).
 */
export const ReorderMeetingDocumentSignersInputSchema = z.object({
	meetingId: z.coerce.string(),
	documentId: z.string().min(1),
	pendingSignerUserIds: z.array(z.string().min(1)).min(1),
})

/** ENP/secretary: recreate the DocOnChain draft after a recipient decline (same appointment + signers). */
export const RestartMeetingDocumentSigningInputSchema = z.object({
	meetingId: z.string().min(1),
	documentId: z.string().min(1),
})

export const ListMeetingDocumentSignerAssignmentsInputSchema = z.object({
	meetingId: z.coerce.string(),
	documentId: z.string().min(1),
})

export const ListMeetingDocumentSignerAssignmentsResultSchema = z.object({
	signers: z.array(MeetingSignerAssignmentSchema),
})

export const ListMeetingDocumentSignersResultSchema = z.object({
	signers: z.array(MeetingDocumentSignerStatusSchema),
	/** Rows stored in QuickSign signer table for this document’s project */
	persistedSignerCount: z.number().int().nonnegative(),
	/** Linked QuickSign project, when this document has one (QUA-716). */
	quicksignProjectId: z.string().nullable().optional(),
	/**
	 * Invited signer slots that no account has joined from yet, so they have no
	 * meeting_signature_requests row. A mistyped address normally lands here —
	 * it belongs to nobody — and it is the entry the ENP most needs to correct.
	 * Display-only: excluded from signedCount, totalCount and the turn order.
	 */
	unlinkedSigners: z
		.array(
			z.object({
				quicksignSignerId: z.string(),
				email: z.string().min(1),
				displayName: z.string(),
				role: z.enum(["notary", "principal", "witness"]),
				sequence: z.number().int().nonnegative(),
			})
		)
		.optional(),
	signedCount: z.number().int().nonnegative(),
	totalCount: z.number().int().nonnegative(),
	completed: z.boolean(),
	/** ISO8601 when ENP confirmed signature field plotting in DocOnChain; null until then. */
	plotCompletedAt: z.string().nullable(),
	/** ISO8601 when the ENP saved the signer list via Add Signers; null until then. */
	signersConfirmedAt: z.string().nullable().optional(),
	/** Authoritative DocOnChain create-project id — always read from server, never cached client UUID. */
	doconchainProjectUuid: z.string().nullable(),
	/**
	 * Runtime HTTPS URL to the sealed PDF (from vault `files[].file_url` or project GET).
	 * Resolved via `doconchainProjectUuid` only — DocOnChain vault list row `uuid` is never persisted.
	 */
	// Relaxed from `.url()`: DC occasionally returns odd-but-fetchable URLs; strict output validation surfaced as HTTP 500.
	notarizedDocumentUrl: z.string().nullable(),
	/** QuickSign project status for this meeting document (`quicksign_projects.status`). */
	notarizationStatus: QuicksignStatusEnum.nullable(),
	/** `live` uses DocOnChain signing; `pre_signed` confirms signatures already on the upload. */
	signingMode: SigningModeEnum.default("live"),
	/**
	 * Who runs signing for this meeting document. Null or omitted keeps the pop-up.
	 * `qsign` places fields in the page. Mixed providers stay null so the pop-up is unchanged.
	 */
	signingProvider: z.enum(["doconchain", "docusign", "qsign"]).nullable().optional(),
	/**
	 * False while this remote meeting's ENP is not connected to the session, so other
	 * signers cannot sign yet. True (or omitted) when the ENP is present or presence
	 * does not apply (in-person sessions).
	 */
	notaryPresent: z.boolean().optional(),
	/** Sealed PDF copied from DocOnChain into our object storage (`notarized_file_object_id`). */
	notarizedStoredInDb: z.boolean(),
	/** View/Download enabled when DocOnChain has published the sealed notarized PDF (`Document Completed` or vault completed). */
	notarizedPdfReady: z.boolean(),
	/** Password for opening the sealed notarized PDF (DocOnChain `document_password`). */
	documentPassword: z.string().nullable(),
	/** True when DocOnChain reports the envelope was declined/voided by a recipient. */
	doconchainDeclined: z.boolean().optional(),
	/**
	 * On a mixed `pre_signed` file: how many parties are still tagged Unsigned (`to_sign`)
	 * and must sign on DocOnChain before the ENP. 0 for pure live or pure pre-signed.
	 */
	liveToSignCount: z.number().int().nonnegative().default(0),
})

export type NotarialSession = z.infer<typeof NotarialSessionSchema>
export type SessionStatus = z.infer<typeof SessionStatusEnum>
export type LobbyCheckResult = z.infer<typeof LobbyCheckResultSchema>
export type JoinTokenPayload = z.infer<typeof JoinTokenPayloadSchema>
export type StartHostedLivenessResponse = z.infer<typeof StartHostedLivenessResponseSchema>
export type SessionLivenessStatus = z.infer<typeof SessionLivenessStatusSchema>
export type CompleteSessionLivenessResponse = z.infer<typeof CompleteSessionLivenessResponseSchema>
export type StartDailyLivenessInput = z.infer<typeof StartDailyLivenessInputSchema>
export type CompleteDailyLivenessInput = z.infer<typeof CompleteDailyLivenessInputSchema>
export type SessionChatMessage = z.infer<typeof SessionChatMessageSchema>
export type SessionRecordingNotice = z.infer<typeof SessionRecordingNoticeSchema>
export type StartSessionRecordingResult = z.infer<typeof StartSessionRecordingResultSchema>
export type StopSessionRecordingResult = z.infer<typeof StopSessionRecordingResultSchema>
export type SessionMeetingPauseState = z.infer<typeof SessionMeetingPauseStateSchema>
export type SessionMeetingPauseNotice = z.infer<typeof SessionMeetingPauseNoticeSchema>
export type SyncMeetingTimeBlockResult = z.infer<typeof SyncMeetingTimeBlockResultSchema>
export type SessionMeetingTimeBlockWsEvent = z.infer<typeof SessionMeetingTimeBlockWsEventSchema>
export type MeetingSignerParticipant = z.infer<typeof MeetingSignerParticipantSchema>
export type ListMeetingDocumentSignerAssignmentsResult = z.infer<
	typeof ListMeetingDocumentSignerAssignmentsResultSchema
>
export type ReorderMeetingDocumentSignersInput = z.infer<
	typeof ReorderMeetingDocumentSignersInputSchema
>
export type ListMeetingDocumentSignersResult = z.infer<
	typeof ListMeetingDocumentSignersResultSchema
>
export type DocoChainSignLinkResult = z.infer<typeof DocoChainSignLinkResultSchema>
export type MeetingDocumentPlotLinkResult = z.infer<typeof MeetingDocumentPlotLinkResultSchema>
export type MarkMeetingDocumentPlotCompleteResult = z.infer<
	typeof MarkMeetingDocumentPlotCompleteResultSchema
>
export type SyncMeetingDocumentPlotStatusResult = z.infer<
	typeof SyncMeetingDocumentPlotStatusResultSchema
>
export type InitiateMeetingSigningResult = z.infer<typeof InitiateMeetingSigningResultSchema>
export type MarkSignedForCurrentUserResult = z.infer<typeof MarkSignedForCurrentUserResultSchema>
export type SessionGuestIntendedRole = z.infer<typeof SessionGuestIntendedRoleSchema>
export type InviteSessionGuestInput = z.infer<typeof InviteSessionGuestInputSchema>
export type CorrectSessionGuestInviteEmailInput = z.infer<
	typeof CorrectSessionGuestInviteEmailInputSchema
>
export type CorrectSessionGuestInviteEmailResult = z.infer<
	typeof CorrectSessionGuestInviteEmailOutputSchema
>
export type HybridSignerSetup = z.infer<typeof HybridSignerSetupSchema>
export type HybridSignerSetupSlot = z.infer<typeof HybridSignerSetupSlotSchema>
export type SaveHybridSignerSetupInput = z.infer<typeof SaveHybridSignerSetupInputSchema>
export type UpdateInSessionSignerAppearanceInput = z.infer<
	typeof UpdateInSessionSignerAppearanceInputSchema
>
export type UpdateInSessionSignerAppearanceOutput = z.infer<
	typeof UpdateInSessionSignerAppearanceOutputSchema
>
export type ExtendIenSessionDurationInput = z.infer<typeof ExtendIenSessionDurationInputSchema>
export type ExtendIenSessionDurationOutput = z.infer<typeof ExtendIenSessionDurationOutputSchema>

// --- Meeting ENB principal e-signing (Rule §4) ---

export const MeetingEnbSigningStatusEnum = z.enum(["not_started", "active", "completed"])

export const MeetingIdSchema = z.object({
	meetingId: z.coerce.string(),
})

/** Client KYC for ENP document preview — scoped to the opened attachment. */
export const MeetingClientKycIdInputSchema = MeetingIdSchema.extend({
	documentId: z.string().min(1),
})

export const MeetingEnbSignatureRequestSchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	registryActId: z.string(),
	signerUserId: z.string(),
	signerRole: z.enum(["principal", "witness"]),
	signerName: z.string(),
	entryNumber: z.string(),
	documentTitle: z.string(),
	status: z.enum(["pending", "signed"]),
	signatureAcknowledgment: z.string().nullable(),
	/** PNG data URL captured from the in-app signature pad. */
	signatureImageData: z.string().nullable(),
	signedAt: z.string().nullable(),
	/**
	 * True when the ENP has confirmed this document as pre-signed for this signer.
	 * Uses the review-file `signingMode` + `signingStatusConfirmedAt` (and any
	 * per-party status the ENP confirmed), not the client's original upload claim.
	 * The Sign ENB pad prefills a saved profile signature only when this is true.
	 */
	preSignedForSigner: z.boolean().default(false),
})

export const MeetingEnbSigningStatusSchema = z.object({
	appointmentId: z.string(),
	status: MeetingEnbSigningStatusEnum,
	startedAt: z.string().nullable(),
	completedAt: z.string().nullable(),
	totalRequests: z.number().int().nonnegative(),
	signedCount: z.number().int().nonnegative(),
	pendingCount: z.number().int().nonnegative(),
	/** Principals and witnesses assigned on meeting documents (excluding notary). */
	assignedPrincipalCount: z.number().int().nonnegative(),
	/** Assigned principals who finished document signing. */
	documentSignedPrincipalCount: z.number().int().nonnegative(),
	/** Assigned principals who finished notarial book signing. */
	enbSignedPrincipalCount: z.number().int().nonnegative(),
	/** True when at least one assigned principal has signed the document (ENP may open ENB). */
	canStartEnbSigning: z.boolean(),
	/** True when every assigned signer finished document + ENB signing (ENP may end session). */
	canEndSession: z.boolean(),
	/** Pending requests for the current user (empty for ENP unless they are also a signer). */
	myPending: z.array(MeetingEnbSignatureRequestSchema),
	/**
	 * IEN/REN live meeting: party ENB uses their DocOnChain document signature —
	 * no pad and no QR/signing-link handoff for principals/witnesses.
	 * Pre-signed IEN/REN keep the in-app pad (parties do not sign on DocOnChain).
	 */
	ienLiveUsesDoconchainPrincipalSignature: z.boolean().default(false),
	/**
	 * Pre-signed IEN in-person: the current user must pass today's liveness and the location check
	 * near the ENP before signing their pending ENB entries.
	 */
	myPendingRequiresPresence: z.boolean().default(false),
})

export const StartMeetingEnbSigningResultSchema = MeetingEnbSigningStatusSchema

export const SignMeetingEnbEntryInputSchema = z.object({
	meetingId: z.coerce.string(),
	requestId: z.string().min(1),
	/** Typed legal name attestation captured in-session. */
	signatureAcknowledgment: z.string().min(3).max(500),
	/**
	 * PNG data URL from in-app signature pad.
	 * Optional for IEN/REN live meeting parties — server records their DocOnChain
	 * document signature instead. Required for pre-signed IEN/REN (pad path).
	 */
	signatureImageData: z
		.string()
		.min(32)
		.max(600_000)
		.refine(v => v.startsWith("data:image/"), "Signature image must be a data URL")
		.optional(),
})

export const SignMeetingEnbEntryResultSchema = z.object({
	ok: z.boolean(),
	status: MeetingEnbSigningStatusSchema,
})

export const MeetingEnbSigningWsEventSchema = z.object({
	appointmentId: z.string(),
	status: MeetingEnbSigningStatusEnum,
	pendingCount: z.number().int().nonnegative(),
	signedCount: z.number().int().nonnegative(),
})

/** Live session: document signing order / ENB turn changed for meeting participants. */
export const MeetingSigningWsEventSchema = z.object({
	appointmentId: z.string(),
	documentFileObjectId: z.string().optional(),
})

export type MeetingEnbSigningStatus = z.infer<typeof MeetingEnbSigningStatusSchema>
export type MeetingEnbSignatureRequest = z.infer<typeof MeetingEnbSignatureRequestSchema>
export type MeetingEnbSigningWsEvent = z.infer<typeof MeetingEnbSigningWsEventSchema>
export type MeetingSigningWsEvent = z.infer<typeof MeetingSigningWsEventSchema>
export type SignMeetingEnbEntryInput = z.infer<typeof SignMeetingEnbEntryInputSchema>

/** Short-lived signed download for an ENP KYC ID scan (meeting document preview). */
export const MeetingEnpKycImageSchema = z.object({
	fileObjectId: z.string(),
	contentType: z.string(),
	url: z.string().min(1),
	expiresInSeconds: z.number().int().positive(),
})

export const MeetingEnpKycIdSchema = z.object({
	enpName: z.string(),
	governmentIdType: z.string().nullable(),
	front: MeetingEnpKycImageSchema.nullable(),
	back: MeetingEnpKycImageSchema.nullable(),
})

export type MeetingEnpKycImage = z.infer<typeof MeetingEnpKycImageSchema>
export type MeetingEnpKycId = z.infer<typeof MeetingEnpKycIdSchema>

/** Short-lived signed download for a client KYC ID scan (ENP meeting document preview). */
export const MeetingClientKycImageSchema = z.object({
	fileObjectId: z.string(),
	contentType: z.string(),
	url: z.string().min(1),
	expiresInSeconds: z.number().int().positive(),
})

export const MeetingClientKycIdSchema = z.object({
	clientName: z.string(),
	governmentIdType: z.string().nullable(),
	front: MeetingClientKycImageSchema.nullable(),
	back: MeetingClientKycImageSchema.nullable(),
})

export type MeetingClientKycImage = z.infer<typeof MeetingClientKycImageSchema>
export type MeetingClientKycId = z.infer<typeof MeetingClientKycIdSchema>
