import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	SecretaryAppointmentRowSchema,
	SecretaryDocumentReviewRowSchema,
	SecretaryEnbAccessRowSchema,
	SecretaryListInputSchema,
	SecretaryOverviewSchema,
	SecretaryQuicksignRowSchema,
	SecretaryRegistryActRowSchema,
	SecretaryReportSchema,
} from "./secretary.schema.js"

export const secretaryContract = {
	overview: oc
		.route({
			method: "GET",
			path: "/secretary/overview",
			summary: "Secretary overview metrics for assigned ENPs",
			tags: ["Secretary"],
		})
		.input(SecretaryListInputSchema.pick({ enpUserId: true }).partial())
		.output(SecretaryOverviewSchema),

	appointments: oc
		.route({
			method: "GET",
			path: "/secretary/appointments",
			summary: "Read-only assigned ENP appointment list",
			tags: ["Secretary"],
		})
		.input(SecretaryListInputSchema)
		.output(z.array(SecretaryAppointmentRowSchema)),

	documentReviews: oc
		.route({
			method: "GET",
			path: "/secretary/document-reviews",
			summary: "Read-only assigned ENP document review request list",
			tags: ["Secretary"],
		})
		.input(SecretaryListInputSchema)
		.output(z.array(SecretaryDocumentReviewRowSchema)),

	quicksign: oc
		.route({
			method: "GET",
			path: "/secretary/quicksign",
			summary: "Read-only assigned ENP QuickSign project list",
			tags: ["Secretary"],
		})
		.input(SecretaryListInputSchema)
		.output(z.array(SecretaryQuicksignRowSchema)),

	enbAccess: oc
		.route({
			method: "GET",
			path: "/secretary/enb-access",
			summary: "Read-only assigned ENP ENB access request list",
			tags: ["Secretary"],
		})
		.input(SecretaryListInputSchema)
		.output(z.array(SecretaryEnbAccessRowSchema)),

	registry: oc
		.route({
			method: "GET",
			path: "/secretary/registry",
			summary: "Read-only assigned ENP registry act list",
			tags: ["Secretary"],
		})
		.input(SecretaryListInputSchema)
		.output(z.array(SecretaryRegistryActRowSchema)),

	reports: oc
		.route({
			method: "GET",
			path: "/secretary/reports",
			summary: "Secretary analytics for assigned ENPs",
			tags: ["Secretary"],
		})
		.input(SecretaryListInputSchema.pick({ enpUserId: true, from: true, to: true }).partial())
		.output(SecretaryReportSchema),
}
