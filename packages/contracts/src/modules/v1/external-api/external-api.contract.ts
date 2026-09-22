import { oc } from "@orpc/contract"

import {
	GetIntegrationEnpInputSchema,
	IntegrationEnpProfileSchema,
	ListIntegrationEnpsInputSchema,
	ListIntegrationEnpsResultSchema,
} from "./external-api.schema.js"

export const externalApiContract = {
	listEnps: oc
		.route({
			method: "GET",
			path: "/external/enps",
			summary: "List ENP profiles for external integrators (API key auth)",
			tags: ["External API"],
		})
		.input(ListIntegrationEnpsInputSchema)
		.output(ListIntegrationEnpsResultSchema),

	getEnp: oc
		.route({
			method: "GET",
			path: "/external/enps/{id}",
			summary: "Get a single ENP profile by user id (API key auth)",
			tags: ["External API"],
		})
		.input(GetIntegrationEnpInputSchema)
		.output(IntegrationEnpProfileSchema),
}
