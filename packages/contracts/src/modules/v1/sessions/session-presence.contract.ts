import { oc } from "@orpc/contract"

import {
	CapturePresenceAnchorInputSchema,
	CapturePresenceInputSchema,
	PresenceAnchorCaptureResultSchema,
	PresenceAnchorStatusInputSchema,
	PresenceAnchorStatusResultSchema,
	PresenceCaptureResultSchema,
	PresenceStatusInputSchema,
	PresenceStatusResultSchema,
} from "./session-presence.schema.js"

/**
 * Presence gate routes for in-person QuickSign IEN signing. Nested under
 * `session.presence.*` alongside the existing lobby location/liveness flow.
 */
export const sessionPresenceContract = {
	captureEnpAnchor: oc
		.route({
			method: "POST",
			path: "/sessions/presence/enp-anchor",
			summary: "Capture ENP anchor location before IEN in-person signing starts",
			tags: ["Sessions"],
		})
		.input(CapturePresenceAnchorInputSchema)
		.output(PresenceAnchorCaptureResultSchema),

	getEnpAnchorStatus: oc
		.route({
			method: "GET",
			path: "/sessions/presence/enp-anchor/status",
			summary: "Read ENP anchor readiness for IEN in-person signing",
			tags: ["Sessions"],
		})
		.input(PresenceAnchorStatusInputSchema)
		.output(PresenceAnchorStatusResultSchema),

	capturePresence: oc
		.route({
			method: "POST",
			path: "/sessions/presence/capture",
			summary: "Persist this party's verified GPS + compute proximity to the counterpart",
			tags: ["Sessions"],
		})
		.input(CapturePresenceInputSchema)
		.output(PresenceCaptureResultSchema),

	getPresenceStatus: oc
		.route({
			method: "GET",
			path: "/sessions/presence/status",
			summary: "Poll mutual presence gate state for the in-person sign page",
			tags: ["Sessions"],
		})
		.input(PresenceStatusInputSchema)
		.output(PresenceStatusResultSchema),
}
