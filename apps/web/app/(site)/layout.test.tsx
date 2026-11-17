import { redirect } from "next/navigation"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SiteLayout from "./layout"

const authServer = vi.hoisted(() => ({
	resolveProtectedSession: vi.fn(),
}))
const mfaServer = vi.hoisted(() => ({
	loadEmailMfaStatus: vi.fn(),
}))
const bootstrapServer = vi.hoisted(() => ({
	loadSessionBootstrap: vi.fn(),
}))
const pageSegment = vi.hoisted(() => ({ render: vi.fn() }))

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

vi.mock("@/features/navigation/components/site-chrome", () => ({
	SiteChrome: ({ children }: { children: React.ReactNode }) => (
		<div data-testid="site-chrome">{children}</div>
	),
}))

vi.mock("@/features/navigation/components/site-nav-server", () => ({
	SiteNavServer: ({ children }: { children?: React.ReactNode }) => (
		<div data-testid="site-nav">{children}</div>
	),
}))

vi.mock("@/features/partner-connect/lib/partner-referral", () => ({
	PartnerReferralFlush: () => null,
}))

/** Stands in for the page segment, so we can prove it never executes when gated. */
function PageSegment() {
	pageSegment.render()
	return <main data-testid="page-segment">Appointment data</main>
}

function bootstrap(overrides: Record<string, unknown> = {}) {
	return {
		role: "client",
		termsAcceptedAt: "2026-01-01T00:00:00.000Z",
		identityStatus: "verified",
		...overrides,
	}
}

describe("SiteLayout platform entry gate", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		authServer.resolveProtectedSession.mockResolvedValue({
			kind: "authenticated",
			session: { user: { name: "Client", email: "client@example.com", image: null } },
		})
		mfaServer.loadEmailMfaStatus.mockResolvedValue({ mfaVerified: true })
		bootstrapServer.loadSessionBootstrap.mockResolvedValue(bootstrap())
	})

	it("renders the app once platform entry is satisfied", async () => {
		render(await SiteLayout({ children: <PageSegment /> }))

		expect(screen.getByTestId("site-nav")).toBeInTheDocument()
		expect(screen.getByTestId("page-segment")).toBeInTheDocument()
		expect(redirect).not.toHaveBeenCalled()
	})

	it.each([
		["terms not accepted", { termsAcceptedAt: null, identityStatus: "verified" }],
		[
			"identity unverified",
			{ termsAcceptedAt: "2026-01-01T00:00:00.000Z", identityStatus: "unverified" },
		],
		["neither complete", { termsAcceptedAt: null, identityStatus: "unverified" }],
	])("redirects to /platform-entry when %s", async (_label, overrides) => {
		bootstrapServer.loadSessionBootstrap.mockResolvedValue(bootstrap(overrides))

		await expect(SiteLayout({ children: <PageSegment /> })).rejects.toThrow("NEXT_REDIRECT")

		expect(redirect).toHaveBeenCalledWith("/platform-entry")
	})

	it("lets the Operations Admin (maxwell) through without KYC, so /dashboard can send them home (T-008 D4)", async () => {
		bootstrapServer.loadSessionBootstrap.mockResolvedValue(
			bootstrap({ role: "maxwell", identityStatus: "unverified" })
		)

		render(await SiteLayout({ children: <PageSegment /> }))

		expect(redirect).not.toHaveBeenCalledWith("/platform-entry")
		expect(screen.getByTestId("page-segment")).toBeInTheDocument()
	})

	it("never renders the page segment or sidebar while gated", async () => {
		bootstrapServer.loadSessionBootstrap.mockResolvedValue(bootstrap({ termsAcceptedAt: null }))

		await expect(SiteLayout({ children: <PageSegment /> })).rejects.toThrow("NEXT_REDIRECT")

		// The devtools bypass: the sidebar and page data must never reach the client.
		expect(pageSegment.render).not.toHaveBeenCalled()
		expect(screen.queryByTestId("site-nav")).not.toBeInTheDocument()
		expect(screen.queryByTestId("page-segment")).not.toBeInTheDocument()
		expect(screen.queryByText("Appointment data")).not.toBeInTheDocument()
	})

	it("gates before MFA is satisfied without leaking the app", async () => {
		mfaServer.loadEmailMfaStatus.mockResolvedValue({ mfaVerified: false })
		bootstrapServer.loadSessionBootstrap.mockResolvedValue(bootstrap({ termsAcceptedAt: null }))

		await expect(SiteLayout({ children: <PageSegment /> })).rejects.toThrow("NEXT_REDIRECT")

		expect(redirect).toHaveBeenCalledWith("/mfa")
		expect(pageSegment.render).not.toHaveBeenCalled()
	})
})
