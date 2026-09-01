import { oc } from "@orpc/contract"

import {
	AttestationTemplateSchema,
	ListAttestationTemplatesResponseSchema,
	ListAttestationTemplatesSchema,
	ResetAttestationTemplateSchema,
	TemplateReadinessInputSchema,
	TemplateReadinessResponseSchema,
	UpsertAttestationTemplateSchema,
} from "./ien-attestation.schema.js"

export const ienAttestationContract = {
	listTemplates: oc
		.route({
			method: "GET",
			path: "/ien-attestations/templates",
			summary: "List ENP notarial attestation templates",
			tags: ["IEN Attestations"],
		})
		.input(ListAttestationTemplatesSchema)
		.output(ListAttestationTemplatesResponseSchema),

	upsertTemplate: oc
		.route({
			method: "PUT",
			path: "/ien-attestations/templates",
			summary: "Create or update an ENP notarial attestation template",
			tags: ["IEN Attestations"],
		})
		.input(UpsertAttestationTemplateSchema)
		.output(AttestationTemplateSchema),

	resetTemplate: oc
		.route({
			method: "POST",
			path: "/ien-attestations/templates/reset",
			summary: "Reset an ENP notarial attestation template to the system default",
			tags: ["IEN Attestations"],
		})
		.input(ResetAttestationTemplateSchema)
		.output(AttestationTemplateSchema),

	templateReadiness: oc
		.route({
			method: "GET",
			path: "/ien-attestations/template-readiness",
			summary: "Resolve whether selected notarial acts have attestation template",
			tags: ["IEN Attestations"],
		})
		.input(TemplateReadinessInputSchema)
		.output(TemplateReadinessResponseSchema),
}
