import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	AdminDashboardStatsSchema,
	AdminGrantExamRetakeResultSchema,
	AdminGrantExamRetakeSchema,
	AdminIdentityAuditSchema,
	AdminReviewIdentitySchema,
	AdminScSyncStatusSchema,
	AdminUpdateUserRoleSchema,
	AdminUserSchema,
} from "./admin.schema.js"

export const adminContract = {
	dashboard: oc
		.route({
			method: "GET",
			path: "/admin/dashboard",
			summary: "Get admin dashboard stats",
			tags: ["Admin"],
		})
		.output(AdminDashboardStatsSchema),

	listUsers: oc
		.route({
			method: "GET",
			path: "/admin/users",
			summary: "List all users (admin)",
			tags: ["Admin"],
		})
		.output(z.array(AdminUserSchema)),

	updateUserRole: oc
		.route({
			method: "PUT",
			path: "/admin/users/role",
			summary: "Update user role",
			tags: ["Admin"],
		})
		.input(AdminUpdateUserRoleSchema)
		.output(AdminUserSchema),

	identityAudits: oc
		.route({
			method: "GET",
			path: "/admin/identity-audits",
			summary: "List identity verification audits",
			tags: ["Admin"],
		})
		.output(z.array(AdminIdentityAuditSchema)),

	reviewIdentity: oc
		.route({
			method: "POST",
			path: "/admin/identity-audits/review",
			summary: "Review identity verification",
			tags: ["Admin"],
		})
		.input(AdminReviewIdentitySchema)
		.output(AdminIdentityAuditSchema),

	scSyncStatus: oc
		.route({
			method: "GET",
			path: "/admin/sc-sync",
			summary: "Get SC sync statuses",
			tags: ["Admin"],
		})
		.output(z.array(AdminScSyncStatusSchema)),

	grantExamRetake: oc
		.route({
			method: "POST",
			path: "/admin/exam-retake-grant",
			summary: "Grant a paid exam retake via admin override (audited)",
			tags: ["Admin"],
		})
		.input(AdminGrantExamRetakeSchema)
		.output(AdminGrantExamRetakeResultSchema),
}
