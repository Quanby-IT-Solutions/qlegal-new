import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AppointmentIdSchema,
	AppointmentSchema,
	CreateAppointmentSchema,
	UpdateAppointmentStatusSchema,
} from "./appointments.schema.js"

export const appointmentsContract = {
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
