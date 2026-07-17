import { oc } from "@orpc/contract"

import {
	CreateFilterTermSchema,
	DeleteFilterTermResultSchema,
	FilterTermIdSchema,
	FilterTermListResultSchema,
	FilterTermSchema,
	ListFilterTermsSchema,
	SetFilterTermActiveSchema,
	UpdateFilterTermSchema,
} from "./content-filter.schema.js"

export const contentFilterContract = {
	list: oc
		.route({
			method: "GET",
			path: "/admin/filter-terms",
			summary: "List message filter terms",
			tags: ["Content Filter"],
		})
		.input(ListFilterTermsSchema)
		.output(FilterTermListResultSchema),

	create: oc
		.route({
			method: "POST",
			path: "/admin/filter-terms",
			summary: "Create a message filter term",
			tags: ["Content Filter"],
		})
		.input(CreateFilterTermSchema)
		.output(FilterTermSchema),

	update: oc
		.route({
			method: "PATCH",
			path: "/admin/filter-terms/{id}",
			summary: "Update a message filter term",
			tags: ["Content Filter"],
		})
		.input(UpdateFilterTermSchema)
		.output(FilterTermSchema),

	setActive: oc
		.route({
			method: "PATCH",
			path: "/admin/filter-terms/{id}/active",
			summary: "Activate or deactivate a message filter term",
			tags: ["Content Filter"],
		})
		.input(SetFilterTermActiveSchema)
		.output(FilterTermSchema),

	delete: oc
		.route({
			method: "DELETE",
			path: "/admin/filter-terms/{id}",
			summary: "Delete a message filter term",
			tags: ["Content Filter"],
		})
		.input(FilterTermIdSchema)
		.output(DeleteFilterTermResultSchema),
}
