import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AdminFirmBrandingContent } from "./admin-firm-branding-content"

const profileState = vi.hoisted(() => ({
	data: undefined as
		| {
				firmBranding: { subOrgId: string } | null
				availableContexts: { personal: boolean; firm: { subOrgId: string; name: string } | null }
		  }
		| undefined,
	isLoading: false,
}))

const subOrgsState = vi.hoisted(() => ({
	data: undefined as
		| Array<{
				id: string
				name: string
				kind: "personal" | "firm"
				isActive: boolean
				primaryColor: string | null
				accentColor: string | null
				logoUrl: string | null
				dashboardHeadline: string | null
				dashboardTagline: string | null
		  }>
		| undefined,
	isLoading: false,
}))

const updateMutation = vi.hoisted(() => ({
	mutateAsync: vi.fn(),
	isPending: false,
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => profileState,
}))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useAdminSubOrgsQuery: () => subOrgsState,
	useUpdateAdminSubOrgMutation: () => updateMutation,
}))

vi.mock("@/features/admin/lib/upload-org-logo", () => ({
	uploadOrgLogoFile: vi.fn(),
	validateOrgLogoFile: vi.fn(() => null),
}))

describe("AdminFirmBrandingContent", () => {
	beforeEach(() => {
		profileState.isLoading = false
		subOrgsState.isLoading = false
		updateMutation.isPending = false
		updateMutation.mutateAsync.mockReset()
		updateMutation.mutateAsync.mockResolvedValue({})
		profileState.data = {
			firmBranding: null,
			availableContexts: { personal: true, firm: { subOrgId: "firm-1", name: "Santos Law" } },
		}
		subOrgsState.data = [
			{
				id: "firm-1",
				name: "Santos Law",
				kind: "firm",
				isActive: true,
				primaryColor: null,
				accentColor: null,
				logoUrl: null,
				dashboardHeadline: null,
				dashboardTagline: null,
			},
		]
	})

	it("shows branding editor for firm admins even when active firmBranding is null", () => {
		render(<AdminFirmBrandingContent />)

		expect(screen.getByText("Colors and logo")).toBeVisible()
		expect(screen.getByText("Client dashboard copy")).toBeVisible()
		expect(screen.getByRole("button", { name: "Save branding" })).toBeEnabled()
		expect(screen.getByLabelText("Firm name")).toHaveValue("Santos Law")
		expect(screen.getByLabelText("Headline")).toBeEnabled()
	})

	it("saves firm name with branding fields", async () => {
		const user = userEvent.setup()
		render(<AdminFirmBrandingContent />)

		const nameInput = screen.getByLabelText("Firm name")
		await user.clear(nameInput)
		await user.type(nameInput, "Santos & Partners")
		await user.click(screen.getByRole("button", { name: "Save branding" }))

		expect(updateMutation.mutateAsync).toHaveBeenCalledWith(
			expect.objectContaining({
				id: "firm-1",
				name: "Santos & Partners",
			})
		)
	})

	it("shows setup guidance when no firm organization exists", () => {
		subOrgsState.data = []
		profileState.data = {
			firmBranding: null,
			availableContexts: { personal: true, firm: null },
		}
		render(<AdminFirmBrandingContent />)

		expect(
			screen.getByText(/Branding is available after your law firm organization is set up/i)
		).toBeVisible()
		expect(screen.queryByRole("button", { name: "Save branding" })).not.toBeInTheDocument()
	})
})
