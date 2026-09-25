import { z } from "zod"

/**
 * Presence gate for in-person QuickSign IEN signing. Before either party's signing
 * document opens, both the principal (client) and the ENP (notary) must have a fresh
 * liveness pass + verified location, and be within the configured proximity radius of
 * each other. This is a hard mutual check-in: the sign page polls `getPresenceStatus`
 * and only opens the document when `gateOpen` is true.
 */

/** Why the gate is not yet open (drives the waiting/blocked copy on the sign page). */
export const PresenceBlockedReasonEnum = z.enum([
	"self_not_captured",
	"self_stale",
	"counterpart_absent",
	"counterpart_stale",
	"too_far",
	"liveness_missing",
	"location_missing",
	"gps_accuracy_low",
])

export const PresenceAnchorBlockedReasonEnum = z.enum([
	"anchor_missing",
	"anchor_stale",
	"enp_liveness_missing",
	"enp_location_missing",
	"gps_accuracy_low",
])

export const CapturePresenceInputSchema = z.object({
	appointmentId: z.string().uuid(),
	latitude: z.number().min(-90).max(90),
	longitude: z.number().min(-180).max(180),
	accuracyMeters: z.number().min(0).optional(),
})

export const CapturePresenceAnchorInputSchema = CapturePresenceInputSchema

export const PresenceStatusInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

export const PresenceAnchorStatusInputSchema = z.object({
	appointmentId: z.string().uuid(),
})

const PresencePartySchema = z.object({
	captured: z.boolean(),
	fresh: z.boolean(),
	locationVerified: z.boolean(),
	livenessPassed: z.boolean(),
	capturedAt: z.string().datetime().nullable(),
})

const PresenceCounterpartSchema = z.object({
	present: z.boolean(),
	fresh: z.boolean(),
	capturedAt: z.string().datetime().nullable(),
})

export const PresenceStatusResultSchema = z.object({
	gateOpen: z.boolean(),
	self: PresencePartySchema,
	counterpart: PresenceCounterpartSchema,
	/** False for single-signer notarization types — gate degrades to a self-only presence check. */
	counterpartRequired: z.boolean(),
	withinRadius: z.boolean().nullable(),
	distanceMeters: z.number().nullable(),
	radiusMeters: z.number(),
	freshnessTtlMinutes: z.number(),
	blockedReason: PresenceBlockedReasonEnum.nullable(),
})

export const PresenceCaptureResultSchema = PresenceStatusResultSchema.extend({
	captured: z.boolean(),
})

export const PresenceAnchorStatusResultSchema = z.object({
	anchorCaptured: z.boolean(),
	anchorFresh: z.boolean(),
	anchorCapturedAt: z.string().datetime().nullable(),
	radiusMeters: z.number(),
	freshnessTtlMinutes: z.number(),
	blockedReason: PresenceAnchorBlockedReasonEnum.nullable(),
})

export const PresenceAnchorCaptureResultSchema = PresenceAnchorStatusResultSchema.extend({
	captured: z.boolean(),
})

export type PresenceBlockedReason = z.infer<typeof PresenceBlockedReasonEnum>
export type PresenceAnchorBlockedReason = z.infer<typeof PresenceAnchorBlockedReasonEnum>
export type CapturePresenceInput = z.infer<typeof CapturePresenceInputSchema>
export type CapturePresenceAnchorInput = z.infer<typeof CapturePresenceAnchorInputSchema>
export type PresenceStatusInput = z.infer<typeof PresenceStatusInputSchema>
export type PresenceAnchorStatusInput = z.infer<typeof PresenceAnchorStatusInputSchema>
export type PresenceStatusResult = z.infer<typeof PresenceStatusResultSchema>
export type PresenceCaptureResult = z.infer<typeof PresenceCaptureResultSchema>
export type PresenceAnchorStatusResult = z.infer<typeof PresenceAnchorStatusResultSchema>
export type PresenceAnchorCaptureResult = z.infer<typeof PresenceAnchorCaptureResultSchema>
