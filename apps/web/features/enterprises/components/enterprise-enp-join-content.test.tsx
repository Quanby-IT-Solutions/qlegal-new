import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnterpriseEnpJoinContent } from "./enterprise-enp-join-content"

const state = vi.hoisted(() => ({
	data: null as null | Record<string, unknown>,
	user: { name: "Nico Other", email: "enp2@t014.test" } as null | { name: string; email: string },
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/core/components/logo", () => ({ Logo: () => null }))
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		useSession: () => ({ isPending: false, data: state.user ? { user: state.user } : null }),
		signOut: vi.fn(),
	},
}))
vi.mock("@/features/enterprises/api/enterprises.hooks", () => ({
	useEnterpriseEnpInviteResolveQuery: () => ({
		isPending: false,
		isError: false,
		data: state.data,
	}),
	useClaimEnterpriseEnpInviteMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))

function consentInvite(consent: Record<string, unknown>) {
	return {
		name: "Acme Company",
		status: "active",
		currentEnterpriseName: "Other Company",
		consent: { expiresAt: "2026-12-02T00:00:00.000Z", inviteEmail: "enp2@t014.test", ...consent },
	}
}

describe("EnterpriseEnpJoinContent: F3 one-time consent states", () => {
	beforeEach(() => {
		state.user = { name: "Nico Other", email: "enp2@t014.test" }
	})

	it("pending consent for this ENP shows the move copy and Join", () => {
		state.data = consentInvite({ state: "pending", forThisAccount: true })
		render(<EnterpriseEnpJoinContent token="tok" />)
		expect(
			screen.getByText(
				"You're currently in Other Company. Joining Acme Company will move you out of Other Company. Your open jobs there can still finish."
			)
		).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Join enterprise" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument()
	})

	it("expired consent", () => {
		state.data = consentInvite({ state: "expired", forThisAccount: true })
		render(<EnterpriseEnpJoinContent token="tok" />)
		expect(screen.getByRole("heading", { name: "This invite has expired." })).toBeInTheDocument()
		expect(screen.getByText("Ask the Acme Company admin to send a new one.")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Join enterprise" })).not.toBeInTheDocument()
	})

	it.each(["used", "revoked"])("%s consent is no longer valid", consentStateValue => {
		state.data = consentInvite({ state: consentStateValue, forThisAccount: true })
		render(<EnterpriseEnpJoinContent token="tok" />)
		expect(
			screen.getByRole("heading", { name: "This invite is no longer valid." })
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Join enterprise" })).not.toBeInTheDocument()
	})

	it("wrong account (the API never sends the ENP's email to another account)", () => {
		state.user = { name: "Someone", email: "someone@t014.test" }
		state.data = consentInvite({ state: "pending", forThisAccount: false, inviteEmail: null })
		render(<EnterpriseEnpJoinContent token="tok" />)
		expect(
			screen.getByRole("heading", { name: "This invite is for another email." })
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"You're signed in as someone@t014.test. This invite is for another account. Sign in with that account to accept."
			)
		).toBeInTheDocument()
		expect(screen.queryByText(/enp2@t014\.test/)).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Sign out and switch account" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Join enterprise" })).not.toBeInTheDocument()
	})

	it("the standing join link (no consent) is unchanged", () => {
		state.data = {
			name: "Acme Company",
			status: "active",
			currentEnterpriseName: null,
			consent: null,
		}
		render(<EnterpriseEnpJoinContent token="tok" />)
		expect(screen.getByRole("heading", { name: "Join Acme Company" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Join enterprise" })).toBeEnabled()
		expect(screen.queryByRole("button", { name: "Decline" })).not.toBeInTheDocument()
	})
})
