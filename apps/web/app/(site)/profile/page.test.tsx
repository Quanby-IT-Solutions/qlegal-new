import { beforeEach, describe, expect, it, vi } from "vitest"

import ProfilePage from "./page"

const redirectMock = vi.hoisted(() =>
	vi.fn((href: string) => {
		throw new Error(`redirect:${href}`)
	})
)
const loadDashboardProfileMock = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({
	redirect: redirectMock,
}))

vi.mock("@/features/dashboard/server/load-dashboard-profile", () => ({
	loadDashboardProfile: loadDashboardProfileMock,
}))

vi.mock("@/features/profile/components/profile-page-content", () => ({
	ProfilePageContent: () => null,
	ProfilePageSkeleton: () => null,
}))

vi.mock("@/features/guided-tours/components/start-enp-profile-tour-button", () => ({
	StartEnpProfileTourButton: () => null,
}))

vi.mock("@/core/components/page-header", () => ({
	PageHeader: () => null,
}))

describe("ProfilePage", () => {
	beforeEach(() => {
		redirectMock.mockClear()
		loadDashboardProfileMock.mockReset()
	})

	it.each(["admin", "super_admin", "sub_org_admin", "maxwell"] as const)(
		"redirects %s from /profile to /admin/profile",
		async role => {
			loadDashboardProfileMock.mockResolvedValueOnce({ role })

			await expect(ProfilePage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
				"redirect:/admin/profile"
			)
			expect(redirectMock).toHaveBeenCalledWith("/admin/profile")
		}
	)

	it("preserves a KYC focus query on the admin redirect", async () => {
		loadDashboardProfileMock.mockResolvedValueOnce({ role: "sub_org_admin" })

		await expect(
			ProfilePage({ searchParams: Promise.resolve({ focus: "kyc" }) })
		).rejects.toThrow("redirect:/admin/profile?focus=kyc")
		expect(redirectMock).toHaveBeenCalledWith("/admin/profile?focus=kyc")
	})

	it.each(["client", "enp", "secretary"] as const)(
		"does not redirect %s away from /profile",
		async role => {
			loadDashboardProfileMock.mockResolvedValueOnce({ role })

			await expect(ProfilePage({ searchParams: Promise.resolve({}) })).resolves.toBeTruthy()
			expect(redirectMock).not.toHaveBeenCalled()
		}
	)
})
