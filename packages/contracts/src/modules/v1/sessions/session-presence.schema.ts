import { z } from "zod"

/**
 * Presence for in-person QuickSign IEN signing. The gate (`gateOpen`) opens on the signer's
 * liveness alone. Location and proximity are still captured and returned (`self.locationVerified`,
 * `withinRadius`, `distanceMeters`, `counterpart`) as information for the record, but they never
 * close the gate: a missing location, a missing counterpart, or a distance beyond `radiusMeters`
 * does not block signing. The sign page polls `getPresenceStatus` and opens the document when
 * `gateOpen` is true.
 */

/** Why the gate is not open. Only liveness can keep it closed. */
export const PresenceBlockedReasonEnum = z.enum(["liveness_missing"])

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
	/** The counterpart captured presence with a liveness pass. Location is not part of it. */
	present: z.boolean(),
	fresh: z.boolean(),
	capturedAt: z.string().datetime().nullable(),
})

export const PresenceStatusResultSchema = z.object({
	gateOpen: z.boolean(),
	self: PresencePartySchema,
	counterpart: PresenceCounterpartSchema,
	/** False for single-signer notarization types. Informational: the counterpart never gates. */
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

/** The ENP's recorded signing location. Informational only: nothing waits on it. */
export const PresenceAnchorStatusResultSchema = z.object({
	anchorCaptured: z.boolean(),
	anchorCapturedAt: z.string().datetime().nullable(),
	radiusMeters: z.number(),
	freshnessTtlMinutes: z.number(),
})

export const PresenceAnchorCaptureResultSchema = PresenceAnchorStatusResultSchema.extend({
	captured: z.boolean(),
})

export type PresenceBlockedReason = z.infer<typeof PresenceBlockedReasonEnum>
export type CapturePresenceInput = z.infer<typeof CapturePresenceInputSchema>
export type CapturePresenceAnchorInput = z.infer<typeof CapturePresenceAnchorInputSchema>
export type PresenceStatusInput = z.infer<typeof PresenceStatusInputSchema>
export type PresenceAnchorStatusInput = z.infer<typeof PresenceAnchorStatusInputSchema>
export type PresenceStatusResult = z.infer<typeof PresenceStatusResultSchema>
export type PresenceCaptureResult = z.infer<typeof PresenceCaptureResultSchema>
export type PresenceAnchorStatusResult = z.infer<typeof PresenceAnchorStatusResultSchema>
export type PresenceAnchorCaptureResult = z.infer<typeof PresenceAnchorCaptureResultSchema>
