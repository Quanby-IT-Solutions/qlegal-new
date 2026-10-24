import { oc } from "@orpc/contract"

import {
	GetIntegrationEnpInputSchema,
	GetIntegrationQreditUsageSummaryInputSchema,
	IntegrationEnpProfileSchema,
	IntegrationQreditUsageSummaryResultSchema,
	ListIntegrationEnpsInputSchema,
	ListIntegrationEnpsResultSchema,
	ListIntegrationQreditUsageInputSchema,
	ListIntegrationQreditUsageResultSchema,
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

	listQreditUsage: oc
		.route({
			method: "GET",
			path: "/external/billing/qredit-usage",
			summary:
				"List ENP Qredit charges in a period, tagged IEN / REN / consultation (API key auth, billing:read)",
			tags: ["External API"],
		})
		.input(ListIntegrationQreditUsageInputSchema)
		.output(ListIntegrationQreditUsageResultSchema),

	getQreditUsageSummary: oc
		.route({
			method: "GET",
			path: "/external/billing/qredit-usage/summary",
			summary:
				"Per-ENP Qredit usage totals by service and charge type for a period (API key auth, billing:read)",
			tags: ["External API"],
		})
		.input(GetIntegrationQreditUsageSummaryInputSchema)
		.output(IntegrationQreditUsageSummaryResultSchema),
}
