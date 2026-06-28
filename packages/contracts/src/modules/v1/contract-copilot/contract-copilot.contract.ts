import { oc } from "@orpc/contract"

import {
	CreateContractCopilotInputSchema,
	CreateContractCopilotResultSchema,
	ReviewContractCopilotInputSchema,
	ReviewContractCopilotResultSchema,
	SuggestContractCopilotInputSchema,
	SuggestContractCopilotResultSchema,
} from "./contract-copilot.schema.js"

export const contractCopilotContract = {
	create: oc
		.route({
			method: "POST",
			path: "/contract-copilot/create",
			summary: "Create an AI-assisted contract draft",
			tags: ["Contract Copilot"],
		})
		.input(CreateContractCopilotInputSchema)
		.output(CreateContractCopilotResultSchema),

	suggest: oc
		.route({
			method: "POST",
			path: "/contract-copilot/suggest",
			summary: "Suggest AI-assisted clause rewrites",
			tags: ["Contract Copilot"],
		})
		.input(SuggestContractCopilotInputSchema)
		.output(SuggestContractCopilotResultSchema),

	review: oc
		.route({
			method: "POST",
			path: "/contract-copilot/review",
			summary: "Review a contract for risks",
			tags: ["Contract Copilot"],
		})
		.input(ReviewContractCopilotInputSchema)
		.output(ReviewContractCopilotResultSchema),
}
