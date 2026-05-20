import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	EnableGuestSignerOutputSchema,
	IssueGuestJoinTokenInputSchema,
	IssueJoinTokenInputSchema,
	JoinTokenPayloadSchema,
	LobbyCheckInputSchema,
	LobbyCheckResultSchema,
	NotarialSessionSchema,
	SendSessionChatInputSchema,
	SessionChatMessageSchema,
	SessionIdSchema,
	UpdateSessionStatusSchema,
} from "./sessions.schema.js"

/** Core session room + chat; meeting DocOnChain document flows removed. */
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
}
