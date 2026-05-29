import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AppointmentAttachmentSchema,
	AppointmentIdSchema,
	AppointmentSchema,
	CreateAppointmentSchema,
	CreateMeetingDocumentProjectInputSchema,
	DeleteMeetingDocumentResultSchema,
	DirectorySearchSchema,
	LinkMeetingDocumentInputSchema,
	MeetingDocumentFileInputSchema,
	UpdateMeetingDocumentFeeInputSchema,
	NotaryDirectoryEntrySchema,
	ResolveBookingInviteInputSchema,
	ResolvedBookingInviteSchema,
	RotateBookingInviteResponseSchema,
	UpdateAppointmentStatusSchema,
} from "./appointments.schema.js"

export const appointmentsContract = {
	searchDirectory: oc
		.route({
			method: "GET",
			path: "/appointments/directory",
			summary: "Search certified ENPs for booking",
			tags: ["Appointments"],
		})
		.input(DirectorySearchSchema)
		.output(z.array(NotaryDirectoryEntrySchema)),

	resolveBookingInvite: oc
		.route({
			method: "GET",
			path: "/appointments/booking-invite/resolve",
			summary: "Resolve ENP booking invite token",
			tags: ["Appointments"],
		})
		.input(ResolveBookingInviteInputSchema)
		.output(ResolvedBookingInviteSchema),

	rotateBookingInvite: oc
		.route({
			method: "POST",
			path: "/appointments/booking-invite",
			summary: "Rotate ENP booking invite link token",
			tags: ["Appointments"],
		})
		.output(RotateBookingInviteResponseSchema),

	list: oc
		.route({
			method: "GET",
			path: "/appointments",
			summary: "List appointments",
			tags: ["Appointments"],
		})
		.output(z.array(AppointmentSchema)),

	get: oc
		.route({
			method: "GET",
			path: "/appointments/{id}",
			summary: "Get appointment by ID",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(AppointmentSchema),

	listAttachments: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/attachments",
			summary: "List file attachments linked to this appointment (for session review)",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(z.array(AppointmentAttachmentSchema)),

	linkMeetingDocument: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting-documents",
			summary: "Link an uploaded file to the appointment during a live session (ENP only)",
			tags: ["Appointments"],
		})
		.input(LinkMeetingDocumentInputSchema)
		.output(AppointmentAttachmentSchema),

	createMeetingDocumentProject: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting-documents/{fileObjectId}/create-project",
			summary: "Provision DocOnChain project for a previously-linked meeting document (ENP only)",
			tags: ["Appointments"],
		})
		.input(CreateMeetingDocumentProjectInputSchema)
		.output(AppointmentAttachmentSchema),

	updateMeetingDocumentFee: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/meeting-documents/{fileObjectId}/fee",
			summary: "Update notarization fee for a meeting document (ENP only)",
			tags: ["Appointments"],
		})
		.input(UpdateMeetingDocumentFeeInputSchema)
		.output(AppointmentAttachmentSchema),

	deleteMeetingDocument: oc
		.route({
			method: "DELETE",
			path: "/appointments/{id}/meeting-documents/{fileObjectId}",
			summary: "Remove a meeting document before signers are assigned (ENP only)",
			tags: ["Appointments"],
		})
		.input(MeetingDocumentFileInputSchema)
		.output(DeleteMeetingDocumentResultSchema),

	create: oc
		.route({
			method: "POST",
			path: "/appointments",
			summary: "Create appointment",
			tags: ["Appointments"],
		})
		.input(CreateAppointmentSchema)
		.output(AppointmentSchema),

	updateStatus: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/status",
			summary: "Update appointment status",
			tags: ["Appointments"],
		})
		.input(UpdateAppointmentStatusSchema)
		.output(AppointmentSchema),
}
