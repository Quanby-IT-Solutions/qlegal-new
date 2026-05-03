import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	NotarialSessionSchema,
	SessionIdSchema,
	UpdateSessionStatusSchema,
} from "./sessions.schema.js"

export const sessionsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/sessions",
			summary: "List notarial sessions",
			tags: ["Sessions"],
		})
		.output(z.array(NotarialSessionSchema)),

	get: oc
		.route({
			method: "GET",
			path: "/sessions/{id}",
			summary: "Get session by ID",
			tags: ["Sessions"],
		})
		.input(SessionIdSchema)
		.output(NotarialSessionSchema),

	updateStatus: oc
		.route({
			method: "PUT",
			path: "/sessions/{id}/status",
			summary: "Update session status",
			tags: ["Sessions"],
		})
		.input(UpdateSessionStatusSchema)
		.output(NotarialSessionSchema),
}
