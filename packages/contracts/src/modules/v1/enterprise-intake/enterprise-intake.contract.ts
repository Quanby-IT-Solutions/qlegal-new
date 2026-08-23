import { oc } from "@orpc/contract"

import {
	CreateEnterpriseIntakeTokenSchema,
	EnterpriseIntakeEnpTemplateOptionSchema,
	EnterpriseIntakeResolveSchema,
	EnterpriseIntakeSubmitResultSchema,
	EnterpriseIntakeSubmitSchema,
	EnterpriseIntakeTokenIdSchema,
	EnterpriseIntakeTokenParamSchema,
	EnterpriseIntakeTokenSchema,
	EnterpriseIntakeWorkflowSchema,
	ListEnterpriseIntakeEnpsResultSchema,
	ListEnterpriseIntakeEnpTemplatesInputSchema,
	ListEnterpriseIntakeEnpTemplatesResultSchema,
	ListEnterpriseIntakeSubmissionsInputSchema,
	ListEnterpriseIntakeSubmissionsResultSchema,
	ListEnterpriseIntakeTokensInputSchema,
	ListEnterpriseIntakeTokensResultSchema,
	RegisterEnterpriseIntakeTemplateSchema,
	RevokeEnterpriseIntakeTokenResultSchema,
	UpsertEnterpriseIntakeWorkflowSchema,
} from "./enterprise-intake.schema.js"

export const enterpriseIntakeContract = {
	getWorkflow: oc
		.route({
			method: "GET",
			path: "/enterprise-intake/workflow",
			summary: "Get enterprise intake workflow for the signed-in sub-org admin",
			tags: ["Enterprise Intake"],
		})
		.output(EnterpriseIntakeWorkflowSchema.nullable()),

	upsertWorkflow: oc
		.route({
			method: "PUT",
			path: "/enterprise-intake/workflow",
			summary: "Create or update enterprise intake workflow",
			tags: ["Enterprise Intake"],
		})
		.input(UpsertEnterpriseIntakeWorkflowSchema)
		.output(EnterpriseIntakeWorkflowSchema),

	listTokens: oc
		.route({
			method: "GET",
			path: "/enterprise-intake/tokens",
			summary: "List employee intake QR tokens for the sub-org",
			tags: ["Enterprise Intake"],
		})
		.input(ListEnterpriseIntakeTokensInputSchema)
		.output(ListEnterpriseIntakeTokensResultSchema),

	createToken: oc
		.route({
			method: "POST",
			path: "/enterprise-intake/tokens",
			summary: "Generate a labeled employee intake QR token",
			tags: ["Enterprise Intake"],
		})
		.input(CreateEnterpriseIntakeTokenSchema)
		.output(EnterpriseIntakeTokenSchema),

	revokeToken: oc
		.route({
			method: "POST",
			path: "/enterprise-intake/tokens/{id}/revoke",
			summary: "Revoke an employee intake QR token",
			tags: ["Enterprise Intake"],
		})
		.input(EnterpriseIntakeTokenIdSchema)
		.output(RevokeEnterpriseIntakeTokenResultSchema),

	listSubOrgEnps: oc
		.route({
			method: "GET",
			path: "/enterprise-intake/enps",
			summary: "List certified ENPs in the sub-org for workflow configuration",
			tags: ["Enterprise Intake"],
		})
		.output(ListEnterpriseIntakeEnpsResultSchema),

	listEnpTemplates: oc
		.route({
			method: "GET",
			path: "/enterprise-intake/enp-templates",
			summary: "List validated DOCX legal templates for a certified ENP in the sub-org",
			tags: ["Enterprise Intake"],
		})
		.input(ListEnterpriseIntakeEnpTemplatesInputSchema)
		.output(ListEnterpriseIntakeEnpTemplatesResultSchema),

	registerTemplate: oc
		.route({
			method: "POST",
			path: "/enterprise-intake/templates",
			summary: "Upload and register a firm DOCX intake template for the designated ENP",
			tags: ["Enterprise Intake"],
		})
		.input(RegisterEnterpriseIntakeTemplateSchema)
		.output(EnterpriseIntakeEnpTemplateOptionSchema),

	listSubmissions: oc
		.route({
			method: "GET",
			path: "/enterprise-intake/submissions",
			summary: "List enterprise intake submissions for the sub-org admin",
			tags: ["Enterprise Intake"],
		})
		.input(ListEnterpriseIntakeSubmissionsInputSchema)
		.output(ListEnterpriseIntakeSubmissionsResultSchema),

	resolve: oc
		.route({
			method: "GET",
			path: "/enterprise-intake/{token}/resolve",
			summary: "Resolve an enterprise intake token (public)",
			tags: ["Enterprise Intake"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(EnterpriseIntakeTokenParamSchema)
		.output(EnterpriseIntakeResolveSchema),

	submit: oc
		.route({
			method: "POST",
			path: "/enterprise-intake/{token}/submit",
			summary: "Submit enterprise intake form (authenticated client)",
			tags: ["Enterprise Intake"],
		})
		.input(EnterpriseIntakeSubmitSchema)
		.output(EnterpriseIntakeSubmitResultSchema),
}
