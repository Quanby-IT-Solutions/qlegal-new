import { z } from "zod"

import { SessionStatusEnum } from "../shared/enums.js"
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

export const LobbyCheckInputSchema = z.object({
	appointmentId: z.string().uuid(),
	guestInviteToken: z.string().min(8).optional(),
})

export const LobbyCheckResultSchema = z.discriminatedUnion("kind", [
	z.object({ kind: z.literal("unauthenticated") }),
	z.object({ kind: z.literal("not_found") }),
	z.object({ kind: z.literal("forbidden") }),
	z.object({ kind: z.literal("wrong_status"), status: z.string() }),
	z.object({ kind: z.literal("session_ended") }),
	z.object({ kind: z.literal("identity_required"), detail: z.string() }),
	z.object({ kind: z.literal("guest_requires_google") }),
	z.object({ kind: z.literal("guest_invite_invalid") }),
	z.object({ kind: z.literal("guest_invite_expired") }),
	z.object({
		kind: z.literal("ok"),
		sessionRoomId: z.string(),
		livekitRoomName: z.string(),
		participantRole: SessionParticipantRoleSchema,
		displayName: z.string(),
	}),
])

export const IssueJoinTokenInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

export const JoinTokenPayloadSchema = z.object({
	token: z.string(),
	livekitUrl: z.string(),
	livekitRoomName: z.string(),
	sessionRoomId: z.string(),
	participantRole: SessionParticipantRoleSchema,
	displayName: z.string(),
})

export const IssueGuestJoinTokenInputSchema = z.object({
	appointmentId: z.string().uuid(),
	guestInviteToken: z.string().min(8),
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

export const SendSessionChatInputSchema = z.object({
	id: z.coerce.string(),
	body: z.string().min(1).max(4000),
})

export type NotarialSession = z.infer<typeof NotarialSessionSchema>
export type SessionStatus = z.infer<typeof SessionStatusEnum>
export type LobbyCheckResult = z.infer<typeof LobbyCheckResultSchema>
export type JoinTokenPayload = z.infer<typeof JoinTokenPayloadSchema>
export type SessionChatMessage = z.infer<typeof SessionChatMessageSchema>
