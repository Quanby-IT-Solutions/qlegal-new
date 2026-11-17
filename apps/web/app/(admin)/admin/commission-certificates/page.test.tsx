import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import AdminCommissionCertificatesPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock(
	"@/features/enp-commission-certificate/components/admin-enp-commission-certificates-content",
	() => ({
		AdminEnpCommissionCertificatesContent: ({
			capabilities,
		}: {
			capabilities: { superAdmin: boolean }
		}) => <div>Certificates list superAdmin={String(capabilities.superAdmin)}</div>,
	})
)

describe("AdminCommissionCertificatesPage", () => {
	const loadSessionBootstrapMock = vi.mocked(loadSessionBootstrap)

	beforeEach(() => {
		loadSessionBootstrapMock.mockReset()
	})

	it("gives a superadmin the revoke and NPN capabilities", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ role: "super_admin" } as never)
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByText("Certificates list superAdmin=true")).toBeInTheDocument()
	})

	it("gives an admin the list without superadmin capabilities", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ role: "admin" } as never)
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByText("Certificates list superAdmin=false")).toBeInTheDocument()
	})

	it("fails closed to the admin view when the bootstrap is unavailable", async () => {
		loadSessionBootstrapMock.mockResolvedValue(null as never)
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByText("Certificates list superAdmin=false")).toBeInTheDocument()
	})

	it("blocks a firm sub-org admin", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ role: "sub_org_admin" } as never)
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByRole("heading", { name: "Access Denied" })).toBeInTheDocument()
		expect(screen.queryByText(/Certificates list/)).not.toBeInTheDocument()
	})
})
