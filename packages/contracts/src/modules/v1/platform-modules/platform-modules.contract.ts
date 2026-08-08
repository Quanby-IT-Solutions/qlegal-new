import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CommissionApplicationsModuleStatusSchema,
	SetCommissionApplicationsModuleSchema,
} from "./platform-modules.schema.js"

export const platformModulesContract = {
	getCommissionApplications: oc
		.route({
			method: "GET",
			path: "/platform-modules/commission-applications",
			summary: "Get Commission Applications module enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(CommissionApplicationsModuleStatusSchema),

	setCommissionApplications: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/commission-applications",
			summary: "Toggle Commission Applications module (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetCommissionApplicationsModuleSchema)
		.output(CommissionApplicationsModuleStatusSchema),
}
