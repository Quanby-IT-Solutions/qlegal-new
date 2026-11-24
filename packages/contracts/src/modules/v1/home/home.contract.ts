import { oc } from "@orpc/contract"
import { z } from "zod"

import { HomeDemoVideoSchema, LiveFacilityAnalyticsSchema } from "./home.schema.js"

export const homeContract = {
	/**
	 * Signed URL for the public landing-page demo video (S3 private object).
	 * GET /home/demo-video
	 */
	getDemoVideo: oc
		.route({
			method: "GET",
			path: "/home/demo-video",
			summary: "Get signed home demo video URL",
			description:
				"Returns a short-lived S3 presigned GET URL for the landing-page product demo MP4 using server credentials. No authentication required.",
			tags: ["Home"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(z.object({}).default({}))
		.output(HomeDemoVideoSchema),

	/**
	 * Live facility snapshot for the NotarioPH homepage and the customer service platform.
	 * GET /home/live-analytics
	 */
	getLiveAnalytics: oc
		.route({
			method: "GET",
			path: "/home/live-analytics",
			summary:
				"Live facility analytics (online lawyers and ENPs, ongoing sessions, average notarization time)",
			description:
				"Public aggregate counts. Online means a presence heartbeat in the last 3 minutes. Average notarization time is the mean session length of notarizations that ended in the last 30 days.",
			tags: ["Home"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(z.object({}).default({}))
		.output(LiveFacilityAnalyticsSchema),
}
