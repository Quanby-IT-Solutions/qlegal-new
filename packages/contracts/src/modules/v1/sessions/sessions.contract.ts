import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	EnableGuestSignerOutputSchema,
	IssueGuestJoinTokenInputSchema,
	IssueJoinTokenInputSchema,
	JoinTokenPayloadSchema,
	LobbyCheckInputSchema,
	LobbyCheckResultSchema,
	SessionLivenessAppointmentInputSchema,
	StartHostedLivenessResponseSchema,
	SessionLivenessStatusSchema,
	CompleteSessionLivenessInputSchema,
	CompleteSessionLivenessResponseSchema,
	NotarialSessionSchema,
	UploadMeetingDocumentInputSchema,
	MeetingDocumentUploadResultSchema,
	ImportVaultFolderToMeetingInputSchema,
	ImportVaultFolderToMeetingResultSchema,
	EnsureDocoChainTokenInputSchema,
	EnsureDocoChainTokenResultSchema,
	CreateDocoChainProjectInputSchema,
	AddDocoChainProjectSignerInputSchema,
	GenerateDocoChainSignLinkInputSchema,
	GenerateDocoChainPlotLinkInputSchema,
	MarkMeetingDocumentPlottedInputSchema,
	MarkSignedForCurrentUserInputSchema,
	DocoChainSignLinkResultSchema,
	DocoChainPlotLinkResultSchema,
	MarkMeetingDocumentPlottedResultSchema,
	ListMeetingSignerParticipantsInputSchema,
	MeetingSignerParticipantSchema,
	ListMeetingDocumentSignersInputSchema,
	ListMeetingDocumentSignersResultSchema,
	SendSessionChatInputSchema,
	SessionChatMessageSchema,
	SessionIdSchema,
	UpdateSessionStatusSchema,
} from "./sessions.schema.js"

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
			summary: "Start HyperVerge hosted workflow_liveness for session lobby",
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
			summary: "Mint LiveKit token for guest signer (Google + Hyperverge + invite)",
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

	uploadMeetingDocument: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/upload",
			summary: "Upload meeting document and auto-create Doconchain project",
			tags: ["Sessions"],
		})
		.input(UploadMeetingDocumentInputSchema)
		.output(MeetingDocumentUploadResultSchema),

	importVaultFolderToMeeting: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/import-folder",
			summary: "Import multiple meeting documents and auto-create Doconchain projects",
			tags: ["Sessions"],
		})
		.input(ImportVaultFolderToMeetingInputSchema)
		.output(ImportVaultFolderToMeetingResultSchema),

	ensureDocoChainToken: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/ensure-token",
			summary: "Warm Doconchain token without blocking upload UX",
			tags: ["Sessions"],
		})
		.input(EnsureDocoChainTokenInputSchema)
		.output(EnsureDocoChainTokenResultSchema),

	createDocoChainProject: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/create-project",
			summary: "Create Doconchain project for an uploaded meeting document",
			tags: ["Sessions"],
		})
		.input(CreateDocoChainProjectInputSchema)
		.output(MeetingDocumentUploadResultSchema),

	addDocoChainProjectSigner: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/add-signer",
			summary: "Add signer to Doconchain project linked to a meeting document",
			tags: ["Sessions"],
		})
		.input(AddDocoChainProjectSignerInputSchema)
		.output(z.object({ ok: z.boolean() })),

	generateDocoChainSignLink: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/sign-link",
			summary: "Generate Doconchain sign link for a meeting document signer",
			tags: ["Sessions"],
		})
		.input(GenerateDocoChainSignLinkInputSchema)
		.output(DocoChainSignLinkResultSchema),

	generateDocoChainPlotLink: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/plot-link",
			summary: "Generate Doconchain plot link for a meeting document",
			tags: ["Sessions"],
		})
		.input(GenerateDocoChainPlotLinkInputSchema)
		.output(DocoChainPlotLinkResultSchema),

	markMeetingDocumentPlotted: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/mark-plotted",
			summary: "Mark meeting document plotting as completed",
			tags: ["Sessions"],
		})
		.input(MarkMeetingDocumentPlottedInputSchema)
		.output(MarkMeetingDocumentPlottedResultSchema),

	markSignedForCurrentUser: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/mark-signed-for-current-user",
			summary: "Mark current user as signed on this meeting document (meeting_signature_requests)",
			tags: ["Sessions"],
		})
		.input(MarkSignedForCurrentUserInputSchema)
		.output(MarkMeetingDocumentPlottedResultSchema),

	listMeetingSignerParticipants: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/participants",
			summary: "List signer candidates for a meeting",
			tags: ["Sessions"],
		})
		.input(ListMeetingSignerParticipantsInputSchema)
		.output(z.array(MeetingSignerParticipantSchema)),

	listMeetingDocumentSigners: oc
		.route({
			method: "POST",
			path: "/sessions/meeting/documents/signers",
			summary: "List signer progress/status for a meeting document",
			tags: ["Sessions"],
		})
		.input(ListMeetingDocumentSignersInputSchema)
		.output(ListMeetingDocumentSignersResultSchema),
}
