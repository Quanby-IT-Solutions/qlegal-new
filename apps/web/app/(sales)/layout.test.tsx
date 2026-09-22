import { render, screen } from "@testing-library/react"
import { redirect } from "next/navigation"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalesLayout from "./layout"

const authServer = vi.hoisted(() => ({
	resolveProtectedSession: vi.fn(),
}))
const mfaServer = vi.hoisted(() => ({
	loadEmailMfaStatus: vi.fn(),
}))
const bootstrapServer = vi.hoisted(() => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	redirect: vi.fn(() => {
		throw new Error("NEXT_REDIRECT")
	}),
}))

vi.mock("@/services/better-auth/auth-server", () => authServer)
vi.mock("@/features/auth/server/load-email-mfa-status", () => mfaServer)
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => bootstrapServer)

vi.mock("@/features/auth/components/session-recovery-shell", () => ({
	SessionRecoveryShell: ({ children }: { children: React.ReactNode }) => (
		<div data-testid="session-recovery">{children}</div>
	),
}))

vi.mock("@/features/navigation/components/internal-portal-sidebar-shell", () => ({
	InternalPortalSidebarShell: ({
		badgeLabel,
		navItems,
		children,
	}: {
		badgeLabel: string
		navItems: { label: string }[]
		children: React.ReactNode
	}) => (
		<div data-testid="sales-shell" data-badge-label={badgeLabel}>
			<nav>{navItems.map(item => item.label).join(",")}</nav>
			{children}
		</div>
	),
}))

vi.mock("@/features/sales/components/sales-forbidden", () => ({
	SalesForbidden: () => <div data-testid="sales-forbidden">Sales access required</div>,
}))

describe("SalesLayout", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		authServer.resolveProtectedSession.mockResolvedValue({
			kind: "authenticated",
			session: {
				user: {
					name: "Sales User",
					email: "sales@example.com",
					image: null,
				},
			},
		})
		mfaServer.loadEmailMfaStatus.mockResolvedValue({ mfaVerified: true })
		bootstrapServer.loadSessionBootstrap.mockResolvedValue({ role: "sales" })
	})

	it("renders the sales shell and sales inquiries navigation for sales users", async () => {
		render(await SalesLayout({ children: <main>Pipeline</main> }))

		expect(screen.getByTestId("sales-shell")).toHaveAttribute("data-badge-label", "Sales")
		expect(screen.getByText(/sales inquiries/i)).toBeInTheDocument()
		expect(screen.getByText("Pipeline")).toBeInTheDocument()
		expect(screen.queryByTestId("sales-forbidden")).not.toBeInTheDocument()
	})

	it.each(["super_admin", "admin", "client", "enp"] as const)(
		"renders the forbidden state for %s users",
		async role => {
			bootstrapServer.loadSessionBootstrap.mockResolvedValue({ role })

			render(await SalesLayout({ children: <main>Pipeline</main> }))

			expect(screen.getByTestId("sales-forbidden")).toBeInTheDocument()
			expect(screen.queryByTestId("sales-shell")).not.toBeInTheDocument()
		}
	)

	it("redirects unauthenticated users to sales sign-in", async () => {
		authServer.resolveProtectedSession.mockResolvedValue({ kind: "unauthenticated" })

		await expect(SalesLayout({ children: <main>Pipeline</main> })).rejects.toThrow(
			"NEXT_REDIRECT"
		)

		expect(redirect).toHaveBeenCalledWith("/sales/signin")
	})
})
