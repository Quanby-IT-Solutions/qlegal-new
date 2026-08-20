import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	SecretaryAssignedEnpSchema,
	SecretaryOverviewSchema,
	SecretaryPaginatedAppointmentsSchema,
	SecretaryPaginatedDocumentReviewsSchema,
	SecretaryPaginatedEnbAccessRequestsSchema,
	SecretaryPaginatedQuicksignProjectsSchema,
	SecretaryPaginatedRegistryActsSchema,
	SecretaryReportsSchema,
	SecretaryScopedFilterInputSchema,
	SecretaryScopedListInputSchema,
} from "./secretary.schema.js"

export const secretaryContract = {
	assignedEnps: oc
		.route({
			method: "GET",
			path: "/secretary/assigned-enps",
			summary: "List ENPs assigned to the authenticated secretary",
			tags: ["Secretary"],
		})
		.output(z.array(SecretaryAssignedEnpSchema)),

	overview: oc
		.route({
			method: "GET",
			path: "/secretary/overview",
			summary: "Get secretary read-only overview metrics",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedFilterInputSchema)
		.output(SecretaryOverviewSchema),

	appointments: oc
		.route({
			method: "GET",
			path: "/secretary/appointments",
			summary: "List assigned ENP appointments for a secretary",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedAppointmentsSchema),

	documentReviews: oc
		.route({
			method: "GET",
			path: "/secretary/document-reviews",
			summary: "List assigned ENP document review requests for a secretary",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedDocumentReviewsSchema),

	quicksignProjects: oc
		.route({
			method: "GET",
			path: "/secretary/quicksign-projects",
			summary: "List assigned ENP QuickSign projects for a secretary",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedQuicksignProjectsSchema),

	enbAccessRequests: oc
		.route({
			method: "GET",
			path: "/secretary/enb-access-requests",
			summary: "List assigned ENP ENB access requests for a secretary",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedEnbAccessRequestsSchema),

	registryActs: oc
		.route({
			method: "GET",
			path: "/secretary/registry-acts",
			summary: "List assigned ENP registry acts for a secretary",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedRegistryActsSchema),

	reports: oc
		.route({
			method: "GET",
			path: "/secretary/reports",
			summary: "Get secretary read-only report rollups",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedFilterInputSchema)
		.output(SecretaryReportsSchema),
}
