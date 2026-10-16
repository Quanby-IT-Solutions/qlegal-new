import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AppointmentSchema,
	GetMyEnpAvailabilityResultSchema,
} from "../appointments/appointments.schema.js"
import {
	CreateSecretaryDocumentReviewInputSchema,
	CreateSecretaryReassignmentProposalInputSchema,
	FinalizeSecretaryCancellationInputSchema,
	SecretaryAssignedEnpSchema,
	SecretaryDocumentReviewSchema,
	SecretaryEnpAvailabilityInputSchema,
	SecretaryFirmClientSchema,
	SecretaryFirmClientsInputSchema,
	SecretaryOverviewSchema,
	SecretaryPaginatedAppointmentsSchema,
	SecretaryPaginatedCancelledAppointmentsSchema,
	SecretaryPaginatedDocumentReviewsSchema,
	SecretaryPaginatedEnbAccessRequestsSchema,
	SecretaryPaginatedQuicksignProjectsSchema,
	SecretaryPaginatedReassignmentsSchema,
	SecretaryPaginatedRegistryActsSchema,
	SecretaryReassignmentCandidateSchema,
	SecretaryReportsSchema,
	SecretaryScopedFilterInputSchema,
	SecretaryScopedListInputSchema,
	SecretaryUpdateEnpAvailabilitySchema,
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

	cancelledAppointments: oc
		.route({
			method: "GET",
			path: "/secretary/appointments/cancelled",
			summary: "List ENP-cancelled appointments that can be reassigned by a secretary",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedCancelledAppointmentsSchema),

	appointmentReassignments: oc
		.route({
			method: "GET",
			path: "/secretary/appointment-reassignments",
			summary: "List ENP reassignment proposals for active and history views",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedReassignmentsSchema),

	reassignmentCandidates: oc
		.route({
			method: "GET",
			path: "/secretary/appointments/{appointmentId}/reassignment-candidates",
			summary: "List replacement ENP candidates for a cancelled appointment",
			tags: ["Secretary"],
		})
		.input(z.object({ appointmentId: z.string().min(1) }))
		.output(z.array(SecretaryReassignmentCandidateSchema)),

	createReassignmentProposal: oc
		.route({
			method: "POST",
			path: "/secretary/appointments/{appointmentId}/reassignment-proposals",
			summary: "Propose a replacement ENP for an ENP-cancelled appointment",
			tags: ["Secretary"],
		})
		.input(CreateSecretaryReassignmentProposalInputSchema)
		.output(SecretaryPaginatedCancelledAppointmentsSchema.shape.items.element),

	finalizeCancellation: oc
		.route({
			method: "POST",
			path: "/secretary/appointments/{appointmentId}/finalize-cancellation",
			summary: "Close an ENP-cancelled appointment without reassignment",
			tags: ["Secretary"],
		})
		.input(FinalizeSecretaryCancellationInputSchema)
		.output(AppointmentSchema),

	firmClients: oc
		.route({
			method: "GET",
			path: "/secretary/firm-clients",
			summary: "List firm clients the secretary can upload documents for",
			tags: ["Secretary"],
		})
		.input(SecretaryFirmClientsInputSchema)
		.output(z.array(SecretaryFirmClientSchema)),

	documentReviews: oc
		.route({
			method: "GET",
			path: "/secretary/document-reviews",
			summary: "List assigned ENP document review requests for a secretary",
			tags: ["Secretary"],
		})
		.input(SecretaryScopedListInputSchema)
		.output(SecretaryPaginatedDocumentReviewsSchema),

	createDocumentReview: oc
		.route({
			method: "POST",
			path: "/secretary/document-reviews",
			summary: "Upload documents on behalf of a firm client and create a pending review",
			tags: ["Secretary"],
		})
		.input(CreateSecretaryDocumentReviewInputSchema)
		.output(SecretaryDocumentReviewSchema),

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

	enpAvailability: oc
		.route({
			method: "GET",
			path: "/secretary/enp-availability",
			summary:
				"Read notarization and consultation hours for an ENP in the secretary sub-organization",
			tags: ["Secretary"],
		})
		.input(SecretaryEnpAvailabilityInputSchema)
		.output(GetMyEnpAvailabilityResultSchema),

	updateEnpAvailability: oc
		.route({
			method: "PUT",
			path: "/secretary/enp-availability",
			summary:
				"Save notarization or consultation hours for an ENP in the secretary sub-organization",
			tags: ["Secretary"],
		})
		.input(SecretaryUpdateEnpAvailabilitySchema)
		.output(GetMyEnpAvailabilityResultSchema),
}
