import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateStaffOfwConsultationInputSchema,
	CreateStaffOfwConsultationResultSchema,
	StaffConsultationClientOptionSchema,
	StaffConsultationOpenSlotsInputSchema,
	StaffConsultationOpenSlotsResultSchema,
	StaffConsultationProfessionalOptionSchema,
	StaffConsultationSearchClientsInputSchema,
	StaffConsultationSearchProfessionalsInputSchema,
} from "./staff-consultations.schema.js"

export const staffConsultationsContract = {
	searchClients: oc
		.route({
			method: "GET",
			path: "/staff/consultations/clients",
			summary: "Search clients for OFW/international consultation booking",
			tags: ["Staff Consultations"],
		})
		.input(StaffConsultationSearchClientsInputSchema)
		.output(z.array(StaffConsultationClientOptionSchema)),

	searchProfessionals: oc
		.route({
			method: "GET",
			path: "/staff/consultations/professionals",
			summary: "Search consultation-capable ENPs/lawyers for OFW booking",
			tags: ["Staff Consultations"],
		})
		.input(StaffConsultationSearchProfessionalsInputSchema)
		.output(z.array(StaffConsultationProfessionalOptionSchema)),

	listOpenSlots: oc
		.route({
			method: "GET",
			path: "/staff/consultations/open-slots",
			summary: "List consultation open slots for a professional",
			tags: ["Staff Consultations"],
		})
		.input(StaffConsultationOpenSlotsInputSchema)
		.output(StaffConsultationOpenSlotsResultSchema),

	create: oc
		.route({
			method: "POST",
			path: "/staff/consultations",
			summary: "Create an instant confirmed OFW/international 30-min consultation",
			tags: ["Staff Consultations"],
		})
		.input(CreateStaffOfwConsultationInputSchema)
		.output(CreateStaffOfwConsultationResultSchema),
}
