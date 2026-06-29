import { oc } from "@orpc/contract"

import {
	ChatContractCopilotInputSchema,
	ChatContractCopilotResultSchema,
	CreateContractCopilotInputSchema,
	CreateContractCopilotResultSchema,
	ReviewContractCopilotInputSchema,
	ReviewContractCopilotResultSchema,
	ReviseContractCopilotInputSchema,
	ReviseContractCopilotResultSchema,
	SuggestContractCopilotInputSchema,
	SuggestContractCopilotResultSchema,
} from "./contract-copilot.schema.js"

export const contractCopilotContract = {
	chat: oc
		.route({
			method: "POST",
			path: "/contract-copilot/chat",
			summary: "Have a normal Contract Copilot conversation",
			tags: ["Contract Copilot"],
		})
		.input(ChatContractCopilotInputSchema)
		.output(ChatContractCopilotResultSchema),

	create: oc
		.route({
			method: "POST",
			path: "/contract-copilot/create",
			summary: "Create an AI-assisted contract draft",
			tags: ["Contract Copilot"],
		})
		.input(CreateContractCopilotInputSchema)
		.output(CreateContractCopilotResultSchema),

	revise: oc
		.route({
			method: "POST",
			path: "/contract-copilot/revise",
			summary: "Revise an AI-assisted contract draft",
			tags: ["Contract Copilot"],
		})
		.input(ReviseContractCopilotInputSchema)
		.output(ReviseContractCopilotResultSchema),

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
