import { oc } from "@orpc/contract"

import {
	ConversationPreparedEnterpriseFormInputSchema,
	CreateConversationPreparedEnterpriseFormSchema,
	CreatePreparedEnterpriseFormSchema,
	CreatePreparedEnterpriseLinkResultSchema,
	CreatePreparedEnterpriseLinkSchema,
	CreateStandalonePreparedEnterpriseFormSchema,
	DeletePreparedEnterpriseDraftResultSchema,
	PreparedEnterpriseFormIdSchema,
	PreparedEnterpriseFormManagementSchema,
	PublicPreparedEnterpriseDocumentUploadResultSchema,
	PublicPreparedEnterpriseDocumentUploadSchema,
	PublicPreparedEnterpriseFormResolveSchema,
	PublicPreparedEnterpriseFormSubmitResultSchema,
	PublicPreparedEnterpriseFormSubmitSchema,
	PublicPreparedEnterpriseTokenInputSchema,
	RevokePreparedEnterpriseLinkResultSchema,
	RevokePreparedEnterpriseLinkSchema,
	SalesLeadPreparedEnterpriseFormInputSchema,
	UpdatePreparedEnterpriseFormSchema,
} from "./enterprise-prefilled-forms.schema.js"

/**
 * Sales management routes require the existing `sales` or `super_admin` role
 * guard in the backend. Anonymous routes are deliberately token-only.
 */
export const enterprisePrefilledFormsContract = {
	getBySalesLead: oc
		.route({
			method: "GET",
			path: "/sales-leads/{salesLeadId}/prepared-enterprise-form",
			summary: "Get a prepared enterprise form for a sales inquiry",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(SalesLeadPreparedEnterpriseFormInputSchema)
		.output(PreparedEnterpriseFormManagementSchema.nullable()),

	getByConversation: oc
		.route({
			method: "GET",
			path: "/messages/conversations/{conversationId}/prepared-enterprise-form",
			summary: "Get a prepared enterprise form for a QChat conversation",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(ConversationPreparedEnterpriseFormInputSchema)
		.output(PreparedEnterpriseFormManagementSchema.nullable()),

	createDraft: oc
		.route({
			method: "POST",
			path: "/sales-leads/{salesLeadId}/prepared-enterprise-form",
			summary: "Create a sales-prepared enterprise form draft",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(CreatePreparedEnterpriseFormSchema)
		.output(PreparedEnterpriseFormManagementSchema),

	createDraftForConversation: oc
		.route({
			method: "POST",
			path: "/messages/conversations/{conversationId}/prepared-enterprise-form",
			summary: "Create a sales-prepared enterprise form draft for a QChat conversation",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(CreateConversationPreparedEnterpriseFormSchema)
		.output(PreparedEnterpriseFormManagementSchema),

	createStandaloneDraft: oc
		.route({
			method: "POST",
			path: "/prepared-enterprise-forms",
			summary: "Create a standalone sales-prepared enterprise form draft",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(CreateStandalonePreparedEnterpriseFormSchema)
		.output(PreparedEnterpriseFormManagementSchema),

	getById: oc
		.route({
			method: "GET",
			path: "/prepared-enterprise-forms/{id}",
			summary: "Get a sales-prepared enterprise form by id",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(PreparedEnterpriseFormIdSchema)
		.output(PreparedEnterpriseFormManagementSchema),

	updateDraft: oc
		.route({
			method: "PATCH",
			path: "/prepared-enterprise-forms/{id}",
			summary: "Update a sales-prepared enterprise form draft",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(UpdatePreparedEnterpriseFormSchema)
		.output(PreparedEnterpriseFormManagementSchema),

	deleteDraft: oc
		.route({
			method: "DELETE",
			path: "/prepared-enterprise-forms/{id}",
			summary: "Delete a sales-prepared enterprise form draft",
			description: "Only draft prepared forms can be deleted.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(PreparedEnterpriseFormIdSchema)
		.output(DeletePreparedEnterpriseDraftResultSchema),

	createLink: oc
		.route({
			method: "POST",
			path: "/prepared-enterprise-forms/{id}/links",
			summary: "Create or replace a customer prepared-form link",
			description:
				"Sales operators and super-admin oversight only. The raw URL is returned once and is never available from later reads.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(CreatePreparedEnterpriseLinkSchema)
		.output(CreatePreparedEnterpriseLinkResultSchema),

	revokeLink: oc
		.route({
			method: "POST",
			path: "/prepared-enterprise-forms/{id}/links/{linkId}/revoke",
			summary: "Revoke a customer prepared-form link",
			description: "Sales operators and super-admin oversight only; revocation is idempotent.",
			tags: ["Sales Prepared Enterprise Forms"],
		})
		.input(RevokePreparedEnterpriseLinkSchema)
		.output(RevokePreparedEnterpriseLinkResultSchema),

	resolve: oc
		.route({
			method: "GET",
			path: "/enterprise-prepared-forms/{token}/resolve",
			summary: "Resolve a customer prepared enterprise form link",
			description: "Anonymous token-only route returning a sanitized customer form snapshot.",
			tags: ["Prepared Enterprise Forms"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(PublicPreparedEnterpriseTokenInputSchema)
		.output(PublicPreparedEnterpriseFormResolveSchema),

	uploadDocument: oc
		.route({
			method: "POST",
			path: "/enterprise-prepared-forms/{token}/documents",
			summary: "Upload a missing prepared enterprise form document",
			description:
				"Anonymous token-only PDF upload. The server resolves the token and binds the document to its prepared form and declared document type.",
			tags: ["Prepared Enterprise Forms"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(PublicPreparedEnterpriseDocumentUploadSchema)
		.output(PublicPreparedEnterpriseDocumentUploadResultSchema),

	submit: oc
		.route({
			method: "POST",
			path: "/enterprise-prepared-forms/{token}/submit",
			summary: "Submit a prepared enterprise form",
			description:
				"Anonymous token-only final submission. A successful result creates the final enterprise application and consumes the link.",
			tags: ["Prepared Enterprise Forms"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(PublicPreparedEnterpriseFormSubmitSchema)
		.output(PublicPreparedEnterpriseFormSubmitResultSchema),
}
