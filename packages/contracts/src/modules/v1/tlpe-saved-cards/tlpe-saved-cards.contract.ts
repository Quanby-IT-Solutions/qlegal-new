import { oc } from "@orpc/contract"

import {
	DeleteTlpeSavedCardResultSchema,
	ListTlpeSavedCardsResultSchema,
	SetDefaultTlpeSavedCardResultSchema,
	StartTlpeCardRegistrationResultSchema,
	TlpeSavedCardIdSchema,
} from "./tlpe-saved-cards.schema.js"

export const tlpeSavedCardsContract = {
	list: oc
		.route({
			method: "GET",
			path: "/tlpe-saved-cards",
			summary: "List AltPayNet saved cards for the current user",
			tags: ["TLPE Saved Cards"],
		})
		.output(ListTlpeSavedCardsResultSchema),

	startRegistration: oc
		.route({
			method: "POST",
			path: "/tlpe-saved-cards/register",
			summary: "Start hosted Card Registration (returns AltPayNet redirect URL)",
			tags: ["TLPE Saved Cards"],
		})
		.output(StartTlpeCardRegistrationResultSchema),

	delete: oc
		.route({
			method: "DELETE",
			path: "/tlpe-saved-cards/{id}",
			summary: "Delete a saved card (local + AltPayNet registration)",
			tags: ["TLPE Saved Cards"],
		})
		.input(TlpeSavedCardIdSchema)
		.output(DeleteTlpeSavedCardResultSchema),

	setDefault: oc
		.route({
			method: "POST",
			path: "/tlpe-saved-cards/{id}/default",
			summary: "Mark a saved card as the default payment card",
			tags: ["TLPE Saved Cards"],
		})
		.input(TlpeSavedCardIdSchema)
		.output(SetDefaultTlpeSavedCardResultSchema),
}
