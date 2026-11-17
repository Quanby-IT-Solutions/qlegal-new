import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { capabilitiesFor } from "@repo/contracts"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import AdminCommissionCertificatesPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock(
	"@/features/enp-commission-certificate/components/admin-enp-commission-certificates-content",
	async importOriginal => ({
		...(await importOriginal<object>()),
		AdminEnpCommissionCertificatesContent: ({
			capabilities,
		}: {
			capabilities: { revoke: boolean; reapproveRevoked: boolean; npnLookup: boolean }
		}) => (
			<div>
				Certificates list revoke={String(capabilities.revoke)} reapprove=
				{String(capabilities.reapproveRevoked)} npn={String(capabilities.npnLookup)}
			</div>
		),
	})
)

function bootstrap(role: string) {
	return { role, capabilities: capabilitiesFor(role) } as never
}

const ALL = "Certificates list revoke=true reapprove=true npn=true"
const NONE = "Certificates list revoke=false reapprove=false npn=false"

describe("AdminCommissionCertificatesPage", () => {
	const loadSessionBootstrapMock = vi.mocked(loadSessionBootstrap)

	beforeEach(() => {
		loadSessionBootstrapMock.mockReset()
	})

	it("gives a super admin the revoke, re-approve and NPN capabilities", async () => {
		loadSessionBootstrapMock.mockResolvedValue(bootstrap("super_admin"))
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByText(ALL)).toBeInTheDocument()
	})

	it("gives the Operations Admin the same certificate capabilities (T-008 §6)", async () => {
		loadSessionBootstrapMock.mockResolvedValue(bootstrap("maxwell"))
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByText(ALL)).toBeInTheDocument()
	})

	it("gives an admin the list without those capabilities", async () => {
		loadSessionBootstrapMock.mockResolvedValue(bootstrap("admin"))
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByText(NONE)).toBeInTheDocument()
	})

	it("fails closed to the review view when the bootstrap is unavailable", async () => {
		loadSessionBootstrapMock.mockResolvedValue(null as never)
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByText(NONE)).toBeInTheDocument()
	})

	it("blocks a firm sub-org admin", async () => {
		loadSessionBootstrapMock.mockResolvedValue(bootstrap("sub_org_admin"))
		render(await AdminCommissionCertificatesPage())
		expect(screen.getByRole("heading", { name: "Access Denied" })).toBeInTheDocument()
		expect(screen.queryByText(/Certificates list/)).not.toBeInTheDocument()
	})
})
