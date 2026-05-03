import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateQuicksignProjectSchema,
	QuicksignIdSchema,
	QuicksignProjectSchema,
} from "./quicksign.schema.js"

export const quicksignContract = {
	list: oc
		.route({
			method: "GET",
			path: "/quicksign",
			summary: "List QuickSign projects",
			tags: ["QuickSign"],
		})
		.output(z.array(QuicksignProjectSchema)),

	get: oc
		.route({
			method: "GET",
			path: "/quicksign/{id}",
			summary: "Get QuickSign project by ID",
			tags: ["QuickSign"],
		})
		.input(QuicksignIdSchema)
		.output(QuicksignProjectSchema),

	create: oc
		.route({
			method: "POST",
			path: "/quicksign",
			summary: "Create QuickSign project",
			tags: ["QuickSign"],
		})
		.input(CreateQuicksignProjectSchema)
		.output(QuicksignProjectSchema),
}
