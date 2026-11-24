import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { canViewAppointmentAsUsageOperator } from "./appointment-operator-read-access"

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	firmSubOrgIdForEnpUser: jest.fn(async () => null),
}))

function ctx(
	overrides: Partial<Pick<QlegalSessionContext, "role" | "subOrgIds">>
): Pick<QlegalSessionContext, "role" | "subOrgIds"> {
	return {
		role: "none",
		subOrgIds: [],
		...overrides,
	}
}

function row(overrides?: { enpUserId?: string; workspaceSubOrgId?: string | null }) {
	return {
		enpUserId: "enp-1",
		workspaceSubOrgId: "firm-1" as string | null,
		...overrides,
	}
}

describe("canViewAppointmentAsUsageOperator", () => {
	it("allows platform admin to view any appointment", async () => {
		await expect(
			canViewAppointmentAsUsageOperator(ctx({ role: "admin" }), row(), async () => null)
		).resolves.toBe(true)
	})

	it("allows super_admin to view any appointment", async () => {
		await expect(
			canViewAppointmentAsUsageOperator(ctx({ role: "super_admin" }), row(), async () => null)
		).resolves.toBe(true)
	})

	it("allows accounting to view any appointment", async () => {
		await expect(
			canViewAppointmentAsUsageOperator(ctx({ role: "accounting" }), row(), async () => null)
		).resolves.toBe(true)
	})

	it("allows firm admin when workspaceSubOrgId is in their subOrgIds", async () => {
		const resolveEnpFirmId = jest.fn(async () => "other-firm")
		await expect(
			canViewAppointmentAsUsageOperator(
				ctx({ role: "sub_org_admin", subOrgIds: ["firm-1"] }),
				row({ workspaceSubOrgId: "firm-1" }),
				resolveEnpFirmId
			)
		).resolves.toBe(true)
		expect(resolveEnpFirmId).not.toHaveBeenCalled()
	})

	it("allows firm admin when ENP firm matches their subOrgIds", async () => {
		await expect(
			canViewAppointmentAsUsageOperator(
				ctx({ role: "sub_org_admin", subOrgIds: ["firm-1"] }),
				row({ workspaceSubOrgId: null }),
				async () => "firm-1"
			)
		).resolves.toBe(true)
	})

	it("denies firm admin for an unrelated firm appointment", async () => {
		await expect(
			canViewAppointmentAsUsageOperator(
				ctx({ role: "sub_org_admin", subOrgIds: ["firm-1"] }),
				row({ workspaceSubOrgId: "firm-2" }),
				async () => "firm-2"
			)
		).resolves.toBe(false)
	})

	it("denies unrelated users", async () => {
		await expect(
			canViewAppointmentAsUsageOperator(
				ctx({ role: "client", subOrgIds: ["firm-1"] }),
				row({ workspaceSubOrgId: "firm-1" }),
				async () => "firm-1"
			)
		).resolves.toBe(false)
	})

	it("denies firm admin when ENP has no firm and workspace is unset", async () => {
		await expect(
			canViewAppointmentAsUsageOperator(
				ctx({ role: "sub_org_admin", subOrgIds: ["firm-1"] }),
				row({ workspaceSubOrgId: null }),
				async () => null
			)
		).resolves.toBe(false)
	})
})
