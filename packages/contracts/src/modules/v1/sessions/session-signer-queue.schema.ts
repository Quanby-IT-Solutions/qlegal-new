import { z } from "zod"

import { SignerAdmissionModeEnum } from "../appointments/signer-admission-mode.js"

export const SessionSignerQueueStatusEnum = z.enum([
	"waiting",
	"next",
	"connecting",
	"in_notarization",
	"completed",
	"skipped",
	"no_show",
])

export type SessionSignerQueueStatus = z.infer<typeof SessionSignerQueueStatusEnum>

export const SessionSignerQueueEntrySchema = z.object({
	id: z.string(),
	appointmentId: z.string(),
	signerUserId: z.string(),
	signerName: z.string(),
	queueNumber: z.number().int().positive(),
	status: SessionSignerQueueStatusEnum,
	/** Pending meeting signature request ids for this signer (dynamic docs). */
	pendingDocumentFileObjectIds: z.array(z.string()).default([]),
	joinedWaitingAt: z.string().nullable(),
	calledAt: z.string().nullable(),
	notarizationStartedAt: z.string().nullable(),
	notarizationEndedAt: z.string().nullable(),
})

export const SessionSignerQueueSnapshotSchema = z.object({
	appointmentId: z.string(),
	sessionRoomId: z.string().nullable(),
	signerAdmissionMode: SignerAdmissionModeEnum,
	entries: z.array(SessionSignerQueueEntrySchema),
	currentSignerUserId: z.string().nullable(),
	nextSignerUserId: z.string().nullable(),
})

export const SessionSignerQueueAppointmentInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

export const SessionSignerQueueCallNextInputSchema = z.object({
	appointmentId: z.string().uuid(),
	/** Optional idempotency key so double-clicks do not promote twice. */
	idempotencyKey: z.string().min(8).max(120).optional(),
})

export const SessionSignerQueueMarkInputSchema = z.object({
	appointmentId: z.string().uuid(),
	signerUserId: z.string().min(1),
})

export type SessionSignerQueueEntry = z.infer<typeof SessionSignerQueueEntrySchema>
export type SessionSignerQueueSnapshot = z.infer<typeof SessionSignerQueueSnapshotSchema>
