import { oc } from "@orpc/contract"

import {
	ConnectEsnappedAccountInputSchema,
	EsnappedAccountStatusSchema,
} from "./esnapped-account.schema.js"

export const esnappedAccountContract = {
	status: oc
		.route({
			method: "GET",
			path: "/esnapped-account",
			summary: "Get the signed-in ENP's e-Snapped account status",
			tags: ["e-Snapped"],
		})
		.output(EsnappedAccountStatusSchema),

	connect: oc
		.route({
			method: "POST",
			path: "/esnapped-account",
			summary: "Verify and save the ENP's e-Snapped API credentials",
			tags: ["e-Snapped"],
		})
		.input(ConnectEsnappedAccountInputSchema)
		.output(EsnappedAccountStatusSchema),

	reverify: oc
		.route({
			method: "POST",
			path: "/esnapped-account/reverify",
			summary: "Re-check the saved e-Snapped credentials",
			tags: ["e-Snapped"],
		})
		.output(EsnappedAccountStatusSchema),

	disconnect: oc
		.route({
			method: "DELETE",
			path: "/esnapped-account",
			summary: "Remove the ENP's saved e-Snapped credentials",
			tags: ["e-Snapped"],
		})
		.output(EsnappedAccountStatusSchema),
}
