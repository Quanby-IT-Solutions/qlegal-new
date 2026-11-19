import { oc } from "@orpc/contract"

import {
	GetIntegrationEnpInputSchema,
	GetIntegrationEnterpriseClientInputSchema,
	GetIntegrationQreditUsageSummaryInputSchema,
	IntegrationEnpProfileSchema,
	IntegrationEnterpriseClientSchema,
	IntegrationQreditUsageSummaryResultSchema,
	ListIntegrationEnpsInputSchema,
	ListIntegrationEnpsResultSchema,
	ListIntegrationEnpTaxStatusInputSchema,
	ListIntegrationEnpTaxStatusResultSchema,
	ListIntegrationEnterpriseClientsInputSchema,
	ListIntegrationEnterpriseClientsResultSchema,
	ListIntegrationQreditUsageInputSchema,
	ListIntegrationQreditUsageResultSchema,
} from "./external-api.schema.js"

export const externalApiContract = {
	listEnps: oc
		.route({
			method: "GET",
			path: "/external/enps",
			summary: "List ENP profiles for external integrators (API key auth)",
			description:
				"Each item keeps the existing ENP profile fields and adds accountRoleBadge, commissionCertificateStatus, lawyerVerificationStatus, accountTier, and firmSubOrg for billing classification.",
			tags: ["External API"],
		})
		.input(ListIntegrationEnpsInputSchema)
		.output(ListIntegrationEnpsResultSchema),

	getEnp: oc
		.route({
			method: "GET",
			path: "/external/enps/{id}",
			summary: "Get a single ENP profile by user id (API key auth)",
			description:
				"Same profile as the list, including accountRoleBadge, commissionCertificateStatus, lawyerVerificationStatus, accountTier, and firmSubOrg.",
			tags: ["External API"],
		})
		.input(GetIntegrationEnpInputSchema)
		.output(IntegrationEnpProfileSchema),

	listEnterpriseClients: oc
		.route({
			method: "GET",
			path: "/external/enterprise-clients",
			summary: "List enterprise clients with no ENP profile (API key auth)",
			description:
				"Users with no enp_profiles row who are a client of a firm, a sub_org_admin of a firm, or account_tier enterprise. Same enps:read API key as the ENP directory.",
			tags: ["External API"],
		})
		.input(ListIntegrationEnterpriseClientsInputSchema)
		.output(ListIntegrationEnterpriseClientsResultSchema),

	getEnterpriseClient: oc
		.route({
			method: "GET",
			path: "/external/enterprise-clients/{id}",
			summary: "Get one enterprise client with no ENP profile (API key auth)",
			description:
				"Same item as the enterprise-client list. 404 when the user is deleted, has an ENP profile, or is not an enterprise client.",
			tags: ["External API"],
		})
		.input(GetIntegrationEnterpriseClientInputSchema)
		.output(IntegrationEnterpriseClientSchema),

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

	listEnpTaxStatus: oc
		.route({
			method: "GET",
			path: "/external/billing/enp-tax-status",
			summary:
				"List ENP VAT registration and TIN for external billing (API key auth, billing:read)",
			description:
				"Same page and limit as GET /external/enps, and the same ENPs as that list with includeDeleted false. enpId is items[].id from GET /external/enps. vatRate is 0.12 when vatRegistrationType is vat, otherwise 0.",
			tags: ["External API"],
		})
		.input(ListIntegrationEnpTaxStatusInputSchema)
		.output(ListIntegrationEnpTaxStatusResultSchema),
}
