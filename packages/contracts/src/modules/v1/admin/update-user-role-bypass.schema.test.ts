import { describe, expect, it } from "vitest"

import { v1Contract } from "../v1.contract.js"
import { AdminUpdateUserRoleSchema } from "./admin.schema.js"

const CASE_VARIANTS = [
	"Admin",
	"ADMIN",
	"super_admin ",
	"Super_Admin",
	"SUPER_ADMIN",
	"sub-org-admin",
	"Sub_Org_Admin",
]

describe("T-009 role-change case and batch bypasses", () => {
	it("rejects case and whitespace variants of privileged roles", () => {
		for (const role of CASE_VARIANTS) {
			expect(
				AdminUpdateUserRoleSchema.safeParse({
					userId: "u1",
					role,
					expectedCurrentRole: "client",
				}).success,
				role
			).toBe(false)
		}
		for (const expectedCurrentRole of ["Client", "CLIENT", " super_admin", "Super_Admin"]) {
			expect(
				AdminUpdateUserRoleSchema.safeParse({
					userId: "u1",
					role: "admin",
					expectedCurrentRole,
				}).success,
				expectedCurrentRole
			).toBe(false)
		}
	})

	it("rejects a batch body and a missing compare-and-swap token", () => {
		expect(
			AdminUpdateUserRoleSchema.safeParse({
				users: [{ userId: "u1", role: "super_admin", expectedCurrentRole: "client" }],
			}).success
		).toBe(false)
		expect(
			AdminUpdateUserRoleSchema.safeParse({
				userId: "u1",
				role: "super_admin",
			}).success
		).toBe(false)
	})

	it("exposes a single role-change route", () => {
		const admin = v1Contract.admin as unknown as Record<
			string,
			{ "~orpc"?: { route?: { path?: string; method?: string } } }
		>
		const roleRoutes = Object.entries(admin)
			.map(([name, procedure]) => ({
				name,
				path: procedure?.["~orpc"]?.route?.path,
				method: procedure?.["~orpc"]?.route?.method,
			}))
			.filter(route => route.path?.includes("role") || route.name.toLowerCase().includes("role"))
		expect(roleRoutes).toEqual([
			expect.objectContaining({
				name: "updateUserRole",
				path: "/v1/admin/users/role",
				method: "PUT",
			}),
		])
	})
})
