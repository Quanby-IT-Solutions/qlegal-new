import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateMaintenanceWindowSchema,
	ListMaintenanceWindowsInputSchema,
	MaintenanceWindowSchema,
	UserMaintenanceNoticesInputSchema,
} from "./maintenance.schema.js"

export const maintenanceContract = {
	listForAdmin: oc
		.route({
			method: "GET",
			path: "/admin/maintenance",
			summary: "List scheduled maintenance windows (admin)",
			tags: ["Maintenance"],
		})
		.input(ListMaintenanceWindowsInputSchema)
		.output(z.array(MaintenanceWindowSchema)),

	createForAdmin: oc
		.route({
			method: "POST",
			path: "/admin/maintenance",
			summary: "Create scheduled maintenance window (admin)",
			tags: ["Maintenance"],
		})
		.input(CreateMaintenanceWindowSchema)
		.output(MaintenanceWindowSchema),

	listForUser: oc
		.route({
			method: "GET",
			path: "/maintenance/notices",
			summary: "List upcoming maintenance notices for the current user",
			tags: ["Maintenance"],
		})
		.input(UserMaintenanceNoticesInputSchema)
		.output(z.array(MaintenanceWindowSchema)),
}
