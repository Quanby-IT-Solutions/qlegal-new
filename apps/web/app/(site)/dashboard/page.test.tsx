import { redirect } from "next/navigation"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { OPERATIONS_ADMIN_HOME } from "@/features/admin/lib/operations-admin-path"

import DashboardPage from "./page"

const loaders = vi.hoisted(() => ({
	loadSessionBootstrap: vi.fn(),
	loadDashboardProfile: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	redirect: vi.fn(() => {
		throw new Error("NEXT_REDIRECT")
	}),
}))
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: loaders.loadSessionBootstrap,
}))
vi.mock("@/features/dashboard/server/load-dashboard-profile", () => ({
	loadDashboardProfile: loaders.loadDashboardProfile,
}))
vi.mock("@/features/dashboard/components/dashboard-content", () => ({
	DashboardContent: () => null,
}))
vi.mock("@/features/dashboard/components/dashboard-header", () => ({ DashboardHeader: () => null }))
vi.mock("@/features/guided-tours/components/enp-apply-demo", () => ({ EnpApplyDemo: () => null }))

describe("DashboardPage (T-008 D4)", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		loaders.loadDashboardProfile.mockResolvedValue(null)
	})

	it("sends the Operations Admin (maxwell) to /admin/messages", async () => {
		loaders.loadSessionBootstrap.mockResolvedValue({ role: "maxwell" })

		await expect(DashboardPage()).rejects.toThrow("NEXT_REDIRECT")

		expect(redirect).toHaveBeenCalledWith(OPERATIONS_ADMIN_HOME)
		expect(OPERATIONS_ADMIN_HOME).toBe("/admin/messages")
	})
})
