import { redirect } from "next/navigation"
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import PlatformEntryPage from "./page"

const bootstrapServer = vi.hoisted(() => ({
	loadSessionBootstrap: vi.fn(),
}))

const cookieJar = vi.hoisted(() => ({
	value: undefined as string | undefined,
}))

vi.mock("next/navigation", () => ({
	redirect: vi.fn(() => {
		throw new Error("NEXT_REDIRECT")
	}),
}))

vi.mock("next/headers", () => ({
	cookies: async () => ({
		get: (name: string) =>
			name === "qlegal-post-login-redirect" && cookieJar.value
				? { name, value: cookieJar.value }
				: undefined,
	}),
}))

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => bootstrapServer)

vi.mock("@/features/auth/components/terms-acceptance-modal", () => ({
	TermsAcceptanceModal: ({
		initialTermsAcceptedAt,
		initialIdentityStatus,
		role,
	}: {
		initialTermsAcceptedAt: string | null
		initialIdentityStatus: string
		role: string
	}) => (
		<div
			data-testid="terms-modal"
			data-terms={String(initialTermsAcceptedAt)}
			data-identity={initialIdentityStatus}
			data-role={role}
		/>
	),
}))

vi.mock("@/features/auth/components/bootstrap-unavailable", () => ({
	BootstrapUnavailable: ({ message }: { message?: string }) => (
		<div data-testid="bootstrap-unavailable">{message}</div>
	),
}))

describe("PlatformEntryPage", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		cookieJar.value = undefined
	})

	it("renders the acceptance modal with the live bootstrap values when gated", async () => {
		bootstrapServer.loadSessionBootstrap.mockResolvedValue({
			role: "client",
			termsAcceptedAt: null,
			identityStatus: "unverified",
		})

		render(await PlatformEntryPage())

		const modal = screen.getByTestId("terms-modal")
		expect(modal).toHaveAttribute("data-terms", "null")
		expect(modal).toHaveAttribute("data-identity", "unverified")
		expect(modal).toHaveAttribute("data-role", "client")
		expect(redirect).not.toHaveBeenCalled()
	})

	it("sends the user into the app once entry is satisfied", async () => {
		bootstrapServer.loadSessionBootstrap.mockResolvedValue({
			role: "client",
			termsAcceptedAt: "2026-01-01T00:00:00.000Z",
			identityStatus: "verified",
		})

		await expect(PlatformEntryPage()).rejects.toThrow("NEXT_REDIRECT")

		expect(redirect).toHaveBeenCalledWith("/dashboard")
	})

	it("resumes a profile chat link after KYC instead of the dashboard", async () => {
		cookieJar.value = encodeURIComponent("/messages?with=enp-1")
		bootstrapServer.loadSessionBootstrap.mockResolvedValue({
			role: "client",
			termsAcceptedAt: "2026-01-01T00:00:00.000Z",
			identityStatus: "verified",
		})

		await expect(PlatformEntryPage()).rejects.toThrow("NEXT_REDIRECT")

		expect(redirect).toHaveBeenCalledWith("/messages?with=enp-1")
	})

	it("fails closed when bootstrap is unavailable", async () => {
		bootstrapServer.loadSessionBootstrap.mockResolvedValue(null)

		render(await PlatformEntryPage())

		expect(screen.getByTestId("bootstrap-unavailable")).toBeInTheDocument()
		expect(screen.queryByTestId("terms-modal")).not.toBeInTheDocument()
		// Must not fall through to the app.
		expect(redirect).not.toHaveBeenCalled()
	})
})
