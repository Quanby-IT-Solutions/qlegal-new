import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	BulkScSyncInputSchema,
	BulkScSyncResultSchema,
	CreateRegistryActSchema,
	FinalizeSessionDraftInputSchema,
	RefreshRegistryNotarizedDocumentResultSchema,
	RegistryActIdSchema,
	RegistryActSchema,
} from "./registry.schema.js"

export const registryContract = {
	list: oc
		.route({
			method: "GET",
			path: "/registry",
			summary: "List registry acts",
			tags: ["Registry"],
		})
		.output(z.array(RegistryActSchema)),

	get: oc
		.route({
			method: "GET",
			path: "/registry/{id}",
			summary: "Get registry act by ID",
			tags: ["Registry"],
		})
		.input(RegistryActIdSchema)
		.output(RegistryActSchema),

	create: oc
		.route({
			method: "POST",
			path: "/registry",
			summary: "Create registry act",
			tags: ["Registry"],
		})
		.input(CreateRegistryActSchema)
		.output(RegistryActSchema),

	finalizeSessionDraft: oc
		.route({
			method: "POST",
			path: "/registry/finalize-session-draft",
			summary: "Persist a finalized session notarial act into the registry",
			tags: ["Registry"],
		})
		.input(FinalizeSessionDraftInputSchema)
		.output(RegistryActSchema),

	bulkScSync: oc
		.route({
			method: "POST",
			path: "/registry/sc-sync",
			summary: "Bulk submit acts for SC sync",
			tags: ["Registry"],
		})
		.input(BulkScSyncInputSchema)
		.output(BulkScSyncResultSchema),

	refreshNotarizedDocument: oc
		.route({
			method: "POST",
			path: "/registry/{id}/refresh-notarized-document",
			summary: "Resolve notarized PDF from DocOnChain for a registry act",
			tags: ["Registry"],
		})
		.input(RegistryActIdSchema)
		.output(RefreshRegistryNotarizedDocumentResultSchema),
}
