import { oc } from "@orpc/contract"
import { z } from "zod"

import { locationVerificationContract } from "./location-verification.contract.js"
import { sessionPresenceContract } from "./session-presence.contract.js"
import {
	SessionSignerQueueAppointmentInputSchema,
	SessionSignerQueueCallNextInputSchema,
	SessionSignerQueueMarkInputSchema,
	SessionSignerQueueSnapshotSchema,
} from "./session-signer-queue.schema.js"
import {
	AppointmentIdSchema,
	ApproveUnfinishedExtensionResultSchema,
	ClientExtensionRequestResultSchema,
	CompleteDailyLivenessInputSchema,
	CompleteSessionLivenessInputSchema,
	CompleteSessionLivenessResponseSchema,
	CorrectSessionGuestInviteEmailInputSchema,
	CorrectSessionGuestInviteEmailOutputSchema,
	CreateClientExtensionRequestSchema,
	DocoChainSignLinkResultSchema,
	EnableGuestSignerOutputSchema,
	ExtendIenSessionDurationInputSchema,
	ExtendIenSessionDurationOutputSchema,
	GenerateDocoChainSignLinkInputSchema,
	GrantEnpFaultMeetingExtensionInputSchema,
	GrantEnpFaultMeetingExtensionResultSchema,
	SwitchPendingExtensionToEnpFaultInputSchema,
	SwitchPendingExtensionToEnpFaultResultSchema,
	HybridSignerSetupInputSchema,
	HybridSignerSetupSchema,
	InitiateMeetingSigningInputSchema,
	InitiateMeetingSigningResultSchema,
	InviteSessionGuestInputSchema,
	InviteSessionGuestOutputSchema,
	IssueGuestJoinTokenInputSchema,
	IssueJoinTokenInputSchema,
	JoinTokenPayloadSchema,
	ListMeetingDocumentSignerAssignmentsInputSchema,
	ListMeetingDocumentSignerAssignmentsResultSchema,
	ListMeetingDocumentSignersInputSchema,
	ListMeetingDocumentSignersResultSchema,
	ListMeetingSignerParticipantsInputSchema,
	LobbyCheckInputSchema,
	LobbyCheckResultSchema,
	MarkMeetingDocumentPlotCompleteInputSchema,
	MarkMeetingDocumentPlotCompleteResultSchema,
	MarkSignedForCurrentUserInputSchema,
	MarkSignedForCurrentUserResultSchema,
	MeetingClientKycIdInputSchema,
	MeetingClientKycIdSchema,
	MeetingDocumentPlotLinkInputSchema,
	MeetingDocumentPlotLinkResultSchema,
	MeetingEnbSignatureRequestSchema,
	MeetingEnbSigningStatusSchema,
	MeetingEnpKycIdSchema,
	MeetingIdSchema,
	MeetingSignerParticipantSchema,
	NotarialSessionSchema,
	ReorderMeetingDocumentSignersInputSchema,
	RestartMeetingDocumentSigningInputSchema,
	SaveHybridSignerSetupInputSchema,
	SendSessionChatInputSchema,
	SessionChatMessageSchema,
	SessionIdSchema,
	SessionLivenessAppointmentInputSchema,
	SessionLivenessStatusSchema,
	SessionMeetingPauseStateSchema,
	SetMeetingDocumentSignersInputSchema,
	SignMeetingEnbEntryInputSchema,
	SignMeetingEnbEntryResultSchema,
	StartDailyLivenessInputSchema,
	StartHostedLivenessResponseSchema,
	StartMeetingEnbSigningResultSchema,
	StartSessionRecordingResultSchema,
	StopSessionRecordingResultSchema,
	SyncMeetingDocumentPlotStatusResultSchema,
	SyncMeetingTimeBlockInputSchema,
	SyncMeetingTimeBlockResultSchema,
	UnfinishedExtensionChoiceSchema,
	UpdateInSessionSignerAppearanceInputSchema,
	UpdateInSessionSignerAppearanceOutputSchema,
	UpdateSessionStatusSchema,
} from "./sessions.schema.js"

/** Session room, chat, and in-meeting document signer configuration. */
export const sessionsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/sessions",
			summary: "List notarial sessions for the current user",
			tags: ["Sessions"],
		})
		.output(z.array(NotarialSessionSchema)),

	get: oc
		.route({
			method: "GET",
			path: "/sessions/{id}",
			summary: "Get session room by ID",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(NotarialSessionSchema),

	updateStatus: oc
		.route({
			method: "PUT",
			path: "/sessions/{id}/status",
			summary: "Update session status (ENP may end via completed/cancelled)",
			tags: ["Sessions"],
		})
		.input(UpdateSessionStatusSchema)
		.output(NotarialSessionSchema),

	lobbyCheck: oc
		.route({
			method: "POST",
			path: "/sessions/lobby-check",
			summary: "Pre-join lobby checks (typed outcome for UI)",
			tags: ["Sessions"],
		})
		.input(LobbyCheckInputSchema)
		.output(LobbyCheckResultSchema),

	startHostedLiveness: oc
		.route({
			method: "POST",
			path: "/sessions/liveness/start",
			summary: "Start HyperVerge hosted workflow_liveness_faceauth for session lobby",
			tags: ["Sessions"],
		})
		.input(SessionLivenessAppointmentInputSchema)
		.output(StartHostedLivenessResponseSchema),

	getSessionLivenessStatus: oc
		.route({
			method: "GET",
			path: "/sessions/liveness/status",
			summary: "Check if user completed liveness for an appointment",
			tags: ["Sessions"],
		})
		.input(SessionLivenessAppointmentInputSchema)
		.output(SessionLivenessStatusSchema),

	completeSessionLiveness: oc
		.route({
			method: "POST",
			path: "/sessions/liveness/complete",
			summary: "Fetch HyperVerge /v1/output once after hosted liveness redirect",
			tags: ["Sessions"],
		})
		.input(CompleteSessionLivenessInputSchema)
		.output(CompleteSessionLivenessResponseSchema),

	startDailyLiveness: oc
		.route({
			method: "POST",
			path: "/sessions/liveness/daily/start",
			summary: "Start once-per-day HyperVerge workflow_liveness_faceauth for ENP/client profile",
			tags: ["Sessions"],
		})
		.input(StartDailyLivenessInputSchema)
		.output(StartHostedLivenessResponseSchema),

	getDailyLivenessStatus: oc
		.route({
			method: "GET",
			path: "/sessions/liveness/daily/status",
			summary: "Check if user completed today's (Asia/Manila) daily liveness",
			tags: ["Sessions"],
		})
		.output(SessionLivenessStatusSchema),

	completeDailyLiveness: oc
		.route({
			method: "POST",
			path: "/sessions/liveness/daily/complete",
			summary: "Fetch HyperVerge /v1/output once after daily liveness redirect",
			tags: ["Sessions"],
		})
		.input(CompleteDailyLivenessInputSchema)
		.output(CompleteSessionLivenessResponseSchema),

	issueJoinToken: oc
		.route({
			method: "POST",
			path: "/sessions/join-token",
			summary: "Mint LiveKit token for ENP or client after lobby checks",
			tags: ["Sessions"],
		})
		.input(IssueJoinTokenInputSchema)
		.output(JoinTokenPayloadSchema),

	issueGuestJoinToken: oc
		.route({
			method: "POST",
			path: "/sessions/guest/join-token",
			summary: "Mint LiveKit token for guest signer (auth + Hyperverge + invite)",
			tags: ["Sessions"],
		})
		.input(IssueGuestJoinTokenInputSchema)
		.output(JoinTokenPayloadSchema),

	enableGuestSigner: oc
		.route({
			method: "POST",
			path: "/sessions/{id}/guest-invite",
			summary: "Issue guest invite token (ENP, active session)",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(EnableGuestSignerOutputSchema),

	inviteSessionGuest: oc
		.route({
			method: "POST",
			path: "/sessions/invite-guest",
			summary:
				"ENP invites principal or witness from appointment details (confirmed or in-session; link + optional email)",
			tags: ["Sessions"],
		})
		.input(InviteSessionGuestInputSchema)
		.output(InviteSessionGuestOutputSchema),

	correctSessionGuestInviteEmail: oc
		.route({
			method: "POST",
			path: "/sessions/correct-guest-invite-email",
			summary:
				"ENP corrects a mistyped guest invite email before they join and resends the meeting link",
			tags: ["Sessions"],
		})
		.input(CorrectSessionGuestInviteEmailInputSchema)
		.output(CorrectSessionGuestInviteEmailOutputSchema),

	getHybridSignerSetup: oc
		.route({
			method: "GET",
			path: "/sessions/hybrid-signer-setup/{appointmentId}",
			summary: "Quoted signer seats with IEN/REN choices for a paid hybrid appointment",
			tags: ["Sessions"],
		})
		.input(HybridSignerSetupInputSchema)
		.output(HybridSignerSetupSchema),

	saveHybridSignerSetup: oc
		.route({
			method: "POST",
			path: "/sessions/hybrid-signer-setup",
			summary: "Client (or ENP override) sets IEN/REN per signer; emails signing or meeting links",
			tags: ["Sessions"],
		})
		.input(SaveHybridSignerSetupInputSchema)
		.output(HybridSignerSetupSchema),

	updateInSessionSignerAppearance: oc
		.route({
			method: "POST",
			path: "/sessions/in-session-signer-appearance",
			summary:
				"ENP updates a signer's IEN/REN appearance during a confirmed or in-session appointment",
			tags: ["Sessions"],
		})
		.input(UpdateInSessionSignerAppearanceInputSchema)
		.output(UpdateInSessionSignerAppearanceOutputSchema),

	extendIenSessionDuration: oc
		.route({
			method: "POST",
			path: "/sessions/ien-duration/extend",
			summary: "ENP adds up to 180 minutes to an in-person or hybrid appointment duration",
			tags: ["Sessions"],
		})
		.input(ExtendIenSessionDurationInputSchema)
		.output(ExtendIenSessionDurationOutputSchema),

	listSessionChat: oc
		.route({
			method: "GET",
			path: "/sessions/{id}/messages",
			summary: "List in-session chat messages",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(z.array(SessionChatMessageSchema)),

	sendSessionChat: oc
		.route({
			method: "POST",
			path: "/sessions/{id}/messages",
			summary: "Send in-session chat message (persisted + WebSocket fan-out)",
			tags: ["Sessions"],
		})
		.input(SendSessionChatInputSchema)
		.output(SessionChatMessageSchema),

	startRecording: oc
		.route({
			method: "POST",
			path: "/sessions/{id}/recording/start",
			summary: "Start server-side LiveKit recording for an active session room",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(StartSessionRecordingResultSchema),

	stopRecording: oc
		.route({
			method: "POST",
			path: "/sessions/{id}/recording/stop",
			summary:
				"Deprecated mid-session stop — recording finalizes only when the ENP ends the session",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(StopSessionRecordingResultSchema),

	pauseMeeting: oc
		.route({
			method: "POST",
			path: "/sessions/{id}/meeting/pause",
			summary: "ENP leave: pause meeting and freeze the Time left countdown (egress keeps running)",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(SessionMeetingPauseStateSchema),

	resumeMeeting: oc
		.route({
			method: "POST",
			path: "/sessions/{id}/meeting/resume",
			summary:
				"ENP rejoin: resume meeting and add paused time back to the countdown (egress keeps running)",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(SessionMeetingPauseStateSchema),

	syncMeetingTimeBlock: oc
		.route({
			method: "POST",
			path: "/sessions/meeting-time-block/sync",
			summary:
				"Read the REN meeting timer, or confirm another 30 minutes (1 Qredit; ₱50 on the client fee unless the quote is ₱0)",
			tags: ["Sessions"],
		})
		.input(SyncMeetingTimeBlockInputSchema)
		.output(SyncMeetingTimeBlockResultSchema),

	grantEnpFaultMeetingExtension: oc
		.route({
			method: "POST",
			path: "/sessions/meeting-time-block/enp-fault",
			summary:
				"ENP covers one REN 30-minute block. The client is charged ₱0. One Qredit is debited when the time is added.",
			tags: ["Sessions"],
		})
		.input(GrantEnpFaultMeetingExtensionInputSchema)
		.output(GrantEnpFaultMeetingExtensionResultSchema),

	switchPendingExtensionToEnpFault: oc
		.route({
			method: "POST",
			path: "/sessions/meeting-time-block/switch-to-enp-fault",
			summary:
				"Cancel an unpaid Client-pays extension wait and grant the block as ENP-covers (₱0 client / 1 Qredit).",
			tags: ["Sessions"],
		})
		.input(SwitchPendingExtensionToEnpFaultInputSchema)
		.output(SwitchPendingExtensionToEnpFaultResultSchema),

	readUnfinishedExtensionChoice: oc
		.route({
			method: "GET",
			path: "/sessions/meeting-time-block/unfinished-choice/{appointmentId}",
			summary:
				"Whether the ENP must choose Extend or End because the timer is at zero and a document is still unfinished",
			tags: ["Sessions"],
		})
		.input(AppointmentIdSchema)
		.output(UnfinishedExtensionChoiceSchema),

	approveUnfinishedClientExtension: oc
		.route({
			method: "POST",
			path: "/sessions/meeting-time-block/unfinished-choice/extend",
			summary:
				"ENP extends an unfinished REN session. A positive quote waits for client payment before time is added.",
			tags: ["Sessions"],
		})
		.input(AppointmentIdSchema)
		.output(ApproveUnfinishedExtensionResultSchema),

	createClientExtensionRequest: oc
		.route({
			method: "POST",
			path: "/sessions/meeting-time-block/client-request",
			summary: "Client asks for one more REN block. No time or charge until the ENP approves.",
			tags: ["Sessions"],
		})
		.input(CreateClientExtensionRequestSchema)
		.output(ClientExtensionRequestResultSchema),

	rejectClientExtensionRequest: oc
		.route({
			method: "POST",
			path: "/sessions/meeting-time-block/client-request/reject",
			summary: "ENP rejects a client extension request. No time or charge is added.",
			tags: ["Sessions"],
		})
		.input(AppointmentIdSchema)
		.output(ClientExtensionRequestResultSchema),

	listMeetingSignerParticipants: oc
		.route({
			method: "GET",
			path: "/sessions/meetings/{meetingId}/signer-participants",
			summary: "List users who may be assigned as signers for a live meeting (appointment id)",
			tags: ["Sessions"],
		})
		.input(ListMeetingSignerParticipantsInputSchema)
		.output(z.array(MeetingSignerParticipantSchema)),

	getMeetingEnpKycId: oc
		.route({
			method: "GET",
			path: "/sessions/meetings/{meetingId}/enp-kyc-id",
			summary: "Signed ENP government ID images for meeting document preview (participants only)",
			tags: ["Sessions"],
		})
		.input(MeetingIdSchema)
		.output(MeetingEnpKycIdSchema),

	getMeetingClientKycId: oc
		.route({
			method: "GET",
			path: "/sessions/meetings/{meetingId}/client-kyc-id",
			summary:
				"Signed client government ID images for ENP meeting document preview (ENP/secretary only). Scoped to the opened document so requester-only uploads show the first principal.",
			tags: ["Sessions"],
		})
		.input(MeetingClientKycIdInputSchema)
		.output(MeetingClientKycIdSchema),

	listMeetingDocumentSignerAssignments: oc
		.route({
			method: "GET",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/signer-assignments",
			summary: "Persisted signer assignments for a meeting document",
			tags: ["Sessions"],
		})
		.input(ListMeetingDocumentSignerAssignmentsInputSchema)
		.output(ListMeetingDocumentSignerAssignmentsResultSchema),

	setMeetingDocumentSigners: oc
		.route({
			method: "PUT",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/signers",
			summary:
				"Assign signers and signing order for a meeting document (ENP or assigned secretary)",
			tags: ["Sessions"],
		})
		.input(SetMeetingDocumentSignersInputSchema)
		.output(ListMeetingDocumentSignerAssignmentsResultSchema),

	reorderMeetingDocumentSigners: oc
		.route({
			method: "PATCH",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/signers/order",
			summary: "Reorder unsigned pending signers mid-session without resetting plot or signatures",
			tags: ["Sessions"],
		})
		.input(ReorderMeetingDocumentSignersInputSchema)
		.output(ListMeetingDocumentSignerAssignmentsResultSchema),

	restartMeetingDocumentSigning: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/restart-signing",
			summary:
				"Recreate the DocOnChain signing project after a recipient decline (keeps appointment + signers)",
			tags: ["Sessions"],
		})
		.input(RestartMeetingDocumentSigningInputSchema)
		.output(ListMeetingDocumentSignerAssignmentsResultSchema),

	listMeetingDocumentSigners: oc
		.route({
			method: "GET",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/signers",
			summary: "Signer roster with signing status for a meeting document",
			tags: ["Sessions"],
		})
		.input(ListMeetingDocumentSignersInputSchema)
		.output(ListMeetingDocumentSignersResultSchema),

	initiateMeetingSigning: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/initiate-signing",
			summary: "Open DocOnChain per-signer signing link",
			tags: ["Sessions"],
		})
		.input(InitiateMeetingSigningInputSchema)
		.output(InitiateMeetingSigningResultSchema),

	generateMeetingDocumentSignLink: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/sign-link",
			summary: "Per-signer signing link (signer-owned DocOnChain token fallback)",
			tags: ["Sessions"],
		})
		.input(GenerateDocoChainSignLinkInputSchema)
		.output(DocoChainSignLinkResultSchema),

	generateMeetingDocumentPlotLink: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/plot-link",
			summary: "ENP or assigned secretary: DocOnChain edit-draft link to plot signature fields",
			tags: ["Sessions"],
		})
		.input(MeetingDocumentPlotLinkInputSchema)
		.output(MeetingDocumentPlotLinkResultSchema),

	markMeetingDocumentPlotComplete: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/plot-complete",
			summary: "ENP or assigned secretary: confirm signature fields were plotted in DocOnChain",
			tags: ["Sessions"],
		})
		.input(MarkMeetingDocumentPlotCompleteInputSchema)
		.output(MarkMeetingDocumentPlotCompleteResultSchema),

	syncMeetingDocumentPlotStatus: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/plot-status-sync",
			summary:
				"ENP or assigned secretary: record plotting complete only if DocOnChain/DocuSign already sent the document",
			tags: ["Sessions"],
		})
		.input(MarkMeetingDocumentPlotCompleteInputSchema)
		.output(SyncMeetingDocumentPlotStatusResultSchema),

	markSignedForCurrentUser: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/documents/{documentId}/mark-signed",
			summary: "Mark current user as signed after DocOnChain popup closes",
			tags: ["Sessions"],
		})
		.input(MarkSignedForCurrentUserInputSchema)
		.output(MarkSignedForCurrentUserResultSchema),

	getMeetingEnbSigningStatus: oc
		.route({
			method: "GET",
			path: "/sessions/meetings/{meetingId}/enb-signing",
			summary: "ENB principal e-sign phase status for a live meeting",
			tags: ["Sessions"],
		})
		.input(MeetingIdSchema)
		.output(MeetingEnbSigningStatusSchema),

	startMeetingEnbSigning: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/enb-signing/start",
			summary: "ENP: create draft registry acts and open ENB signing for principals",
			tags: ["Sessions"],
		})
		.input(MeetingIdSchema)
		.output(StartMeetingEnbSigningResultSchema),

	listMeetingEnbSignatureRequests: oc
		.route({
			method: "GET",
			path: "/sessions/meetings/{meetingId}/enb-signing/requests",
			summary: "List ENB signature requests for a meeting",
			tags: ["Sessions"],
		})
		.input(MeetingIdSchema)
		.output(z.array(MeetingEnbSignatureRequestSchema)),

	signMeetingEnbEntry: oc
		.route({
			method: "POST",
			path: "/sessions/meetings/{meetingId}/enb-signing/sign",
			summary: "Principal signs an ENB entry during the live session",
			tags: ["Sessions"],
		})
		.input(SignMeetingEnbEntryInputSchema)
		.output(SignMeetingEnbEntryResultSchema),

	getSignerQueue: oc
		.route({
			method: "GET",
			path: "/sessions/signer-queue/{appointmentId}",
			summary: "Get enterprise queued 1:1 signer admission snapshot",
			tags: ["Sessions"],
		})
		.input(SessionSignerQueueAppointmentInputSchema)
		.output(SessionSignerQueueSnapshotSchema),

	joinSignerWaiting: oc
		.route({
			method: "POST",
			path: "/sessions/signer-queue/join-waiting",
			summary: "Mark the current signer present on the enterprise waiting page",
			tags: ["Sessions"],
		})
		.input(SessionSignerQueueAppointmentInputSchema)
		.output(SessionSignerQueueSnapshotSchema),

	callNextSigner: oc
		.route({
			method: "POST",
			path: "/sessions/signer-queue/call-next",
			summary: "Complete current signer (if any) and admit the next queued signer",
			tags: ["Sessions"],
		})
		.input(SessionSignerQueueCallNextInputSchema)
		.output(SessionSignerQueueSnapshotSchema),

	markSignerNoShow: oc
		.route({
			method: "POST",
			path: "/sessions/signer-queue/no-show",
			summary: "Mark a queued signer as no-show and promote the following signer",
			tags: ["Sessions"],
		})
		.input(SessionSignerQueueMarkInputSchema)
		.output(SessionSignerQueueSnapshotSchema),

	skipSigner: oc
		.route({
			method: "POST",
			path: "/sessions/signer-queue/skip",
			summary: "Skip a queued signer and promote the following signer",
			tags: ["Sessions"],
		})
		.input(SessionSignerQueueMarkInputSchema)
		.output(SessionSignerQueueSnapshotSchema),

	confirmSignerConnected: oc
		.route({
			method: "POST",
			path: "/sessions/signer-queue/confirm-connected",
			summary: "Mark the called signer as in notarization after LiveKit connect",
			tags: ["Sessions"],
		})
		.input(SessionSignerQueueAppointmentInputSchema)
		.output(SessionSignerQueueSnapshotSchema),

	locationVerification: locationVerificationContract,
	presence: sessionPresenceContract,
}
