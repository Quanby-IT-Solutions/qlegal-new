import { oc } from "@orpc/contract"
import { z } from "zod"

import { HomeDemoVideoSchema } from "./home.schema.js"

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
}
