import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	DeleteEnpSavedAddressResponseSchema,
	EnpSavedAddressIdSchema,
	EnpSavedAddressSchema,
} from "./enp-saved-addresses.schema.js"

export const enpSavedAddressesContract = {
	listMine: oc
		.route({
			method: "GET",
			path: "/enp-saved-addresses/me",
			summary: "List my saved meeting addresses, most recently used first (ENP only)",
			tags: ["ENP Saved Addresses"],
		})
		.input(z.object({}).optional())
		.output(z.array(EnpSavedAddressSchema)),

	delete: oc
		.route({
			method: "DELETE",
			path: "/enp-saved-addresses/{id}",
			summary: "Remove a saved meeting address (ENP only)",
			tags: ["ENP Saved Addresses"],
		})
		.input(EnpSavedAddressIdSchema)
		.output(DeleteEnpSavedAddressResponseSchema),
}
